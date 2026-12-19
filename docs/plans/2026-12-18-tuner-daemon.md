# Tuner Daemon ecosystem implementation plan

**Goal** — Let independent Tuner Daemon installations participate in one OT social network. OT operates discovery, authorization, synchronization, messaging, privacy and moderation. Each installation runs its own guide, playback, DVR and local access checks.

**Status** — The four OT service stages are implemented behind an opt-in switch on top of the sign-in preview. This work started from OT 5e109daad and the daemon client at e2feacc. The checklist below records the original design targets. The implementation and remaining rollout gates are described here.

## Running the OT integration

Set these on the OT deployment and include the Compose `tuner` profile. Configure a stable `OT_OAUTH_ED25519_PRIVATE_KEY` for all authentication replicas. The example uses the private Redis instance in this Compose project.

```dotenv
COMPOSE_PROFILES=tuner
TUNER_ENABLED=true
TUNER_REDIS_URL=redis://tuner-state:6379
OT_OAUTH_ISSUER=https://id.example.test
```

For a gateway pin, set `GATEWAY_IMAGE_TAG` in the production Compose env file to the published `sha-<short commit>` tag that includes both Tuner and the OAuth age-check fix. Leave it empty to follow the release tag. Preserve other active profiles when adding `tuner`. The production bootstrap starts the private store before the application services.

The gateway, authentication, profile, social and chat-collector processes need the same settings for Tuner storage. Keep the database dedicated and private. It holds installation keys (public only), authorization state, private libraries, recommendations and chat. Compose uses a persistent volume and append-only writes. Secure and back up that volume as private account data. There are no TypeORM schema changes. OT profiles, follows, blocks, mutes and reports use their existing services and databases.

Serve the client interface at the issuer's `/tuner/register`, proxy `/api` to the gateway and route `/socket.io` to the existing chat gateway with WebSocket upgrade support. Check `GET /api/tuner/v1/capabilities` for protocol 1. Missing enablement or storage configuration disables the integration. The existing `OT_OAUTH_TUNER_INSTALLATIONS` setting is still available separately for identity-only previews. Remove an origin from that static list before self-registration.

1. From the daemon's settings, generate an installation key and start registration. The OT account confirms the display name and public origin. Authentication verifies the signed challenge, directory choice, ownership and expiry via HTTPS on port 443 using a pinned public IPv4 address. Redirects are rejected. Pairing is the preferred setup: the daemon starts a browser redirect (public HTTPS origin) or a device code (any server, including LAN-only) and OT returns the installation result. Registration via `/tuner/register` keeps working for one release and is deprecated.
2. Apply the returned `TD_OT_SERVER_ID`, `TD_OT_ISSUER`, `TD_PUBLIC_ORIGIN`, `TD_OT_LISTED` and the path to the generated private key in `TD_OT_KEY_FILE` on the daemon. Restart and sign in. A successful code redemption activates the installation. Only listed, active installations appear to other members in the directory. Keep the daemon's listing setting aligned when changing it on OT, since an unlisted link requires explicit confirmation.
3. The consent screen appears for every authorization. The one-time code requires PKCE. A successful exchange returns a signed identity and sync generation. Only a fresh installation proof plus the correct live grant permits sync. Each interactive cookie is scoped to one installation, lasts up to 12 hours and requires the matching browser origin. Sign-out at the OT Tuner logout endpoint ends interactive access. The daemon calls that endpoint during local logout. If OT is unavailable the local session still ends. The browser displays a warning. Disconnect in OT settings invalidates the grant and existing interactive access. The daemon retains its last library and saved recordings.
4. Use Settings → Tuner Daemon to manage listing, moderators, server revocation, disconnect and recommendation privacy. Follow checks use the client-interface profile with an explicit global-profile fallback. Ambiguous names are rejected. Private recommendations default to people the recipient follows. Now Watching requires mutual follows and expires after 30 seconds. Chat requires a fresh live playback proof even with an OT browser cookie. Viewer totals continue to come from the daemon's anonymous local activity count.

The [HTTP contract](../contracts/tuner-v1.openapi.yaml) and [chat events](../contracts/tuner-v1.events.json) describe the consumer boundary. The current daemon selects v1 by URL and audience. Explicit incompatible versions are rejected.

