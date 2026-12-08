/**
 * The hosted OAuth sign-in page links to /register?return=<path> so a new
 * account lands back in the same authorize flow. Only a same-origin path under
 * the gateway's OAuth endpoints, with a plain query string, is honored; the
 * prefix is fixed, so no value can turn this into an open redirect.
 */
const OAUTH_RETURN_PATTERN =
  /^\/api\/oauth\/(authorize|login|device)(\?[A-Za-z0-9\-._~%=&+]{0,4096})?$/;

export function safeOAuthReturn(value: unknown): string | null {
  return typeof value === 'string' && OAUTH_RETURN_PATTERN.test(value)
    ? value
    : null;
}
