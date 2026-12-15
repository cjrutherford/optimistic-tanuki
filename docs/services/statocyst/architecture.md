# Statocyst Architecture

`statocyst` is a Nest TCP microservice that gives each Open Tanuki user a
Statocyst account, tracks the devices that account signs in from, and syncs a
list of media-server libraries (Jellyfin) between those devices. It is the
bare-minimum identity and sync layer; clients stay the source of truth for
anything secret.

## Released player and platform API

Statocyst 2.3.10 uses two distinct paths. The gateway handles
`GET/PUT /api/oauth/playlists` with an OT OAuth bearer. It resolves the user
through authentication, then reads or replaces that user's playlist snapshot
in this service. A revision mismatch returns 409. The player fetches the
current snapshot and reapplies pending edits. Track references are lookup keys.

Jellyfin server entries use the separate relay's `/v1/me/servers` endpoint,
with relay cursors and last-write-wins updates. The OT library API below
belongs to the platform SDK. Its versions, devices and tombstones do not
control relay sessions. See the [S04 audit](../../audits/2026-12-14-statocyst.md).

## Runtime Model

- Nest microservice over TCP, port `3030` (`apps/statocyst`)
- Own Postgres database `ot_statocyst` (TypeORM, migrations run on start)
- Platform API reached through the gateway at `/api/statocyst`; the gateway builds the
  actor (user id, email, name, profile id) from the verified token and the
  service never trusts a client-supplied account id
- Contracts: DTOs and validators in `libs/statocyst/contracts`; commands and
  limits in `libs/constants` (`StatocystCommands`, `STATOCYST_SETTINGS_MAX_BYTES`)
- Browser/Angular client: `libs/statocyst/data-access` (orval-generated client
  plus `StatocystService`)

## API

The following platform routes require a bearer token, the `x-ot-appscope: statocyst` header and the
listed permission. Optional header `x-statocyst-device` carries the caller's
registered device key.

| Method | Path                                              | Permission                  | Purpose                                                                                                                         |
| ------ | ------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/statocyst/session`                          | none (auth + scope only)    | Get or create the account, and grant `statocyst_user` if missing (idempotent); touches the device named by `x-statocyst-device` |
| POST   | `/api/statocyst/devices`                          | `statocyst.device.register` | Register or refresh a device (upsert by device key)                                                                             |
| GET    | `/api/statocyst/devices`                          | `statocyst.device.read`     | List the account's devices                                                                                                      |
| DELETE | `/api/statocyst/devices/:id`                      | `statocyst.device.revoke`   | Revoke a device                                                                                                                 |
| GET    | `/api/statocyst/libraries?since=`                 | `statocyst.library.read`    | Libraries changed since a cursor, tombstones included                                                                           |
| PUT    | `/api/statocyst/libraries/:serverId`              | `statocyst.library.write`   | Create or update a library, guarded by `baseVersion`                                                                            |
| DELETE | `/api/statocyst/libraries/:serverId?baseVersion=` | `statocyst.library.write`   | Tombstone a library, guarded by `baseVersion`                                                                                   |

Write routes are throttled (`THROTTLE_STATOCYST_WRITE_LIMIT`, default 60 per
minute; see `apps/gateway/src/app/throttler-config.ts`).

### Sync semantics

- `GET /libraries` returns `{ items, cursor }`. Pass `cursor` back as `since` to
  receive only later changes. Deleted libraries come back as tombstones
  (`deletedAt` set) so other devices learn of the delete.
- Writes use optimistic concurrency. `baseVersion` is the version the caller
  last saw: `0` or omitted to create, otherwise it must equal the stored
  version. A mismatch returns `409` with `{ statusCode, message, current }`, where
  `current` is the server copy to merge before retrying.
- Deleting an already-deleted library is a no-op; re-adding a deleted library
  revives it and needs the tombstone's version.
- A declared revoked key cannot re-register, read or write libraries.
  A missing or unknown key still permits account-scoped access. The header
  provides attribution and does not authenticate the physical device.

## Data Model

- `statocyst_account`: one row per Open Tanuki user (`userId` unique), with
  email, display name, profile id, `lastSeenAt`, playlists and playlist revision.
- `statocyst_device`: `(accountId, deviceKey)` unique; name, platform
  (`android`, `ios`, `desktop`, `web`), app version, `revokedAt`.
- `statocyst_library`: `serverId`, kind (`jellyfin`), name, ordered `urls`
  (each `lan`, `public` or `relay`), optional `relayHost` and `userName`, a
  `settings` JSON object (at most 16 KB), `version`, `updatedAt` (the sync
  cursor, strictly increasing across each account) and `deletedAt`. A partial unique index
  allows one live row per `(accountId, serverId)`.

Every query is scoped by the account id resolved from the caller; there is no
operation that accepts another account's id.

## No Secrets Rule

Statocyst stores account metadata, playlist references, locations and preferences. It must never hold credentials.
Library bodies are rejected with `400` if any key (at any depth) is a known
secret name such as a password, token, API key or access token, if a URL embeds
credentials or is not http(s), or if `settings` exceeds 16 KB. The same checks
run in the gateway DTO validation and again in the service. Jellyfin access
tokens stay on the device.

## Permissions

App scope `statocyst`, role `statocyst_user`, permissions `statocyst.session.read`,
`statocyst.device.register`, `statocyst.device.read`, `statocyst.device.revoke`,
`statocyst.library.read`, `statocyst.library.write`. They are seeded by a
standalone script, not by `scripts/seed-permissions.sh`:

```bash
POSTGRES_HOST=127.0.0.1 POSTGRES_PORT=5432 pnpm run permissions:statocyst:seed
pnpm run permissions:statocyst:validate
```

The seed is idempotent and expects the permissions schema to exist. It does not
assign the role to anyone: add a `role_assignment` for the user's `statocyst`
scoped profile.

## Operations

- Migrations: `nx run statocyst:typeorm:migration:generate|run|revert|show`
  (generate only through the Nx target, never by hand).
- Gateway wiring: service token `STATOCYST_SERVICE`, config key `services.statocyst`.
- Regenerate the client after route changes: `pnpm run get-openapi`, then
  `nx run statocyst-data-access:generate`.

## Sign-on

The gateway and authentication service own hosted OAuth sign-in. See the [configuration and release checklist](./oauth-checklist.md).

## Owner admin routes

Owner-only, under `/api/statocyst/admin`. They require `x-ot-appscope: owner-console` and an owner role (`owner`, `owner_console_owner`, `global_admin`, `system_admin`); no statocyst permission is involved. Library summaries never include `settings`.

| Method | Path                                          | Purpose                                                 |
| ------ | --------------------------------------------- | ------------------------------------------------------- |
| GET    | `/api/statocyst/admin/accounts?search=&page=` | Search by email (or exact account/user id), 25 per page |
| GET    | `/api/statocyst/admin/accounts/:id`           | Account, devices, library summaries                     |
| DELETE | `/api/statocyst/admin/devices/:id`            | Revoke a device                                         |

The service is reachable only through the gateway: compose publishes no port for it and the k8s Service is headless/cluster-internal. The platform web session uses a rolling cookie (`x-ot-app-id: statocyst`, 7-day idle window).