## Implementation notes

- Authentication stores the verified origin, owner, installation key, grant and disconnect epoch. A new proof for the same active owner can rotate the binding, requiring fresh consent. The daemon currently offers registration only when disconnected.
- Profile merges operations in one private document per account. A conditional write checks installation and grant versions. It keeps original edit times and stable tie breakers, retains tombstones and offers concurrent progress choices. Edits more than five minutes ahead of OT time are rejected.
- Social checks follow and privacy rules at read time. Blocks and mutes filter delivery. Links are built from the registered origin and encoded channel and start fields. Presence never exposes an unlisted address.
- Chat-collector stores rooms separately by server and channel. The gateway refreshes authorized snapshots every two seconds. A join uses program start or a fifteen-minute fallback. Renewals preserve the original floor, and the next program adds a divider. A timeout lasts ten minutes. Bans apply across that installation. Reports copy evidence to the OT reporting service. History becomes unreadable seven days after program end or message time and is swept every 30 seconds. Removal from backups and append-only storage depends on operational retention.
- Before public rollout, exercise real public DNS and TLS, OT login and logout, browser cookie policies, Android WebView and at least two running daemons. Browsers blocking cross-site cookies may prevent social access. Confirm remote deep links, logout and directory changes in the deployed browsers. Capacity-test the polling and per-account document approach, and integrate new stored data with account export and deletion before production use.

## Boundary and contract (O0, first shared deliverable)

Use the existing NestJS gateway, authentication, profile, social and chat-collector services, their TypeORM databases and client-interface. Keep gateway handlers thin. No per-installation OT stack or inbound OT callback to a private media server is required for background sync. Each server communicates outbound with OT. No server-to-server replication, social graph copies, remote playback control or media relay.

- [ ] Add `docs/contracts/tuner-v1.openapi.yaml`, `docs/contracts/tuner-v1.events.json` and sanitized fixtures under `docs/contracts/tuner-v1/`. Define errors, pagination, audience, actor, time format, retry rules and compatibility for each operation. Include a supported version and optional capabilities. Publish a versioned snapshot for the independent consumer. Pin its digest in epg-manager. No runtime dependency on a sibling checkout.
- [ ] Start with a failing fixture validation test in `apps/gateway/src/controllers/tuner/tuner-contract.spec.ts`. Validate success, expiry, revocation, duplicate and cross-server cases. Reject unknown credential types and missing scopes. Fail closed on incompatible protocol versions while preserving local standalone operation.
- [ ] Agree on the following proposed wire surfaces before parallel implementation. Group names are relative to `/api/tuner/v1`. Keep OAuth endpoints under the existing `/api/oauth` namespace.

| Surface                                        | Caller and minimum contract                                                                                                                                             | Authority                                                                                     |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `installations`, `directory`                   | Owner registers a public key, origin, display name and listing mode. OT returns challenge then immutable serverId. Authenticated directory returns listed entries only. | Authentication stores binding. Gateway limits browse data.                                    |
| `connections`                                  | OT user confirms named owner, server, categories, background access and retention. List and disconnect by serverId.                                                     | Authentication checks user, server and grant generation on every sync.                        |
| `sync`                                         | Installation proves key possession and presents one viewer grant. Push operations and pull pages by opaque cursor. Return acknowledgments, conflicts and next cursor.   | Profile owns canonical private state.                                                         |
| `feed`, `inbox`, `recommendations`, `watching` | Interactive OT user only. Share program metadata, serverId and a safe local program route. Audience is a named recipient or followers.                                  | Social resolves identity and privacy on reads and writes.                                     |
| `rooms/admission`, `moderators`, `reports`     | Interactive OT user plus fresh installation proof for admission. Server owner appoints moderators.                                                                      | Gateway checks identity and authority. Chat-collector owns room state and durable actions.    |
| Scoped chat socket events                      | Join, history page, roster delta, message, divider, remove, timeout, ban, leave. Include room, event ID and sequence. Reconnect by cursor with entitlement recheck.     | OT authorizes each subscription and broadcast. Never reuse unrestricted conversation history. |

## Implementation order and proof

### O1 — Installation registry and sign-in (after O0)

