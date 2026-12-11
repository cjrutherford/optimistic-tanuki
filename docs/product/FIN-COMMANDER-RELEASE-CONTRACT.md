# FinCommander first-release data boundary

Operator decision: 2026-12-11 — keep ledgers profile-private inside entities.

Entity membership grants access to the entity and its membership metadata. It does not grant access to another profile's ledger records. Account, transaction, budget, recurring-item and inventory operations must preserve the authenticated user/profile scope together with the selected entity and app scope. A known object ID and membership in a different entity must not bypass those checks. Revocation must remove entity access immediately.

Membership administration remains subject to the existing owner and permission checks. Administrator/member labels do not imply a shared ledger. Plans, goals and scenarios retain their existing scope; no new sharing capability is introduced by this decision.

The current spending summary totals recorded debits across the ledger. The interface calls it Recorded Spending; the legacy API field name monthlySpend remains for compatibility. Calendar-month reporting, currency-separated totals, balance reconciliation, provider/credential qualification and financial recovery remain release acceptance work. The bounded exact-arithmetic fix covers persisted two-decimal summary totals and budget thresholds, not every financial calculation.

Classification: COMPLETE for the selected profile-private policy and its bounded implementation/tests; VERIFY for the full route matrix and product release. Existing shared-entity planning proposals must be reviewed against this boundary before implementation or marketing.
