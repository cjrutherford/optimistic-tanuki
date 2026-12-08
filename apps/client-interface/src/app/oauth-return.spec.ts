import { safeOAuthReturn } from './oauth-return';

describe('safeOAuthReturn', () => {
  it('accepts same-origin OAuth authorize, login and device paths', () => {
    const url =
      '/api/oauth/authorize?client_id=x&redirect_uri=https%3A%2F%2Fa.b%2Fcb&state=s';
    expect(safeOAuthReturn(url)).toBe(url);
    expect(
      safeOAuthReturn('/api/oauth/login?return=%2Fapi%2Foauth%2Fdevice')
    ).not.toBeNull();
    expect(
      safeOAuthReturn('/api/oauth/device?user_code=ABCD-EFGH')
    ).not.toBeNull();
  });

  it.each([
    'https://evil.example/api/oauth/authorize?x=1',
    '//evil.example/api/oauth/authorize',
    '/\\evil.example',
    '/api/oauth/authorize/../../evil',
    '/api/oauth/authorize?x=1#frag',
    '/api/oauth/authorize?x=\nhttps://evil',
    '/api/oauth/token',
    '/feed',
    'javascript:alert(1)',
    '',
    null,
    undefined,
    42,
  ])('rejects %p', (value) => {
    expect(safeOAuthReturn(value)).toBeNull();
  });
});
