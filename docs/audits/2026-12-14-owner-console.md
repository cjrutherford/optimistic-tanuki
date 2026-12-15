# S02 · Owner Console

**Decision — local core trial passed, production sign-off remains open.** The console is a supporting application. Qualify privileged actions alongside the services and workspaces enabled for the intended release. This trial made no changes to Tanuki Central, sent no customer messages and performed no production deployments.

## Follow-up on Tanuki Central

The [live audit and configuration steps](2026-12-14-owner-console-live.md) distinguish the repaired Admin API and verified live security monitoring from open Directory, proxy error handling and data prerequisites. The deployed application code remains on `sha-5a76a43`.

Local changes bind app configuration reads and edits to the workspace selected in Business sites. Social review includes the community and moderation includes the report ID. The gateway requires a unique active owned workspace and checks the workspace grant. The two app-wide report queues require a matching product profile and permission in that product. The proxy still identifies the caller as Owner Console. An unselected workspace or community produces no scoped list request, so aggregate counts without a selection cannot establish a platform-wide zero.

Before sign-off, test with a real active workspace and a separate unrelated operator. Verify scoped read, edit, publish, rollback, report resolution, audit history and denial in the other workspace. Check each app-wide queue against its own profile and grants. The production database had no workspaces at inspection. No test customers or reports were added.

### Verification after the repair

Admin API, Gateway and Owner Console built. Focused suites passed 18 Admin API tests, 164 Gateway tests and 206 Owner Console tests. Three initial browser failures were resolved by handling the unselected designer route, opening Themes with a workspace and providing the missing blog catalog fixture. The three focused browser cases passed, then 57 mocked Chrome cases passed with retries disabled and two optional screenshot jobs skipped. The mock server deliberately points the gateway at port 9, producing background fetch warnings. This run covers the UI with fixtures. The additional gateway check for workspace-free report reads and writes passed in the focused gateway suite.

For app-level reports, assign the appropriate product profile and the corresponding `local_hub_operator` or `client_interface_operator` role through normal provisioning. Verify `content.report.review` in the target product. The two operator endpoints send an explicit null workspace to Social because omitting that filter would include community reports. Use the community queue for workspace reports.

## Coverage

The [inventory](2026-12-14-owner-console-inventory.md) lists 54 navigation entries, 65 documented mutation workflows and 233 service call sites. The counts overlap. Ten entries rely on the shell gate alone. Some operations are in generated clients or shared components. The mutation fixture's “complete” flag describes UI wiring only.

| Surface                        | What was checked locally                                                                                                                                                                          | Remaining release proof                                                                                                                                                                                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication and governance  | Fresh operator, cookie session, real grant lookup through the console proxy, unauthorized and invalid writes, successful narrow update and retry, PostgreSQL readback and redacted gateway events | Role assignment, revocation and cache invalidation across sessions. Verify per-record history and retention beyond request logs.                                                                                                                                                                    |
| Moderation and directory       | Forum moderation and community removal permissions corrected. Guard cases for social and forum decisions, community and membership changes. Browser navigation and dialog checks with fixtures.   | Use real reports from two isolated communities. Confirm scoped visibility, conflicting decisions, replay and durable moderator history. Qualify directory jobs, rights, suppression and Daylight separately when enabled.                                                                           |
| HAI intake                     | Separate read, update and reply grants on ordinary and HAI leads. Existing HAI owner check retained. Read-only UI, failed send, double submission and retry tested locally.                       | Verify real tenant and recipient isolation with a test mail sink. Confirm delivery history and server-side duplicate suppression after ambiguous timeouts. A pending button lock cannot ensure exactly-once email delivery.                                                                         |
| Signal House                   | Processing overview and single/batch retry controls, permission checks and overlapping submission protection                                                                                      | The console covers processing recovery. Content review, abuse decisions and appeals still require workflow evidence. Verify authorization and queue effects with real jobs.                                                                                                                         |
| Commerce and sites             | Site selection carried to private product reads and changes, scoped catalog resolution, disabled creation without a site. Store permission metadata and limited-grant guard checks.               | Prove cross-site denial and product persistence against two real stores. Verify order, subscription, booking and invoice retries with provider test credentials before enabling payments.                                                                                                           |
| Admin API and optional modules | Owner authorization, deployment controller and image controller tests. Live status, image inventory and OAuth configuration reads passed after the host repair.                                   | Deployment and OAuth changes, registry publication, security interventions, hardware, Statocyst and other optional integrations are outside Core Compose acceptance. Inventory each enabled operation and prove limited authority, reversal or safe retry, and durable evidence before enabling it. |

