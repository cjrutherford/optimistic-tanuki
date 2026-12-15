# D6 journal ownership and sharing

December 12, 2026 · R10A–B local evidence and partial R10C–D · Hold public launch

## Results

The [browser check](../../../../tools/d6/verify-journals.cjs) used system Chrome at 390 × 844, a production D6 browser build, the Nest gateway wellness controller with its real AuthGuard, loopback TCP to the wellness controller, TypeORM and disposable PostgreSQL 16. Two synthetic accounts had distinct signed cookies and profiles. The fixture supplied session issuance, introspection, profile responses and app registration. It did not start the full platform, contact an AI provider or use real journal data.

| Check             | Observation                                                                                                                                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Private lifecycle | Daily Four retained four answers and Daily Six retained six. Both reloaded after navigation, accepted an edit and stayed out of the anonymous feed before sharing.                                                                                                        |
| Ownership         | Anonymous journal reads and creates returned 401. A second profile had empty history, and its update and delete attempts returned 404. Switching cookies and reloading cleared the prior selection. Viewing the other author's post preserved the viewer's own selection. |
| Public lifecycle  | The owner explicitly published each entry. The anonymous API and second account's feed showed the shared entry. Making it private removed it from the next anonymous read. Journal reads returned no-store.                                                               |
| Deletion          | The owner deleted both entries. Chrome showed empty history. Both tables had zero rows after the run. A first run caught a successful delete with an empty TCP response that the gateway reported as 500. The service now acknowledges deletion.                          |
| Optional AI       | Neither journal lifecycle issued any AI requests. A separate explicit judgment request contained only the current synthetic answer. A simulated HTTP 503 displayed fallback guidance and allowed Next.                                                                    |

Focused Nx tests passed for gateway wellness handlers (38), wellness (40) and D6 session state (20). D6 production and wellness builds passed. The frontend build retained Sass deprecation, unused import, style budget and CommonJS warnings. No whole-gateway build or full platform regression result is claimed.

## Database and reproduction

The [generated migration](../../../../apps/wellness/migrations/1797123636835-AddDailySixPlan.ts) adds one nullable text column. The entities now reference the existing snake_case columns explicitly. The owning Nx migration target applied both migrations on an empty database and upgraded the original schema with a synthetic older entry. Its original affirmation remained intact and the missing plan stayed null. No answer was inferred. Repository migration validation passed.

Apply the migration before updating wellness, then update the gateway and D6 together. Preserve the added column on application rollback. Running the down migration would remove newly recorded answers.

Use a disposable local PostgreSQL instance with an empty database named `d6_fresh`, local test user `postgres` and a dedicated port. The browser fixture uses loopback ports 39381 and 39382. Run from the repository root with the database port in `D6_TEST_DB_PORT`. The fixture expects local test authentication and refuses nonempty journal tables.

```sh
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
POSTGRES_USER=postgres POSTGRES_PORT="${D6_TEST_DB_PORT:?}" POSTGRES_DB=d6_fresh pnpm nx run wellness:typeorm:migration:run
pnpm run validate:typeorm-migrations
pnpm nx run gateway:test --testFile=wellness --runInBand
pnpm nx run wellness:test --runInBand
pnpm nx run d6:test --testFile=auth-state.service.spec.ts --runInBand
pnpm nx run wellness:build
pnpm nx run d6:build:production
TS_NODE_PROJECT=apps/wellness/tsconfig.app.json node -r ts-node/register/transpile-only -r tsconfig-paths/register tools/d6/verify-journals.cjs
```

## Open checks

- Repeat with real registration, profile selection, logout, revocation, multiple profiles on the same account and a returning session. Verify deployed proxy caches and any notification or linked views after withdrawal.
- Prove account export, deletion, retention and backup restoration with journal records. Review AI provider access, logs, retention and timeouts before using real answers.
- Exercise keyboard and assistive technology, moderation and reporting. Assign support and incident owners. Run load and rollback checks on the intended host. No public release or production migration has taken place.
