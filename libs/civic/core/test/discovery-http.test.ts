import {
  createDiscoveryHttpClient,
  DiscoveryRequestLimitError,
} from '../src/discovery-http.js';
import { OutboundPolicy } from '../src/outbound-policy.js';
import type { HttpClient, HttpResponse } from '../src/types.js';

function response(
  body: string,
  status = 200,
  headers?: HeadersInit
): HttpResponse {
  return Object.assign(new Response(body, { status, headers }), {
    finalUrl: 'https://example.test/',
    redirectChain: ['https://example.test/'],
  }) as HttpResponse;
}

describe('per-discovery HTTP policy', () => {
  it('honors Crawl-delay after failed requests using the injected clock and wait', async () => {
    let clock = 0;
    const starts: Array<{ url: string; at: number }> = [];
    const waits: number[] = [];
    const client: HttpClient = {
      async fetch(url) {
        starts.push({ url, at: clock });
        return url.endsWith('/robots.txt')
          ? response('User-agent: *\nCrawl-delay: 10', 200, {
              'content-type': 'text/plain',
            })
          : response('failure', 503);
      },
    };
    const discovery = createDiscoveryHttpClient(client, {
      now: () => clock,
      wait: async (ms) => {
        waits.push(ms);
        clock += ms;
      },
    });

    await discovery.httpClient.fetch('https://example.test/first');
    await discovery.httpClient.fetch('https://example.test/second');

    expect(starts.filter(({ url }) => !url.endsWith('/robots.txt'))).toEqual([
      { url: 'https://example.test/first', at: 10_000 },
      { url: 'https://example.test/second', at: 20_000 },
    ]);
    expect(waits).toEqual([10_000, 10_000]);
    discovery.close();
  });

  it('cancels a wait for Crawl-delay when the caller signal aborts', async () => {
    let clock = 0;
    let waits = 0;
    const client: HttpClient = {
      async fetch(url) {
        return url.endsWith('/robots.txt')
          ? response('User-agent: *\nCrawl-delay: 10', 200, {
              'content-type': 'text/plain',
            })
          : response('ok');
      },
    };
    const discovery = createDiscoveryHttpClient(client, {
      now: () => clock,
      wait: (ms, signal) => {
        waits += 1;
        if (waits === 1) {
          clock += ms;
          return Promise.resolve();
        }
        return new Promise<void>((resolve, reject) => {
          signal.addEventListener(
            'abort',
            () => {
              reject(signal.reason);
            },
            { once: true }
          );
        });
      },
    });
    await discovery.httpClient.fetch('https://example.test/first');
    const controller = new AbortController();
    const pending = discovery.httpClient.fetch('https://example.test/second', {
      signal: controller.signal,
    });
    controller.abort(new Error('cancelled'));
    await expect(pending).rejects.toThrow('cancelled');
    discovery.close();
  });

  it('counts robots and failed requests against the hard request budget', async () => {
    const client: HttpClient = {
      async fetch(url) {
        return url.endsWith('/robots.txt')
          ? response('User-agent: *\nAllow: /', 200, {
              'content-type': 'text/plain',
            })
          : response('failure', 503);
      },
    };
    const discovery = createDiscoveryHttpClient(client, { requestBudget: 1 });
    await expect(
      discovery.httpClient.fetch('https://example.test/failed')
    ).rejects.toBeInstanceOf(DiscoveryRequestLimitError);
    expect(discovery.snapshot()).toMatchObject({
      requests: 1,
      budgetExhausted: true,
    });
    discovery.close();
  });

  it('does not cache an aborted robots fetch as an allow-all result', async () => {
    let robotsFetches = 0;
    let notifyStarted!: () => void;
    const started = new Promise<void>((resolve) => (notifyStarted = resolve));
    const client: HttpClient = {
      async fetch(url, init) {
        if (url.endsWith('/robots.txt')) {
          robotsFetches += 1;
          if (robotsFetches === 1)
            return new Promise<HttpResponse>((_resolve, reject) => {
              notifyStarted();
              init?.signal?.addEventListener(
                'abort',
                () => reject(init.signal?.reason),
                { once: true }
              );
            });
          return response('User-agent: *\nDisallow: /private/', 200, {
            'content-type': 'text/plain',
          });
        }
        return response('unexpected');
      },
    };
    const discovery = createDiscoveryHttpClient(client);
    const first = new AbortController();
    const pending = discovery.httpClient.isAllowed?.(
      'https://example.test/private/file',
      first.signal
    );
    await started;
    first.abort(new Error('caller cancelled'));
    await expect(pending).rejects.toThrow('caller cancelled');
    await expect(
      discovery.httpClient.isAllowed?.('https://example.test/private/file')
    ).resolves.toBe(false);
    expect(robotsFetches).toBe(2);
    discovery.close();
  });

  it('checks redirected paths after outbound safety validation before transport', async () => {
    const network: string[] = [];
    const outbound = new OutboundPolicy({
      resolveHostname: async () => ['93.184.216.34'],
      fetch: async (url) => {
        network.push(String(url));
        if (String(url) === 'https://source.test/start')
          return new Response('', {
            status: 302,
            headers: { location: 'https://target.test/private/file' },
          });
        if (String(url) === 'https://source.test/robots.txt')
          return new Response('User-agent: *\nAllow: /', {
            headers: { 'content-type': 'text/plain' },
          });
        if (String(url) === 'https://target.test/robots.txt')
          return new Response('User-agent: *\nDisallow: /private/', {
            headers: { 'content-type': 'text/plain' },
          });
        return new Response('unexpected');
      },
    });
    const discovery = createDiscoveryHttpClient(outbound);
    await expect(
      discovery.httpClient.fetch('https://source.test/start', {
        policy: { allowPublicCrossOriginRedirects: true },
      })
    ).rejects.toThrow(/robots\.txt disallows/u);
    expect(network).not.toContain('https://target.test/private/file');
    discovery.close();
  });
});
