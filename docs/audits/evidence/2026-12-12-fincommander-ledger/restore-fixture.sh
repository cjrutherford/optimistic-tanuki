#!/usr/bin/env bash
# Run only against this disposable PostgreSQL 17 container after finance migrations.
set -euo pipefail
container=ot-fin-ledger-check
db() { docker exec -i "$container" psql -XqAt -U postgres -v ON_ERROR_STOP=1 -d "$1"; }
test "$(db ot_finance <<< 'SELECT count(*) FROM finance_tenant')" = 0
docker exec "$container" createdb -U postgres restored_ledger
db ot_finance <<'SQL'
BEGIN;
INSERT INTO finance_tenant(name,"profileId") VALUES ('Restore fixture','owner') RETURNING id AS tenant \gset
INSERT INTO account(name,type,currency,balance,"userId","profileId","tenantId")
VALUES ('Checking','bank','EUR',91.75,'owner','owner',:'tenant') RETURNING id AS account \gset
INSERT INTO "transaction"(amount,type,"userId","profileId","tenantId","accountId")
VALUES (8.25,'debit','owner','owner',:'tenant',:'account');
INSERT INTO budget(name,category,"limit",period,"startDate","endDate","userId","profileId","tenantId")
VALUES ('Food','Food',120,'monthly','2026-12-01','2026-12-31','owner','owner',:'tenant');
INSERT INTO inventory_item(name,category,currency,"totalValue","userId","profileId","tenantId")
VALUES ('Desk','Office','EUR',242.25,'owner','owner',:'tenant');
COMMIT;
SQL
docker exec "$container" pg_dump -U postgres -Fc ot_finance |
  docker exec -i "$container" pg_restore --exit-on-error -U postgres -d restored_ledger
readback() {
  db "$1" <<'SQL'
SELECT a.currency,a.balance,t.amount,t.type,b.currency,b."limit",i.currency,i."totalValue",
       a.balance+t.amount,(SELECT count(*) FROM migrations)
FROM finance_tenant f JOIN account a ON a."tenantId"=f.id
JOIN "transaction" t ON t."accountId"=a.id AND t."tenantId"=f.id AND t."profileId"=a."profileId"
JOIN budget b ON b."tenantId"=f.id JOIN inventory_item i ON i."tenantId"=f.id;
SQL
}
before=$(readback ot_finance)
after=$(readback restored_ledger)
test "$before" = "$after"
test "$after" = 'EUR|91.75|8.25|debit|USD|120.00|EUR|242.25|100.00|12'
printf 'Matching source and restore readback: %s\n' "$after"
