# Daylight next-release repair evidence

Status: **locally verified**. No deployment or whole-product production acceptance.

This batch follows the [discovery assessment](../2026-12-11-nashville-source-repair/discovery-assessment.md) and [failure-email diagnosis](../2026-12-11-daylight-alerts/README.md). The earlier production source-data repair is a separate receipt.

## Implemented boundaries

- Document trials use the platform scanner, fail closed, cap downloads at six files and 32 MiB, close ephemeral storage and avoid durable OCR caches.
- Publisher requests honor selected robots groups, the most restrictive valid crawl delay, path restrictions and redirect-hop checks. Failed requests consume bounded budgets. Private-address and restricted-publisher protections remain in the outbound client.
- A 90-second soft crawl allowance leaves candidate-validation time within a five-minute discovery deadline. Search and pending parse promises share that deadline; built-in search transports receive cancellation.
- Reported incomplete discovery, search-provider failure and thrown source errors retain reasons and retry after an hour. Completed no-result searches retry after a day; completed coverage uses the configured interval. Empty directory answers expire after a day.
- Publication contention persists as deferred on run and stage, retains global serialization, releases the run lease and avoids the pipeline-failure counter. Commands return nonzero for unknown towns and failed, blocked, overlapping, deferred or incomplete work. Backfill retains failed-day counts after later successes.
- Failure incidents remain open through running/skipped/unknown/deferred retries, alternating causes, and no-source discovery. Confirmed success or partial success resolves them. New no-source alerts remain suppressed.
- Same-state synchronization preserves configured county ancestry; a state change resets ancestry and state together. DB-backed registry snapshots never write stale configuration back over operator repairs or source blocks. File-backed registry import behavior remains available.
- Operator source refresh reloads DB data without Social synchronization, records a reason and authenticated actor, and returns actual loaded source health. Block/pin changes refresh the active registry immediately.
- The benchmark separates cold-start from seeded recovery, removes curated sources/websites from cold-start input, enforces a positive exact-recall threshold and requires Nashville's municipal archive. Live qualification requires the real scanner.

## Verification

| Check                                    | Result                                                |
| ---------------------------------------- | ----------------------------------------------------- |
| Sourcing suite after review fixes        | 34 passed                                             |
| Document/payload suites                  | 29 passed across four matched files                   |
| Core HTTP/robots policy                  | 14 passed                                             |
| Directory negative-cache regression      | 1 passed                                              |
| Schedule/command helpers                 | 23 passed                                             |
| Nest scanner composition                 | 1 passed                                              |
| Gateway refresh route/permissions        | 16 passed                                             |
| Health/incident DB suite                 | 12 passed                                             |
| Migrated locality sync                   | 10 passed                                             |
| DB registry/repair/block continuity      | 9 passed                                              |
| Publication unit suite                   | 10 passed                                             |
| Focused runner DB / atomic serialization | 3 / 1 passed                                          |
| Core and adapter typechecks              | Passed                                                |
| Full development build                   | Exit 0; 51 projects plus 29 dependency tasks          |
| Real Node helper-process exit checks     | Deferred/mixed/unknown = 1; success/empty-success = 0 |
| Diff whitespace check                    | Passed                                                |

Four selected service DB suites contained 34 cases. Health, source operations and source-store suites passed; after correcting the registry assertion to account for disabled sources being omitted from rendering, all nine registry cases passed. Subsequent alert-review regression also passed all 12 health cases. These are targeted runs, not a complete DB-suite claim.

Checks use NX_DAEMON=false, NX_ISOLATE_PLUGINS=false and NX_NO_CLOUD=true with the owning pnpm Nx target. Local logs are in .runtime-artifacts/daylight-release; final build receipt is build-dev-final.log. The initial build was intentionally interrupted for review fixes (exit 143), then the final build passed. Build generated no additional tracked edits.

Independent review found three material issues: search outside the overall deadline, a trial outliving it, and noSources resolving an unrecovered incident. All were repaired and checked. Hung-search and no-source-alert behavior reproduced before correction. The pending-parse fixture was corrected after implementation, so it has green evidence without valid captured RED. The new policy helper/parser likewise has no captured RED; typecheck failures are not counted as regression reproduction.

## Operator refresh

POST /api/local-hub/operations/sources/:slug/refresh accepts a body containing reason, under an authenticated session with sources.manage permission. The gateway supplies the actor. The operation returns the loaded source-health report and records a refreshed event in the decision log. It reloads the process registry from DB; it does not crawl, publish or synchronize Social. Existing versioned gateway routing also supports the v1 prefix.

## Isolation and remaining acceptance

Database checks used only disposable postgres:17 container ot-daylight-release-db-20261211 on loopback. Final readback found zero civic*t*\* schemas; the owned container was removed. No deployed/shared DB was used.

The scanner API cannot abort an in-flight scan. The trial closes its ephemeral store on timeout, preventing late retention/parsing; the scan itself retains its bounded service deadline. Publisher-request accounting excludes separate directory/search APIs; their calls have separate bounds, and search receives overall cancellation.

No live crawl/recall qualification, real ClamAV qualification, private recorded-corpus replay, full Nest one-shot, authenticated live refresh round trip, production rollout or deployed Nashville edition readback was performed. Fresh-install curated-source import and fresh/upgrade coverage equivalence remain open. County preservation does not infer missing relationships. Novel hosts need review and are not automatically false positives. Existing Tifton material still needs controlled reclassification/regeneration after a reviewed deployment.

Claims: COMPLETE for the bounded local fixes above; VERIFY for runtime/deployment and corpus qualification. RR-07 and the external operational gates remain conditional.
