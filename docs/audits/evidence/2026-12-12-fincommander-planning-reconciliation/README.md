# FinCommander funding boundaries and balance deltas

Local bounded continuation of R04/F2–F3. These changes do not complete reconciliation or planning currency qualification. No deployment, push or new schema migration occurred in this slice.

## Findings and repairs

Goal funding-account validation and directive previews previously filtered by account/entity/app but omitted the caller's user and profile. They now preserve full FinanceScope, including active-account restriction. A query-behavior regression proved that a same-entity foreign-profile account could otherwise populate a preview. This is repository-side evidence, not a claim that a production disclosure was observed.

Approved goal funding creates a recurring instruction. Forecasts previously counted that row as an ordinary expense and also generated the plan's goal-funding event. The regression showed a 30,000-cent erroneous reduction across three months. Directive-linked and goal-funding recurring rows are now excluded from the ordinary recurring loop; plan-specific goal events remain the source for those contributions.

Account balance updates previously calculated a new value from a potentially stale read. They now apply an exact, scoped PostgreSQL increment, avoiding lost concurrent deltas. Transaction edits use exact-cent subtraction, and creation rejects invalid precision before persisting a transaction. This repairs individual delta arithmetic; it does not make the transaction row and its balance effects one atomic ledger operation.

## Verification

- Goal funding privacy regression: failed before repair; goal CRUD/directive/projection tests passed afterward.
- Projection approval regression: failed before repair (415,000 instead of 445,000 cents); repaired forecast test passes.
- Atomic-delta unit regressions failed against old writes; the final finance suite passed 351 tests, with 2 database cases skipped in the default run.
- The explicit real-Postgres suite passed both cases. It proves persisted currency separation and private scope, plus three concurrent 0.10/0.20/0.30 balance deltas totaling exactly 0.60. Foreign-profile and invalid-precision updates leave that balance unchanged.
- Database fixture transactions rolled back; tenant count returned zero. The owned database container is removed after verification.
- Finance lint and the full development-stack build passed (51 projects plus 29 dependency tasks). Independent read-only review found no proven new defect in the bounded changes.

Receipts: `.runtime-artifacts/finance-planning/`, plus `finance-funding-red.log`, `finance-projection-red.log`, `finance-balance-red.log` and `finance-planning-green.log` in `.runtime-artifacts/`. Initial transaction-test compilation failed because a persisted decimal-string fixture needed an explicit type cast; the corrected test and full suite passed. No live authenticated API/browser test or load benchmark was run in this slice.

## Remaining release blockers

- Transaction create/update/delete and associated account deltas still span separate writes. Failure between writes can leave reconciliation drift. Next repair must cover atomic commit/rollback, authorization before mutation and deterministic locking/order for cross-account moves, with real-database failure injection and concurrent edits.
- Forecasts still combine workspace accounts and recurring amounts without a complete denomination contract. Mixed-currency forecasts and recurring/goal labels are not accepted for release. The grouped summary work must not be advertised as proof of currency-safe planning.
- Complete scope matrices, bank sync idempotency, recovery, minor-unit qualification and restore evidence remain open. FinCommander is still conditional for production readiness.
