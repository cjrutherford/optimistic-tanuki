# FinCommander budget-period accounting

Scope: R04/F2, summary and work-queue budget spending only. Local changes on `fix/fincommander-budget-periods`; no production deployment, schema migration or API shape change.

## Finding and repair

Budget risk previously summed every debit in a category/workspace, even outside the budget's stored dates. The shared calculation now includes only transactions whose transactionDate lies within the budget's inclusive startDate/endDate instants. Date objects and serialized date strings use the same instant comparison; explicit timezone offsets are respected. No implicit calendar-day expansion or automatic monthly renewal is introduced.

Both summary budget-risk counts and near/over-limit work-queue rules use this calculation. Workspace/category/debit boundaries and exact-cent aggregation remain. Invalid/missing period dates, reversed periods or invalid relevant transaction dates reject the calculation rather than inventing a total. Richer invalid-data diagnostics are not included in this slice.

Recorded Spending remains all-time recorded debits, despite the compatibility API name monthlySpend. This change does not claim calendar-month reports or reconciliation are complete.

## Evidence

A regression run against the original service produced three failing out-of-period cases and ten passes. The repaired summary suite passes all 17 cases, including inclusive start/end boundaries, one-millisecond exclusions, timezone offsets, workspace/category/credit isolation and invalid-date rejection. Existing fixtures now include real required dates; one dynamic fixture date was made deterministic within its explicit period.

The finance production Nx build passed. Formatting and git diff checks passed. Receipts: `.runtime-artifacts/finance-period-red.log`, `finance-period-final.log`, `finance-period-build.log`. No browser, real-database or full-platform build was run for this bounded calculation change.

## Still open

Currency-safe summaries and budget/inventory denomination, reconciliation, monthly report contract, inactive/expired budget policy, periodic renewal, import duplicates/retries, full resource authorization matrix and operational recovery remain acceptance work. This fixes one bounded F2 defect; FinCommander is not fully production-qualified.

Accounts have currencies, while budgets and inventory values do not. The operator has been asked whether first release should separate totals per currency without FX or restrict ledgers to USD. Do not infer currency from entity membership, silently combine currencies or add exchange-rate conversions.