- [ ] Extend `apps/authentication/src/oauth-server/oauth-server.service.ts` and `apps/gateway/src/controllers/oauth-server/oauth-server.controller.ts`. Add `apps/authentication/src/oauth-server/tuner-installation.service.ts` and `apps/gateway/src/controllers/tuner/installations.controller.ts`. Start with the existing OAuth service spec. Preserve retumbl and Statocyst behavior.
- [ ] Prove both owner control and installation key possession with an expiring single-use challenge. Bind exact HTTPS callback and origin to verified control. Reject replay, origin substitution and requests to private infrastructure from OT verification. Support owner key rotation, delisting and revocation. Keep unlisted servers out of search, counts, suggestions and public previews.
- [x] Pairing flow for LAN-only and public servers (device code and browser redirect, proof of key possession, fingerprint and Listed choice on approval, `POST /api/tuner/v1/disconnect`). Shared protocol: the OT pairing plan in the epg-manager repository (`docs/plans/2026-12-19-ot-pairing.md`) and the pairing section of the HTTP contract. Original requirements, still applying: OT-hosted pairing flow for LAN-only devices without public callbacks. Bind code, owner-verified installation key, viewer and requesting device. Require explicit browser confirmation. Do not treat knowledge of a private URL as proof of ownership or publish an unreachable address. Test LAN and public deployments separately before promising support.
- [ ] Register a distinct tuner-daemon client. Extend the existing authorization code + PKCE path and explicitly scope device authorization to approved clients. Verify issuer, audience, state, expiry and one-time exchange. Reject an identity-only assertion as a social session. An app profile alone does not confer access to another profile’s follows.

### O2 — Consent and separated credentials (after O1)

- [ ] Add `apps/authentication/src/oauth-server/tuner-grant.service.ts`, extend `apps/gateway/src/controllers/oauth-server/oauth-server-pages.ts` and `apps/client-interface/src/app/components/settings.component.{ts,html}`. Use shared OT settings controls. Require consent before first access and after disconnect. Declining creates no grant or local session. Show background sync and the retained local copy explicitly.
- [ ] Model three lifetimes. Issue a one-use identity result for a local viewer session, an interactive OT session for the viewer’s social UI, and a revocable server-bound grant for private sync only. Prefer an OT-hosted interactive surface for third-party server origins if session isolation cannot be guaranteed. Prove cookie, origin, mobile return and socket behavior in a browser before choosing transport. Never give installations a general OT refresh token.
- [ ] Verify sessions through `apps/gateway/src/auth/auth.guard.ts` and existing introspection. Do not relax global guards. Prove that logout ends interactive access while sync continues, disconnect invalidates outstanding grants and replayed requests, and reconsent starts a fresh generation. Cover audience mismatches and server A attempting to reuse server B’s credentials.

### O3 — Private synchronization (after O2)

- [ ] Add `apps/profile/src/app/tuner-sync.service.ts`, register in `apps/profile/src/app/app.module.ts`, extend `libs/profile/contracts/src/lib/profile-commands.ts` and add `apps/gateway/src/controllers/tuner/sync.controller.ts`. Store viewer-scoped operations, cursors and tombstones. Use stable channel and episode identifiers with source namespace. Unmatched items stay distinct. Never merge on title or local integer ID.
- [ ] Define each operation with opId, installationId, kind, itemKey, baseRevision, editedAt, mutation and typed value. Derive viewer from the grant. Deduplicate retries, retain original edit times and use deterministic ties. Measure clock offset at connection and flag impossible times. A cursor older than retained operations requires a snapshot with tombstones before replay.
- [ ] Latest actual edit wins for Favorites and reminders, including restoration after cancellation. Deduplicate watch history by event ID. Preserve concurrent playback branches until the viewer selects a position. A resolution references both revisions. Test both delivery orders, duplicate pages, expired grants, clock skew, a third concurrent edit and delayed reconnect. No sync of recordings, provider URLs, viewer rosters or administrative credentials.

### O4 — Social graph, inbox and Now Watching (after O2, independent of O3)

