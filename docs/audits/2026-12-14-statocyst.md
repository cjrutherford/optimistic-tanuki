# S04 · Statocyst release assessment

December 14, 2026 · OT baseline `8f7e9371a` plus working changes · **Hold production qualification**

All six areas were assessed. Local integration worked across both sync paths. The blocks are an unverified live account journey, incomplete device authority and missing end-to-end account rights. No customer account, deployment or sibling checkout was changed.

## A · Identify the clients

- The Statocyst release tag `v2.3.10` points at `7c4c4af909bf73a5bc7b08960906935fbc864dfb` (version code 66). Web, Electron and Capacitor share the player core. I extracted the tagged TypeScript from Git objects. The modified sibling checkout stayed on 2.3.5. The public player served its HTML, but its deployed version and installed device versions are unconfirmed.
- [Playlist sync](../../scripts/verify-statocyst-sync.cjs) goes through OT OAuth and `/api/oauth/playlists`. Jellyfin servers use the Go relay at `/v1/me/servers`, tested at `7ad5938728cafbff6dece98378a3bad294f0fefd`. The Jellyfin plugin checkout was `81ff6c34a0fac4ca8eb686ca2b59909651763aff`. No live media server or plugin sign-in was exercised.
- The OT library and device API serves a separate Angular SDK. Its device list and version checks cannot establish what the installed player does.

## B · Sign-in and devices

Two independent instances of the tagged auth and playlist modules used web and native callbacks, a loopback HTTP adapter, the actual authentication service, playlist controller, account service and PostgreSQL. The adapter replaced Nest transport, browser session, user lookup, deletion fence and secure storage. Both rejected wrong callback state and completed PKCE and refresh. Hosted signup, CSRF, age rules, MFA and verification have controller tests with mocked dependencies. The separate OT device test registered two keys for one synthetic user.

Public read-only checks found Ed25519 JWKS, a 302 authorization response, 200 HTML login and registration with valid request parameters, 401 for unauthenticated playlists and 204 preflights for the player origin on token, revoke and playlist routes. Bare forms and untrusted preflights returned 500 in production. The untrusted origin received no allow-origin grant. New gateway tests cover local 400 and 403 responses respectively. Recheck after release.

**Open** — complete new signup, mail verification, login, reload and native callback on two release builds with a controlled mailbox. Verify installed versions, secure storage, app restart, real Jellyfin authorization and vault recovery. Follow the [operator checklist](../services/statocyst/oauth-checklist.md).

## C · Incremental sync and playlists

- The web client created a playlist that the second client read. PostgreSQL rejected a stale write and isolated another user. Revisions guard whole snapshots.
- Two tagged ServerSync engines exercised HTTP GET, PUT, incremental GET with a cursor, DELETE and removal on the peer against the Go test server. The temporary Go test overlay used a synthetic signed identity, in-memory relay storage and simulated Jellyfin discovery. Separate relay store tests exercised PostgreSQL.
- The [platform database test](../../apps/statocyst/src/app/library-sync.postgres.spec.ts) moved an existing row's timestamp into the future, then concurrently added two other libraries. Both appeared with distinct cursors. Writers now lock the account and advance beyond its latest timestamp, preventing a change on another library from falling behind an issued cursor.

## D · Conflicts, offline edits and deletion

The second client went offline, renamed a playlist and reported a sync failure. The first created another playlist. On reconnect both edits survived, both clients converged and a subsequent removal propagated. OT library tests accepted one of two same-version updates, delivered a tombstone and denied stale resurrection. The relay uses last-write-wins with address merging. It does not implement the OT library API's conflict response. Simultaneous edits to the same field can overwrite one another.

## E · Revocation and account rights

Playlist access now requires a signed session family matched to the user and client. Successful family revocation denies outstanding and rotated access tokens while another sign-in remains valid. A raced refresh cannot return a usable successor after its parent was revoked. Pairing-only and legacy access tokens lacking a family are denied playlist access. Roll out authentication before enabling the new playlist check and verify refresh on upgrade.

The platform SDK now forwards an optional device key on library reads. Declared revoked keys were denied on read, write and registration. Registration and ping no longer save stale revocation fields. A caller can omit or change this key. This is insufficient for remote device lockout. The relay independently validates bearer tokens. Verify revocation there through the 900-second expiry window and prevent new grants on the revoked device.

Deleting a synthetic OT account row cascaded to devices and libraries. A simulated fence blocked playlist access. Relay store and HTTP account-deletion checks passed separately. The OT export jobs and deletion owner registry do not cover Statocyst. No complete export, coordinated erasure, restored-backup suppression or client cache purge was demonstrated.

**Required before release** — bind a device to an authenticated session, connect owner revocation to that session and the relay, and register Statocyst in export and deletion orchestration. Include playlists, devices, library preferences, tombstones and relay records. Test selective export without secrets, fence writes, retry erasure, verify absence after restore and retain a second account as a control.

## F · Upgrade and recovery

PostgreSQL 17 on a disposable loopback port applied both Statocyst migrations from empty. On a separate database I reverted only the playlist migration before inserting synthetic legacy data. Upgrading retained the account, revoked device and tombstone and initialized playlists to an empty array at revision zero. I then wrote a nonempty playlist, made a custom-format dump, restored into another database and reran migrations. No migrations were pending. SHA-256 comparisons of ID-ordered row JSON matched for all four tables.

| Table             | Matching digest prefix |
| ----------------- | ---------------------- |
| statocyst_account | 8a6760e46f2191ea       |
| statocyst_device  | cea1b76acf9578f9       |
| statocyst_library | 2ad7f8d8060a1177       |
| migrations        | 1fbebb9804aba4b9       |

For a real recovery, pause writes, preserve the original database, restore into an isolated target, verify migrations and revocation state, reconcile outstanding erasures and test client refresh and sync before routing traffic. Keep signing and vault keys in independent protected custody. Reverting the playlist migration drops playlist data. Use a compatible application rollback or a verified restore. Production backup custody, cross-store recovery time and alerts for authorization, sync and relay failures remain unverified.

## Verification and replay

Focused Nx checks passed for Statocyst (21), authentication OAuth (62), gateway (80 initially, then 58 hosted-controller and 33 security/CORS checks after changes) and SDK (16 initially, then 5 focused checks). Reruns overlap. Statocyst, authentication and gateway built. Migration validation passed. OpenAPI exported the device header and regeneration left the SDK generated file unchanged. The exporter logged a local blogging DNS warning. Five tagged client suites passed 68 tests. Nine Go HTTP tests and two store tests passed, plus the two-engine relay trial.

For the playlist trial use a disposable local PostgreSQL instance with a migrated `ot_statocyst` database, empty `s04_auth` database, loopback postgres access and the tagged sibling Git objects. No live credentials are needed. The script creates and removes a random auth schema and synthetic account. Set `S04_TRIAL_PORT` to that instance's port. For Nx database tests set `STATOCYST_PLAYLIST_TEST_DATABASE_URL` to its migrated database URL. Leaving it unset skips both PostgreSQL tests.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false
pnpm nx test statocyst --runInBand
TS_NODE_PROJECT=apps/statocyst/tsconfig.app.json \
TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node","esModuleInterop":true,"emitDecoratorMetadata":true}' \
node -r ts-node/register/transpile-only -r tsconfig-paths/register scripts/verify-statocyst-sync.cjs
```

For relay verification run `go test ./internal/web ./internal/store -run AccountServers -count=1 -v` from the relay controlplane with `RELAY_IT_DATABASE_URL` pointing to an isolated empty database. The extra two-engine trial used a temporary overlay and is separate from that command.
