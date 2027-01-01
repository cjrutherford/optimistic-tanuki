import {
  isStatocystCorsHandled,
  statocystOAuthCors,
} from './statocyst-oauth-cors';

const run = (
  method: string,
  path: string,
  origin?: string,
  allowed?: Set<string>
) => {
  const headers: Record<string, string> = {};
  const res: any = {
    statusCode: 0,
    ended: false,
    setHeader: (k: string, v: string) => (headers[k] = v),
    vary: () => undefined,
    status(c: number) {
      res.statusCode = c;
      return res;
    },
    end() {
      res.ended = true;
    },
  };
  const req: any = {
    method,
    path,
    get: (h: string) => (h === 'origin' ? origin : undefined),
  };
  const next = jest.fn();
  statocystOAuthCors(allowed ?? new Set(['https://play.statocyst.app']))(
    req,
    res,
    next
  );
  return { headers, res, next, req };
};

describe('statocystOAuthCors', () => {
  it('answers a preflight for a registered web origin on /token', () => {
    const r = run('OPTIONS', '/api/oauth/token', 'https://play.statocyst.app');
    expect(r.res.statusCode).toBe(204);
    expect(r.headers['Access-Control-Allow-Origin']).toBe(
      'https://play.statocyst.app'
    );
    expect(r.headers['Access-Control-Allow-Credentials']).toBeUndefined();
    expect(r.next).not.toHaveBeenCalled();
  });
  it('marks real requests as handled so the CSRF/CORS guards stand down', () => {
    const r = run('POST', '/api/oauth/revoke', 'https://play.statocyst.app');
    expect(r.next).toHaveBeenCalled();
    expect(isStatocystCorsHandled(r.req)).toBe(true);
  });
  it('opens device/code but not the browser approval page', () => {
    const open = run(
      'POST',
      '/api/oauth/device/code',
      'https://play.statocyst.app'
    );
    expect(isStatocystCorsHandled(open.req)).toBe(true);
    const page = run('POST', '/api/oauth/device', 'https://play.statocyst.app');
    expect(isStatocystCorsHandled(page.req)).toBe(false);
  });
  it('does nothing for other origins or other paths', () => {
    for (const r of [
      run('POST', '/api/oauth/token', 'https://evil.example'),
      run('POST', '/api/oauth/login', 'https://play.statocyst.app'),
      run('POST', '/api/oauth/token'),
    ]) {
      expect(r.headers['Access-Control-Allow-Origin']).toBeUndefined();
      expect(isStatocystCorsHandled(r.req)).toBe(false);
      expect(r.next).toHaveBeenCalled();
    }
  });
});

it('allows bearer playlist writes only for registered origins', () => {
  const r = run(
    'OPTIONS',
    '/api/oauth/playlists',
    'https://play.statocyst.app'
  );
  expect(r.headers['Access-Control-Allow-Methods']).toContain('PUT');
  expect(r.headers['Access-Control-Allow-Headers']).toContain('Authorization');
  expect(
    isStatocystCorsHandled(
      run('OPTIONS', '/api/oauth/playlists', 'https://other.test').req
    )
  ).toBe(false);
});

it('limits sanctuary origins to their own account and common OAuth endpoints', () => {
  for (const origin of [
    'https://cjrutherford.github.io',
    'https://localhost',
    'aetheria://bundle',
  ]) {
    for (const endpoint of ['token', 'revoke', 'sanctuary']) {
      expect(
        run('OPTIONS', '/api/oauth/' + endpoint, origin).res.statusCode
      ).toBe(204);
    }
    expect(run('OPTIONS', '/api/oauth/playlists', origin).res.ended).toBe(
      false
    );
  }
  expect(
    run('OPTIONS', '/api/oauth/sanctuary', 'https://play.statocyst.app').res
      .ended
  ).toBe(false);
  expect(
    run('OPTIONS', '/api/oauth/sanctuary', 'https://wrong.example').res.ended
  ).toBe(false);
});

it('allows music sync preflight for the web player', () => {
  expect(
    run('OPTIONS', '/api/oauth/playlists/sync', 'https://play.statocyst.app')
      .headers['Access-Control-Allow-Methods']
  ).toContain('PUT');
});