## Findings and changes

- A failed or incomplete roles lookup used to open the console. It now blocks access and offers a fresh check. Protected links restore the browser session before evaluating the page guard.
- Lead access previously depended on configuration editing. The canonical seed now declares separate contact and resource permissions for `owner` and `owner_console_owner`. **Apply the canonical permissions seed before upgrading existing installations.** Review delegated grants individually. Configuration editing alone no longer enables the inbox.
- The live trial exposed object-to-string conversion on scope updates. Invalid fields are rejected and the URL identifies the record. The client now includes the required ID, and scope lookup uses the actual gateway route.
- Gateway request diagnostics now use the platform's structured allowlist. They carry the method, matched route template where allowed, time, outcome, status and a profile hash when available. They omit bodies, credentials and query strings. They are operational evidence only. They do not provide a tamper-resistant business ledger, target identity or proof of downstream delivery.
- An explicit route policy resolves the selected business site while keeping the console caller's authentication checks. Workspace permission checks still run. The product page previously queried a public listing and omitted the site on delete.

## Verification

- [17 fresh-install checks](evidence/2026-12-14-s02/results.json), [database counts](evidence/2026-12-14-s02/database-readback.json) and [build hashes](evidence/2026-12-14-s02/artifact-hashes.json). The disposable trial narrowed the bootstrapped operator's grants to `appscopes.update` before the first guarded write. Anonymous PUT returned 401, DELETE returned 403 and malformed PUT returned 400. The row remained unchanged. Two identical valid PUTs returned 200 and the row held the expected value after each. The trial checked the gateway log and removed its isolated stack. Hashes describe the core trial before the later commerce and dashboard routing edits.
- 69 gateway contract cases cover all 65 mutation rows plus four contact reads. They exercise the permission guard and RolesService with an explicit grant and an unrelated grant. Profile, permission storage, RPC, cache and workspace lookup use fixtures. Tagged commerce routes also run the workspace guard. These tests do not execute downstream writes.
- Owner Console initially passed 97 of 99 suites. Focused reruns passed after correcting a managed-media fixture and grant seeding. The preview test uses a public URL because unverified managed assets are intentionally blocked. Gateway initially passed 164 of 165 suites with six skipped tests. The trainer tests now verify that the authenticated owner overrides supplied owner IDs. Affected reruns passed. Additional focused runs passed for permissions (50), Admin API (16), console actions (23), product and workspace UI (75) and the mutation fixture (5). Counts overlap with earlier runs.

- Chrome passed 57 browser checks with retries disabled. Two opt-in screenshot tasks were skipped. The run covered all navigation entries, restoring a protected product link, denial and recovery, and confirmation dialogs. API responses and external font CSS were stubbed. The deliberately unavailable backend produced server-side fetch warnings. No live delivery, purchase, deployment or worker execution is implied.

## Reproduction

Run from the workspace root with Docker, Go, Chrome and the cached Core Compose dependencies used by P01. The installer fixture creates an isolated project and disposes of its own database. It must never receive a shared database or deployment directory.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
pnpm nx run-many -t build -p setup-console admin-api authentication profile permissions gateway owner-console
OWNER_CONSOLE_TRIAL=true SETUP_TRIAL_LOCAL_BUILDS=true INSTALLER_EVIDENCE_DIR="$PWD/.runtime-artifacts/s02-local" pnpm nx run setup-console-e2e:full-install
pnpm nx test gateway --runInBand --testFile=owner-console-contract
CI=true OWNER_CONSOLE_MOCKED=true pnpm nx run owner-console-e2e:e2e:ci --workers=3 --retries=0
TS_NODE_PROJECT=apps/owner-console/tsconfig.app.json TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node","esModuleInterop":true}' node -r ts-node/register/transpile-only apps/owner-console-e2e/acceptance-inventory.ts
```

[Live Tanuki Central diagnosis and remediation](2026-12-14-owner-console-live.md) covers the deployed revision separately from this local trial.
