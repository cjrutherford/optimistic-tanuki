import { DiscoveryRequestBudget, discoveryFetch } from './discovery-http';
import { isRecentPublication } from './source-provider.util';

describe('Discovery guardrails', () => {
  it('limits each adapter across calls and releases only elapsed slots', () => {
    const budget = new DiscoveryRequestBudget();
    for (let i = 0; i < 10; i++) budget.reserve('google-maps', i);
    expect(() => budget.reserve('google-maps', 59999)).toThrow('rate limit');
    budget.reserve('google-maps', 60000);
    expect(() => budget.reserve('google-maps', 60000)).toThrow('rate limit');
    for (let i = 0; i < 30; i++) budget.reserve('jobicy', 0);
    expect(() => budget.reserve('jobicy', 1)).toThrow('rate limit');
  });
  it('preserves an earlier cancellation deadline', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({} as Response);
    try {
      const controller = new AbortController();
      await discoveryFetch('jobicy', 'https://example.test', {
        signal: controller.signal,
      });
      const signal = fetchMock.mock.calls[0][1]?.signal;
      expect(signal?.aborted).toBe(false);
      controller.abort();
      expect(signal?.aborted).toBe(true);
    } finally {
      fetchMock.mockRestore();
    }
  });
  it('checks seconds, milliseconds, ISO dates, expiry and invalid source values', () => {
    const now = Date.now(),
      day = 86400000;
    expect(isRecentPublication(undefined)).toBe(true);
    expect(isRecentPublication('bad')).toBe(false);
    expect(isRecentPublication(now + 2 * day)).toBe(false);
    expect(isRecentPublication(new Date(now - day).toISOString())).toBe(true);
    expect(
      isRecentPublication(String(Math.floor((now - 121 * day) / 1000)))
    ).toBe(false);
    expect(isRecentPublication(now - day, 120, Math.floor(now / 1000))).toBe(
      false
    );
    expect(isRecentPublication(now - day, 120, 'bad')).toBe(false);
    expect(isRecentPublication(Math.floor(now / 1000), 120, now + day)).toBe(
      true
    );
  });
});
