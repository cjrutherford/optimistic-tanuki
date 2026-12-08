/**
 * The public origin that serves the hosted OAuth pages (`/api/oauth/*`).
 * `OT_OAUTH_ISSUER` is the single source for both the token issuer and the
 * links the auth service emails to those pages.
 */
export function resolveOAuthIssuer(configured?: string): string {
  return (
    configured ??
    process.env['OT_OAUTH_ISSUER'] ??
    'https://optimistic-tanuki.com'
  ).replace(/\/$/, '');
}
