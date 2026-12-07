/**
 * Shared by the gateway (CORS for the token endpoints) and the authentication
 * service (redirect_uri validation) so the two can never disagree.
 */
export const STATOCYST_OAUTH_CLIENT_ID = 'statocyst';

export const STATOCYST_OAUTH_REDIRECT_URIS: readonly string[] = [
  'statocyst://auth/callback',
  'https://play.statocyst.app/auth/callback',
  'https://relay.statocyst.app/auth/callback',
];

/** Fixed redirect URIs plus `OT_OAUTH_STATOCYST_EXTRA_REDIRECTS` (comma-separated, for local dev). */
export function statocystRedirectUris(
  extra: string | undefined = process.env['OT_OAUTH_STATOCYST_EXTRA_REDIRECTS']
): Set<string> {
  const extras = (extra ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return new Set([...STATOCYST_OAUTH_REDIRECT_URIS, ...extras]);
}

/** Web origins of the registered redirect URIs; the only browsers allowed to call /token and /revoke. */
export function statocystWebOrigins(
  extra: string | undefined = process.env['OT_OAUTH_STATOCYST_EXTRA_REDIRECTS']
): Set<string> {
  const origins = new Set<string>();
  for (const uri of statocystRedirectUris(extra)) {
    try {
      const url = new URL(uri);
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        origins.add(url.origin);
      }
    } catch {
      /* ignore malformed entries */
    }
  }
  return origins;
}
