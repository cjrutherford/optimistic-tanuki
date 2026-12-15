# FinCommander currency accounting

Operator chose separate currency totals with no conversion. This extends R04/F2; production acceptance remains conditional.

## Current evidence

Account.currency is persisted. Transaction.accountId identifies denomination, but transaction currency is not stored independently. Budgets and inventory valuations have no currency. The workspace summary adds all balances/debits/assets, and dashboard formatCurrency hardcodes USD. Exact-money aggregation supports persisted two-decimal amounts; this does not prove arbitrary currency minor-unit support.

## Legacy-data decision

The operator explicitly chose USD for existing budget and inventory values. A generated migration adds non-null three-character currency columns with USD defaults, backfilling existing rows. No amount conversion occurs.

## Bounded implementation sequence

1. Add budget/inventory denomination metadata through owning finance entities and generated TypeORM migration. Review defaults/backfill against the operator decision, verify fresh/upgrade database behavior, and run migration governance validation. Record legacy treatment visibly.
2. Group workspace summary monetary values by currency using exact amounts. Derive transaction denomination only through the caller-scoped account map. Keep missing/orphan denomination separate and visible. No mixed-currency aggregate or conversion. Keep Recorded Spending all-time; budget-period filtering is separate and already locally tested.
3. Apply the same denomination boundary to budget-risk and coach comparisons. Never compare unknown-currency limits with a sum of unrelated currencies. Preserve profile/entity/app/workspace scope.
4. Update shared contracts and hand-written data-access models, export OpenAPI, regenerate clients, check generation repeatability, and update all affected consumers. Avoid keeping a misleading numeric mixed-currency compatibility total; document nullable/deprecated fields if needed.
5. Compose the shared finance UI using common-ui/form-ui controls after inspecting those libraries. Display explicit currency codes and separate totals, provide owner denomination selection, and leave unconfirmed amounts visibly unresolved. Audit existing account/transaction/budget/inventory formatters for hardcoded USD.
6. Prove mixed USD/EUR totals, denomination changes, missing/orphan account references, private-entity scope, exact-cent arithmetic, legacy-row behavior, no cross-currency budget alerts, and fresh-session browser readback. Run affected production builds and the required development-stack build before delivery. Record limitations for currencies needing non-two-decimal amounts rather than claiming universal support.

The local implementation includes denomination fields/defaults, generated migration, grouped summaries, currency-scoped budget risk, API regeneration and shared/host displays. Validation is recorded in the linked currency evidence. No deployment occurred. The budget-period repair remains on the same local branch. Remaining readiness work after this slice includes reconciliation, duplicate/import retries, wider privacy checks, recovery and Video/Open for Business qualification.
