# Setup Console

Setup Console is a restricted local bootstrap/reconfiguration tool, not a public application.

**Customer qualification covers Core Compose only.** New installations select Gateway, Authentication, Profile, Permissions and Owner Console. Local operator login requires no external provider. Keep optional services, additional application routes, Kubernetes, SMTP and third-party identity providers pending separate qualification. Existing saved selections are retained.

Run `bash scripts/first-install.sh setup` from the workspace. The launcher binds the built server to `127.0.0.1`, explicitly enables it, and creates a private access credential at `.runtime-artifacts/setup-console/<port>.access-token`. Sign in through the browser's HTTP authentication prompt with username `setup` and the password in that file. The token is not a platform user password. Initial setup stops the console after completion; stop reconfiguration explicitly with `bash scripts/first-install.sh stop`.

For a direct built-server launch, set `SETUP_CONSOLE_ENABLED=true` and a `SETUP_CONSOLE_ACCESS_TOKEN` of at least 32 characters (prefer 32 random bytes encoded as hex). Without both, all console routes return 404. Every UI/static/API request requires the separate Basic credential. Socket peers and Host headers must be loopback; cross-origin requests are rejected. Responses disable caching. `PORT` defaults to 8099 and must be a valid TCP port.

Use an authenticated SSH tunnel for access from another machine; do not publish this port or proxy it under a public hostname. Do not put the credential in a URL, shared logs or source control. To rotate it, stop the console, remove its private per-port credential file, and relaunch. Clear the browser's remembered Basic credential or use a fresh browser session. The credential grants access to sensitive configuration and secrets, so only trusted operators should receive it.

After updating an existing installation, restart the console through the updated launcher. Its authenticated status polling replaces the previous unauthenticated readiness checks. Existing operator workflows must not continue running an older unrestricted process.

Verification targets: `pnpm nx test setup-console --runInBand --testFile=setup-access` and `pnpm nx build setup-console`, with `NX_DAEMON=false NX_ISOLATE_PLUGINS=false`. See the [acceptance plan](../../docs/plans/2026-12-10-platform-acceptance-completion.md) for the remaining disposable first-install/reconfigure rehearsal.

## Isolated acceptance and lifecycle state

PID and mode files now live beside the credential under `.runtime-artifacts/setup-console/<port>.{pid,mode}` in the selected workspace. Stop/reconfigure uses that workspace and port; it refuses an unrelated process recorded in a stale PID file. Legacy global `/tmp` state is not trusted.

For disposable acceptance, `SETUP_WORKSPACE_ROOT` selects a separate configuration/Compose/state directory, `SETUP_CONSOLE_SKIP_BUILD=true` uses the already-built console from this checkout, and `SETUP_CONSOLE_OPEN_BROWSER=false` suppresses opening a desktop browser. Normal launches still build and open the browser. Explicit deployment/secrets path overrides are preserved. The selected workspace's Compose file is the only file used by the launcher's final stack start.

Status reads never activate an installation from an unrelated gateway. Initial setup requires explicit activation; a blank workspace starts at step zero. Saved secrets, OAuth credentials and temporary operator passwords are written owner-only, including previously permissive files when saved again. Existing operational files are not silently rewritten by this code change.

Build `setup-console` and `admin-api`, then run `pnpm nx e2e setup-console-e2e` with the standard Nx environment flags and system Chrome. The suite uses temporary data and a unique Docker Compose project with cached `alpine:latest`; it never stops the shared stack. It checks the fresh authenticated wizard, real configuration persistence, access denials, disposable service deployment, activation through Admin API, reconfiguration, credential rotation and stop. This verifies console lifecycle, not the entire platform's database provisioning or new-owner account creation.

## Fresh core installation acceptance

Run `NX_NO_CLOUD=true NX_DAEMON=false NX_ISOLATE_PLUGINS=false pnpm nx run setup-console-e2e:full-install`. This uncached target builds Setup Console/Admin API and compiles the current Go compiler, then exercises validation, artifact generation, infrastructure, migrations, automatic permission seeding, rollout, operator creation, activation and authenticated session restoration from fresh databases. It also verifies that activation before seeding creates neither an account nor a completion marker.

Prerequisites: Go, working Docker, and cached `postgres:17`, `redis:7-alpine`, `e2e-db-setup:latest` and the Authentication/Profile/Permissions/Gateway/Owner Console images used by the checked-in E2E stack. The fixture uses `pull_policy: never`, unique project/volume names and random loopback ports outside the OS ephemeral source-port range. It removes its containers, volume and generated credentials. The browser suite covers all seven pages separately. Optional service profiles, Kubernetes deployment and live mail/OAuth providers require separate acceptance.

The normal first-install launcher now compiles current Go source into `.runtime-artifacts/setup-console/admin-env` and passes `SETUP_CONSOLE_COMPILER_PATH` to the console. Go is required for that source-build path. This avoids silently using the old tracked binary. Direct/prebuilt launches can set that variable explicitly.

`local` is supported for Compose and rejected for Kubernetes. Database initialization runs the deployment's `db-setup` container, then its canonical Permissions seed container. Both must succeed. After a full core rollout, bootstrap endpoints must be listening before activation is offered. Admin API checks required role definitions before creating an operator and persisted assignments before writing the setup-complete marker. Fresh installation no longer needs an external seed command.

## Compose launch and recovery

The wizard configures application routes separately from backend services. Owner Console is required for the operator handoff. The launcher starts only enabled services and their Compose dependencies, including Owner Console on older installations that record it only as an app. Existing installations should review the enabled service list before restarting. A target other than Compose or a mixed target blocks launch. When editing another environment, restart the launcher with its deployment and secrets file paths before deploying it.

Save a private copy of the deployment file and secrets and take a database backup before upgrading. On failure, inspect the failed phase and verify which containers are still running. Resolve any port or service conflict before continuing. Use Back to correct settings or restore your known-good configuration, then select Retry from build if the failure screen is still open. Retry repeats the pipeline including migrations. It does not undo database changes. If a migration partly applied, check its recovery procedure before repeating it.

To exercise fresh provisioning from local build output, first build the application targets below. Cache `node:24-bookworm-slim` in place of the five application images and keep the database, migration and Redis prerequisites above. The fixture mounts the built outputs and dependencies read-only. This mode checks local artifacts and leaves published images untested.

```sh
export NX_NO_CLOUD=true NX_DAEMON=false NX_ISOLATE_PLUGINS=false
pnpm nx run-many -t build -p authentication profile permissions gateway owner-console
SETUP_TRIAL_LOCAL_BUILDS=true pnpm nx run setup-console-e2e:full-install
```
