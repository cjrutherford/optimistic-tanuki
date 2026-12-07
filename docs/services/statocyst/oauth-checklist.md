# Statocyst sign-on: OAuth / OIDC setup checklist

Scope: what has to be done for Statocyst clients to sign in through Optimistic Tanuki (OT). Each item is marked with who does it:

- **Owner:** you, in consoles and secret stores.
- **Code:** a later PR.

The `statocyst` service PR covers only accounts, session validation and library sync. Nothing here is built yet.

## A. Upstream social providers (OT already supports Google, GitHub, Microsoft and Facebook)

The gateway owns provider credentials. Each provider is configured through `<PROVIDER>_CLIENT_ID`, `<PROVIDER>_CLIENT_SECRET` and an optional `<PROVIDER>_REDIRECT_URI`. A scoped login calls back to `<app callback base>/api/oauth/callback/<provider>`; see `resolveProviderRedirectUri` in `apps/gateway/src/controllers/oauth/oauth.controller.ts`.

For each provider you want on the Statocyst sign-in page:

- [ ] **Owner:** Create, or reuse, an OAuth client in the provider's console.
  - **Google:** Cloud Console → APIs & Services → Credentials → OAuth client ID, type Web application.
  - **GitHub:** Settings → Developer settings → OAuth Apps.
  - **Microsoft:** Entra ID → App registrations, with accounts in any org directory plus personal accounts.
  - **Facebook:** Meta for Developers → Facebook Login.
- [ ] **Owner:** Add the exact callback URL for the OT host that serves Statocyst login, e.g. `https://<ot-host>/api/oauth/callback/google`. Add the dev/staging equivalents as separate entries. Exact match, no wildcards.
- [ ] **Owner:** Request minimal scopes:
  - Google: `openid email profile`;
  - GitHub: `read:user user:email`;
  - Microsoft: `openid email profile`;
  - Facebook: `email public_profile`.
- [ ] **Owner:** Finish the consent screen: app name, logo, support email, links to the privacy policy and terms, and authorised domains. Google needs verification before external users see it without a warning, and Facebook needs App Review for `email`.
- [ ] **Owner:** Store the client ID and secret in the OT secret store (k8s secret or compose `.env`), never in git. Note a rotation date.
- [ ] **Owner:** Check that the OT authentication logs show `OAuth providers enabled: …` after deploy.
- [ ] **Owner:** Test with a fresh account per provider, a provider account without a verified email, and linking a provider to an existing OT user.

## B. OT as the identity provider for Statocyst (authorization code + PKCE)

### Decisions

- [ ] **Owner:** Pick the public OT host that serves login and `/api/oauth/*` for Statocyst. The issuer URL never changes once clients ship.
- [ ] **Owner:** Decide the token lifetimes. Proposed:
  - access token 15 min;
  - refresh token 30 days rolling on native apps;
  - 7 days idle on the web player.
- [ ] **Owner:** Decide whether the relay dashboard keeps magic link as a fallback.

### Client registration (app registry)

- [ ] **Code:** add the `statocyst` client to the app registry, as a public client with no secret and PKCE required.
- [ ] **Code:** allow only these exact redirect URIs:
  - `statocyst://auth/callback` (desktop, Android, iOS);
  - `https://play.<relay-domain>/auth/callback` (web player);
  - `https://<relay-domain>/auth/callback` (relay dashboard);
  - the dev equivalents (`http://localhost:<port>/auth/callback`), allowed only in dev config.
- [ ] **Code:** on Android, use an App Link with a verified `assetlinks.json` on the relay domain instead of the custom scheme if possible. On iOS, use a Universal Link (`apple-app-site-association`). Custom schemes can be claimed by other apps, and PKCE is what protects that path.

### Endpoints

- [ ] **Code:** `GET /.well-known/openid-configuration` (discovery) and `GET /api/oauth/jwks.json`.
- [ ] **Code:** `GET /api/oauth/authorize` (`response_type=code`, `client_id`, `redirect_uri`, `code_challenge` with S256 only, `state`, `nonce`, `scope=openid email profile offline_access`).
  - It reuses the existing OT login UI, including MFA and social login, built from shared `common-ui`/`form-ui` components.
- [ ] **Code:** `POST /api/oauth/token`, supporting `authorization_code` and `refresh_token` grants.
  - Codes are one-time, live 60 seconds and are bound to the client, redirect URI and PKCE challenge.
- [ ] **Code:** `POST /api/oauth/revoke`, plus an optional `GET /api/oauth/userinfo`.
- [ ] **Code:** rate limit and CSRF-protect authorize and token, and log failures to the security events log.

### Keys and tokens

- [ ] **Code:** a new asymmetric signing key, Ed25519 (`EdDSA`) or ES256, used only for Statocyst ID and access tokens. Existing HS256 platform tokens are unchanged.
- [ ] **Owner:** store the private key in the secret store; only the authentication service mounts it.
- [ ] **Code:** a `kid` in every token header. JWKS publishes the current and the next key, so rotation has an overlap window.
- [ ] **Owner:** write a rotation runbook: add the next key, publish it, wait at least the maximum access-token lifetime, switch signing, then remove the old key.
- [ ] **Code:** claims:
  - `iss`; `aud=statocyst`; `sub` = the OT user id; `exp`, `iat`, `jti`;
  - `scope` and `email`;
  - `email_verified` and `nonce` on ID tokens.
- [ ] **Code:** refresh tokens are opaque and stored hashed, one family per device. They rotate on every use, and reusing an old one revokes the whole family.
- [ ] **Code:** a "Connected devices / apps" list in OT account settings, with revoke.

### Statocyst side

- [ ] **Code:** the gateway accepts the new tokens on `/api/statocyst/*`, verifying the signature against JWKS, `aud=statocyst`, `iss` and `exp`. Until then the routes use the existing OT session tokens.
- [ ] **Code:** the relay control plane verifies tokens with the cached JWKS and maps `sub` to its account.
- [ ] **Code:** the apps use the system browser rather than an embedded webview: AppAuth on Android and iOS, the system browser plus deep link on Electron, and a redirect on the web player.
- [ ] **Code:** refresh tokens go in secure storage:
  - Android EncryptedSharedPreferences;
  - iOS Keychain;
  - Electron safeStorage;
  - web player `sessionStorage` or `localStorage`, with short idle expiry.

### Before go-live

- [ ] **Owner:** publish the privacy policy and terms and link them from the consent and login screens.
- [ ] **Owner:** run the security checks:
  - redirect-URI mismatch is rejected;
  - a missing or plain PKCE challenge is rejected;
  - a code cannot be replayed;
  - refresh-token reuse revokes the family;
  - tokens for other OT apps are rejected by Statocyst routes, and the reverse;
  - a revoked device stops syncing within one access-token lifetime.
- [ ] **Owner:** do a key rotation dry run in staging.
- [ ] **Owner:** add monitoring alerts for spikes in token endpoint errors and for refresh-token reuse.