- [ ] Trace a real follow across app profiles using `apps/profile/src/app/profile.service.ts` and `apps/social/src/app/services/follow.service.ts`. Define the authorized OT social profile mapping. Test with distinct profile IDs for the same account, private profiles, blocks and unfollows. Never merge unrelated personas or use email as identity.
- [ ] Add `apps/social/src/app/services/tuner-social.service.ts` and `apps/gateway/src/controllers/tuner/social.controller.ts`. Extend `libs/social/contracts/src/lib/social-commands.ts`. Reuse privacy, notification and follow services. Return a chronological program feed from existing follows, private inbox and separate optional presence. Reject unauthorized recipients even when a sender bypasses the UI.
- [ ] Require explicit unlisted-address confirmation for both share audiences. Resolve safe deep links against the verified installation. Strip playback URLs, tokens and private metadata from notifications and previews. Recheck audience at read time. Test a third unrelated account and a blocked recipient.
- [ ] Keep Now Watching off by default, restrict it to mutual follows, expire stale updates and immediately withdraw visibility on opt-out, unfollow or block. Chat admission and sync do not opt in. Never include identifiable viewership in aggregate counts.

### O5 — Channel rooms (after O2 and the Tuner playback proof contract)

- [ ] Extend `apps/gateway/src/app/chat-gateway/chat.gateway.ts` with an isolated channel event handler. Add `apps/chat-collector/src/app/tuner-room.service.ts`, register through its app module and extend `libs/chat/contracts/src/lib/chat-commands.ts`. Scope all data and moderation by (serverId, channelId). Authenticate OT sessions separately from short-lived signed playback proofs binding viewer, session, channel, installation, nonce and expiry. Require explicit join. Reject stale or forwarded proofs.
- [ ] Keep membership while the drawer is collapsed. Remove it on leave, switch, session expiry or missed renewals. Reconnect using the previous history boundary only for a still-valid continuous membership. Check join, send, history, roster and fan-out. Test identical channel IDs on different servers, a spectator without playback and a forged client role.
- [ ] Receive trusted schedule boundaries from the registered installation. Deduplicate transitions by airing ID. Insert one divider without resetting existing membership. Enforce a per-join history floor at program start or now minus 15 minutes if unavailable. Delete at program end plus seven days, falling back to sent time plus seven days when end is unknown. Enforce expiry on reads and run an idempotent purge. Test time boundaries with a fake clock.
- [ ] Give the owner and their server-scoped appointees removal, timeout and chat-ban actions. Persist audit events and route reports to OT with separately controlled evidence. Apply blocks to fan-out. Test moderator removal mid-session, cross-server denial, report access and continued TV playback after a chat ban.

## Repository gates and release order

Focused validation from the OT root uses the installed Nx Jest executor's `testFile` filter.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false
pnpm nx run-many -t test -p authentication profile social chat-collector gateway --runInBand --testFile='(tuner-.*|oauth-server.service|oauth-server.controller|chat.gateway)[.]spec'
pnpm nx run-many -t build -p authentication profile social chat-collector gateway client-interface --parallel=1
docker compose --profile tuner config --quiet
```

For the two-server integration check, provide an empty disposable Redis instance bound to a loopback port. This check writes synthetic records. It runs real cryptographic operations, Redis and a Socket.IO client and server with simulated DNS, HTTPS, profile records, social graph and service transport. Set `TUNER_CONSUMER_MODULE` to the absolute path of the daemon's compiled `connection.js` to verify both issued identities with that client.

```sh
TUNER_TEST_REDIS=redis://127.0.0.1:16379 TS_NODE_PROJECT=tools/openapi/tsconfig.json TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","target":"es2022"}' node -r ts-node/register/transpile-only -r tsconfig-paths/register tools/tuner/verify.ts
```

For a separate HTTPS check, start another empty loopback Redis instance, build the daemon and point `TUNER_REGISTRATION_MODULE` at its compiled `dist/services/ot/registration.js`. The test creates an ephemeral certificate with OpenSSL and runs the real daemon challenge handler. A simulated DNS answer and local TCP routing keep the request on the test machine. Public routing and a publicly trusted certificate still need a staging deployment.

```sh
TUNER_TEST_REDIS=redis://127.0.0.1:16379 TS_NODE_PROJECT=tools/openapi/tsconfig.json TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","target":"es2022"}' node -r ts-node/register/transpile-only -r tsconfig-paths/register tools/tuner/verify-https.ts
```
