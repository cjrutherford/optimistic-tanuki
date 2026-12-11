# P01 — Setup Console repair acceptance

Date: 2026-12-11. Baseline `c221c72c8` plus current uncommitted repairs. Environment: local host, Node 24.22.1, pnpm 11.0.9, system Google Chrome, real local Docker. Status: **locally verified for the scope below; no production deployment or whole-platform certification.**

## What changed

- Launcher PID/mode/credential state is private to a workspace and port; stop refuses an unrelated process. Disposable workspace, prebuilt-artifact and no-open-browser options make the actual launcher testable without touching the shared checkout configuration or stack.
- Fresh installations return wizard step zero. A gateway elsewhere on the host can no longer cause a status read to activate this workspace; completion requires explicit activation.
- Unknown API requests return 404 instead of entering SSR after body parsing. This removes the observed consumed-request-body server errors from optional browser telemetry/registry requests.
- Secret/OAuth and temporary operator-password writes use owner-only permissions. Existing files are restricted before new credentials are written. Operational secret files were not edited in this acceptance run.
- The existing browser suite now tests a genuinely empty installation instead of assuming a saved deployment exists. Anonymous checks avoid Playwright's inherited default credentials. Temporary configuration roots are cleaned up after the suite.

## Evidence

| Check                                    | Result / artifact                                                                                                                                                                       |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm nx test setup-console --runInBand` | 14 suites, **341 tests passed**; [unit log](unit.log)                                                                                                                                   |
| `pnpm nx e2e setup-console-e2e`          | **7 passed**, no unexpected skips; [E2E log](e2e.log)                                                                                                                                   |
| `pnpm nx build setup-console`            | Passed, including dependent tasks                                                                                                                                                       |
| `pnpm nx build admin-api`                | Passed                                                                                                                                                                                  |
| Launcher lifecycle helper                | Six stage assertions passed; [earlier standalone output](launcher-lifecycle.log); final helper, including running-container/private-secret checks, also passed inside the final E2E run |
| Browser rendering                        | [Authenticated fresh wizard](fresh-wizard.png); no server 5xx responses observed by the browser assertion                                                                               |
| Artifact binding                         | [SHA-256 hashes](artifact-hashes.json) of the built Setup Console and Admin API used for acceptance                                                                                     |
| Shell/whitespace                         | `bash -n scripts/first-install.sh` and `git diff --check` passed                                                                                                                        |
| Cleanup                                  | No disposable `otp01*` containers or listener on the test suite's port 8099 remained                                                                                                    |

All Nx commands used `NX_NO_CLOUD=true NX_DAEMON=false NX_ISOLATE_PLUGINS=false`; E2E also used `CI=true`. Existing build warnings and Node deprecation warnings were not converted into success claims about their removal.

The reproducible [lifecycle helper](../../../../apps/setup-console-e2e/acceptance/lifecycle.cjs) is invoked by the checked-in E2E suite. It starts the real launcher in a temporary workspace, deploys a uniquely named cached Alpine service with no network/host ports, uses the real Admin API activation endpoint to write the fixture completion marker, observes automatic console shutdown, reopens reconfiguration, persists edits, rotates the credential, rejects the old credential and stops the console while preserving other-port state. Teardown removes only its own Compose project and temporary data. It does not use a mocked Docker CLI or fake activation HTTP server.

## Scope limits and remaining acceptance

This closes the bounded P01 console access/lifecycle repair checks. It does **not** prove all seven wizard pages, first-time operator account creation, real authentication/profile/permissions/database provisioning, every migration/seed, SMTP/OAuth setup, Kubernetes, multi-host deployment, mobile/accessibility or a full production install. Admin API activation here used a fixture with no pending new operator account. Those broader installer/product checks remain open and must not be represented as accepted because the console lifecycle passed.

No public application, shared Compose stack, live registry record, operational secret value or account was changed. The [platform acceptance plan](../../../plans/2026-12-10-platform-acceptance-completion.md) retains the remaining work; P02 Store browser acceptance is the next bounded repair slice.
