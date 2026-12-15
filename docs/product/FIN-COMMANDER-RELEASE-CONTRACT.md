# FinCommander first-release data boundary

Operator decision: 2026-12-11 — keep ledgers profile-private inside entities.

Entity membership grants access to the entity and its membership metadata. It does not grant access to another profile's ledger records. Account, transaction, budget, recurring-item and inventory operations must preserve the authenticated user/profile scope together with the selected entity and app scope. A known object ID and membership in a different entity must not bypass those checks. Revocation must remove entity access immediately.

Membership administration remains subject to the existing owner and permission checks. Administrator/member labels do not imply a shared ledger. Plans, goals and scenarios retain their existing scope; no new sharing capability is introduced by this decision.

The current spending summary totals recorded debits across the ledger. The interface calls it Recorded Spending; the legacy API field name monthlySpend remains for compatibility. Calendar-month reporting, full currency qualification, balance reconciliation, provider/credential qualification and financial recovery remain release acceptance work. The bounded exact-arithmetic fix covers persisted two-decimal summary totals and budget thresholds, not every financial calculation.

Classification: COMPLETE for the selected profile-private policy and its bounded implementation/tests; VERIFY for the full route matrix and product release. Existing shared-entity planning proposals must be reviewed against this boundary before implementation or marketing.

Budget-risk accounting uses each budget's stored inclusive start/end instants and transactionDate. Recorded Spending remains all-time. Invalid dates reject budget calculation; automatic renewal and calendar-month reporting are separate acceptance work.

Operator decision: separate totals by currency for the first release; no currency conversion. Do not combine balances, spending or valuations across currencies, label another currency as USD, or imply an exchange-rate-adjusted net worth. Transactions derive denomination from their scoped account. Budgets and inventory values need explicit denomination before participating in a currency total. Operator decision: backfill existing budget and inventory amounts as USD. New records default to USD for compatibility and expose an explicit currency field. No conversion is performed.

## Local ledger and import behavior

Each transaction write and its balance effects commit together. Credit and debit specify direction and amounts are nonnegative. Cash-flow forecasts are estimates grouped by the currency of the active funding or recurring account within the plan workspace. Unresolved inputs are excluded and counted. The current implementation supports two decimal places.

CSV import accepts a reviewed batch of 1–500 rows for one active account and its currency. An identical ordered batch replay skips rows still present with their import identifiers. Users should review overlapping files separately. The demo feed only supports preview. Bank synchronization remains unqualified for release pending provider and operational evidence.

## 2026-12-12 FinCommander banking pause

COMPLETE locally for [sandbox hardening](../audits/evidence/2026-12-12-fincommander-bank-hardening/README.md). Banking defaults off. The sandbox path encrypts credentials, verifies signed callbacks and reconciles imported history against provider snapshots. Six local browser tests passed with banking off.

VERIFY with Plaid Sandbox before any live rollout. Provider approval, consent, callback delivery, recovery and operational checks remain open. Live banking is excluded from this release.
