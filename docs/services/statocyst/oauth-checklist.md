# Statocyst sign-in and release checklist

Statocyst 2.3.10 uses Optimistic Tanuki (OT) as its OAuth authorization server. Start in the player. The hosted registration, verification and login pages need the original authorization request. A social-provider registration is unnecessary for the password flow. See the [S04 trial](../../audits/2026-12-14-statocyst.md) for the tested boundary.

## Configuration

- Set `OT_OAUTH_ISSUER` to the public OT origin, currently `https://optimistic-tanuki.com`. Keep the relay verifier and verification-email links aligned. The player uses `/api/oauth` on this origin.
- Configure the public client `statocyst` with authorization code and PKCE S256. The exact callbacks are `statocyst://auth/callback` and `https://play.statocyst.app/auth/callback`. Restrict `OT_OAUTH_STATOCYST_EXTRA_REDIRECTS` to explicitly approved additional callbacks. Test both the deep link and a browser reload on the callback route.
- Mount `OT_OAUTH_ED25519_PRIVATE_KEY` as a PKCS8 PEM only in authentication. Verify `GET /api/oauth/jwks.json` publishes the expected Ed25519 key and the relay accepts the issuer, signature and audience. The service publishes one key. Rehearse rotation with consumers before changing it. Plan for existing access tokens to need renewal.
- Keep `OT_STATOCYST_VAULT_SECRET` stable and private, at least 32 bytes, across replicas and restores. It derives per-user vault keys. Prove an existing synthetic vault still opens after recovery. Never include key material, codes, addresses, media tokens or callback query strings in logs.
- Check the gateway session signing secret, Statocyst app registration, enabled approved auth-email sender, SMTP delivery and verification link. Test a new adult account, duplicate email handling, invalid CSRF, MFA, denied age paths and an expired verification link. Do not send trial mail to customers.
- Check browser preflights from the player origin for token and revoke POST and playlist GET/PUT. Test a disallowed origin too. Allow authorization and JSON content headers where required.

## Session and data lifecycle

- Access tokens last 900 seconds. Opaque refresh tokens rotate with a rolling 90-day lifetime. Reuse revokes the sign-in family. Web session storage, native secure storage and the platform cookie are separate.
- The new playlist check requires a signed session identifier bound to an active family. At upgrade, test a pre-upgrade token returning 401 followed by refresh. Device-code approval alone must not grant playlist access. Test sign-out and token reuse with a second device still signed in. Verify server-side denial because the revoke endpoint deliberately returns a generic response.
- Verify the separate relay rejects expired credentials. Confirm the remaining access window after remote revocation, including offline reconnection. An Owner Console device row is not an OAuth session identifier.
- Before release, verify account export, deletion fencing, erasure and readback for OT, the relay, cached data and restored backups. Include a different account as a negative control. Record authorized support ownership and recovery time.
