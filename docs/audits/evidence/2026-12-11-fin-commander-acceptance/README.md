# FinCommander bounded acceptance fixes — 2026-12-11

Status: locally verified. FinCommander remains conditional for production release. No production deployment or restart occurred.

## Decision and changes

The operator chose profile-private ledgers within entities. Membership copy and the [release contract](../../../product/FIN-COMMANDER-RELEASE-CONTRACT.md) now state this boundary. Existing profile/entity/app scope filters remain in place. Account reads and mutations consistently return RPC 404 for missing or inaccessible records; a prior foreign read returned HTTP 200 with a null body, not established leaked data.

Summary aggregation now uses exact integer cents for persisted two-decimal values and budget thresholds. Invalid precision and numeric results that cannot round-trip exactly are rejected. Recorded Spending replaces the misleading Monthly Spend label; the API field remains compatible. Currency separation and reporting periods remain open.

The shared profile editor defers input-driven close until after Angular input checking, invalidates stale deferred closes, and preserves synchronous user close. This repairs the personal-to-business settings flow.

## Evidence

- Final full FinCommander browser suite: **6 passed**, no retries, system Chrome, fresh isolated Docker database. Includes canonical registration/onboarding and financial workflows, OAuth restore, personal-to-business settings, and the five-profile membership/account boundary matrix.
- The matrix proves owner account privacy against administrator/member profiles, unrelated callers including their own valid entity header, foreign deletion attempts, and revoked membership. It is not a complete resource-by-resource authorization audit.
- Targeted tests: exact-money/summary **15 passed**, account controller **22 passed**, shared profile editor **25 passed**, entity membership component **6 passed**.
- Final development build: **51 projects plus 29 dependency tasks passed**. This is a development build, not production-image qualification.
- Runner regression test passed three behavioral scenarios: scoped cleanup, local-image use without pulls, and interrupted pull without startup.
- Independent review reported no proven findings in the bounded money, account-error and editor-lifecycle changes.
- `git diff --check` passed. Owned FinCommander test containers and volumes were removed; shared services were left running.

Local receipts: `.runtime-artifacts/fin-commander-acceptance/full-e2e-final.log`, `build-dev-privacy.log`, `focused-e2e.log`, and `runtime-current.json`. Runtime receipt records image IDs, mounted current bundles and artifact hashes. Tests used current development bundles mounted into cached dependency images, not newly built release images. No explicit record-recovery test in a newly created browser session was added.

## Test-runner incident

The existing runner's global image/cache cleanup executed during the first interrupted local attempt before it was discovered. The previous cache state cannot be reconstructed. The runner now tears down only its own compose project and no longer invokes global image cleanup; a behavioral regression test protects this boundary. Production was not accessed by these runs.

## Remaining release gates

Currency-separated totals, period reporting, reconciliation and other financial projections; malformed/duplicate import and retry behavior; bank-provider and credential handling; full resource authorization matrix; fresh-session data recovery; mobile/accessibility/load qualification; production image/version evidence, backup restore and rollback. These remain VERIFY or deferred work rather than accepted production capability.
