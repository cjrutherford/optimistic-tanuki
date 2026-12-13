/**
 * First-party apps that only need to learn which account signed in, keyed by
 * client id, with their exact redirect URIs. They trade one authorization code
 * for one short-lived access token and keep their own session, so they never
 * get a refresh token or an email address.
 */
export const IDENTITY_OAUTH_CLIENTS: ReadonlyMap<string, readonly string[]> =
  new Map([
    [
      'wild-accord',
      [
        'https://wildaccord.christopherrutherford.net/api/v1/auth/optimistic-tanuki/callback',
      ],
    ],
  ]);
