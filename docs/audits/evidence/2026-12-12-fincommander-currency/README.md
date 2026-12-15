# FinCommander currency accounting — local release slice

User decisions: separate totals per currency, no conversion; backfill existing budget/inventory amounts as USD. No production deployment or push is included in this slice.

## Changes

A generated TypeORM migration adds non-null USD-defaulted currency columns to budgets and inventory. Create/update contracts and services carry denomination; the shared editor controls expose it. Defaults preserve omitted-currency compatibility. The migration's down path drops those currency columns; rolling back after non-USD values are entered loses denomination metadata and needs an operator data-preservation plan.

Summaries group account balances, debit spending, inventory values, liabilities and net worth by currency. Transactions use the caller-scoped account map. Missing/orphan or malformed denomination stays in an explicit unresolved group. Currency codes are trimmed and uppercased; three-character code shape is validated, not a complete ISO currency registry. No FX lookup, conversion or mixed-currency addition occurs. Legacy monetary aggregate fields are null when several groups prevent a combined total; consumers must use currencyTotals. Counts remain available.

Budget alerts compare only matching currency/category/workspace debits within stored dates. Recorded Spending retains all-time semantics. The dashboard and FinCommander overview/account views show currency groups; budget/account rows use their denomination and assets show their selected currency. Shared common-ui cards and form-ui currency inputs are reused.

## Verification

Receipts are under `.runtime-artifacts/finance-currency/`.

- Regression: mixed USD/EUR summary failed on the old service (300.30 incorrectly combined); repaired summary tests pass 20 cases, including unresolved accounts and malformed legacy codes.
- Finance suite: 344 tests passed before the final focused additions. Budget/inventory CRUD: 29 passed. Real migrated-Postgres integration: 1 passed, proving persisted USD/EUR separation, no foreign-profile balance inclusion and no EUR spending against a USD budget. Test transaction rolled back; fresh database tenant count returned zero.
- UI component tests: 11 passed across dashboard, account list, budget planner and asset tracker. FinCommander overview/account tests: 6 passed. Mixed-currency cards and selected currency payloads are covered.
- Generated migration applied to a fresh database and an upgrade fixture; legacy budget/inventory rows read USD. Revert/reapply succeeded on the isolated fresh database. Governance validation passed.
- API export and Orval client generation succeeded; repeated finance generation was byte-identical after formatting.
- Five affected lint targets passed. Final development-stack build passed for 51 projects plus 29 dependency tasks. Independent read-only review found no proven defect in the bounded currency changes.

The initial database integration attempt inherited POSTGRES_HOST=db and could not connect. It passed with the explicit isolated loopback host. The initial stack build found an overlooked nullable summary consumer; overview/account displays were repaired before final verification.

The owned PostgreSQL17 test container was removed. No production/shared database was used. No authenticated browser E2E, production-image build, live bank integration or deployment was run for these local changes.

## Remaining acceptance

This is not whole FinCommander production sign-off. Currency treatment in recurring-payment/planning projections, complete formatter coverage, supported minor units beyond persisted two-decimal amounts, account-denomination lifecycle, reconciliation, import/retry behavior, broader resource authorization and operational recovery remain VERIFY. Do not advertise universal multi-currency financial correctness from summary tests alone.
