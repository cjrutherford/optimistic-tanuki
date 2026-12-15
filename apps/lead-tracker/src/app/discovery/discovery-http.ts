// These are local safety limits per worker, shared across profiles and retries.
// Only adapter names are keys. Never key a bucket by user input or posting URL.
export class DiscoveryRequestBudget {
  private readonly requests = new Map<string, number[]>();

  reserve(source: string, now = Date.now()): void {
    const limit = source === 'google-maps' ? 10 : 30;
    const recent = (this.requests.get(source) ?? []).filter(
      (time) => now - time < 60_000
    );
    if (recent.length >= limit)
      throw new Error(
        `${source} request failed: local rate limit reached. Retry in a minute.`
      );
    recent.push(now);
    this.requests.set(source, recent);
  }
}

export const discoveryBudget = new DiscoveryRequestBudget();

export function discoveryFetch(
  source: string,
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  discoveryBudget.reserve(source);
  const deadline = AbortSignal.timeout(15_000);
  return fetch(url, {
    ...init,
    signal: init.signal ? AbortSignal.any([init.signal, deadline]) : deadline,
  });
}
