# Installer gap closure — 2026-12-11

## Result

**The isolated local Compose core installer completes without manual recovery.** The default local provider validates and generates real artifacts; fresh databases migrate; the installer runs the canonical permission seed; a new disposable operator is created and activated; login and session restoration work through Gateway and Owner Console. Anonymous access is denied. No public deployment or shared-stack restart was performed.

The initial [dry-run blockers](../2026-12-11-full-setup-dry-run/README.md) are locally closed at this scope. This does not certify every optional application, Kubernetes, live SMTP/OAuth, all wizard-page interactions or production deployment.

## Repairs

- Go compiler accepts `local` for Compose only, uses a single-instance local profile with no cloud storage/load-balancer settings, and shares provider validation between validate/generate paths. Unknown providers and local Kubernetes fail validation.
- The launcher compiles current Go source and passes an explicit compiler path, rather than silently using an outdated tracked binary. The tracked prebuilt binary was not replaced.
- Database setup runs the selected deployment's `db-setup` container. The migration script preserves configured Postgres user/password/port instead of overwriting them with host defaults.
- The canonical Permissions seed runs automatically in that deployment's Permissions image. Migration or seed failure stops setup; the seed progress step cannot silently report success.
- Admin API verifies required role definitions before creating an account, checks persisted role assignments after bootstrap, and refuses activation if no authorized operator exists. It cannot mark an empty or missing-permission installation complete.
- A core rollout waits for Gateway/identity TCP readiness after container replacement. The full dry run exposed this missing readiness boundary; the regression now rejects an unready rollout.

## Executed checks

All Nx checks used `NX_NO_CLOUD=true NX_DAEMON=false NX_ISOLATE_PLUGINS=false`.

| Check                                         | Result                                                                                                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm nx run setup-console-e2e:full-install`  | Passed, uncached target; real compiler and full core API path with no manual seed/recovery; [log](full-install.log), [phase assertions](results.json) |
| `pnpm nx test setup-console --runInBand`      | 14 suites / 342 tests passed; [log](setup-unit.log)                                                                                                   |
| `pnpm nx test admin-api --runInBand`          | 16 suites / 91 tests passed; [log](admin-unit.log)                                                                                                    |
| `CI=true pnpm nx e2e setup-console-e2e`       | 7 checks passed; [log](browser-e2e.log)                                                                                                               |
| Go configurator/domain/generate package tests | Passed; [log](go-focused.log)                                                                                                                         |
| Setup Console and Admin API production builds | Passed as prerequisites of the fresh-install target; dependent library builds reused only when unchanged                                              |
| Shell syntax and diff whitespace              | `bash -n scripts/first-install.sh scripts/setup-and-migrate.sh` and `git diff --check` passed                                                         |

The full core acceptance is implemented by [the harness](../../../../apps/setup-console-e2e/acceptance/fresh-platform.cjs) and [its compiler-building wrapper](../../../../apps/setup-console-e2e/acceptance/run-fresh-platform.cjs), wired to an explicit uncached Nx target. The fixture starts with no user, role seeds or reused database volume. Before the database/seed step it asserts that activation fails, no account is created and no marker exists. It then invokes the installer's own migration/seed endpoint, deploys the selected services, activates the pending operator, verifies removal of the temporary operator-password file and exercises the real authenticated session through both Gateway and the console proxy. No SQL permission injection or external seed recovery command is used.

Fresh database migration/role readback is [recorded here](database-readback.json). Runtime [image IDs](image-ids.json) and [compiled artifact hashes](artifact-hashes.json) bind the evidence to the tested artifacts. Cached service images and the real repository migration scripts were used; no claim is made that every service image was rebuilt.

## Broader Go test limitation

A broader `go test ./...` found two legacy CLI failures: `TestParseArgsTUI` and `TestParseArgsServe`, which expect commands no longer supported by the current CLI. Running those same tests against an archive of unchanged HEAD reproduced both failures; [baseline log](legacy-cli-baseline.log). The CLI sources/tests were not modified in this slice. The affected compiler packages and actual generate/validate workflow passed. This report does not claim the entire Go suite is green.

## Isolation and cleanup

All database/password/session values were generated for private temporary fixtures. Services used unique Compose projects, private volumes and loopback-only test ports. The migration source mount was read-only. The installer seed ran in the isolated Permissions container. No operational secrets, public accounts or existing databases were used.

The first acceptance attempt reached rollout but exposed the missing readiness wait. A later test attempt hit an ephemeral-port collision; the harness now allocates distinct loopback ports outside that source-port range. Both subsequent fresh runs passed the full core path, including the final Nx target run. These failed attempts were not counted as passes.

[Cleanup verification](cleanup-verification.json) confirms zero containers and volumes for all four private attempts. Each fixture removed its configuration, generated credentials and sessions. The [final outcome](outcome.json) records success and cleanup. No commit, push or deployment was performed.
