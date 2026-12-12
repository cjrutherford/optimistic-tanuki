-- Execute only if reverting this specific repair is required. Keep the adoption audit history.
BEGIN;
SET LOCAL statement_timeout='8s';
UPDATE sources SET enabled=false WHERE "sourceKey"='nashville-documents' AND origin='override' AND "ownerSlug"='nashville-ga' AND url='https://www.nashvillega.com/agendacenter';
INSERT INTO sourcing_decisions (slug,"ownerSlug","sourceKey",adapter,url,decision,via,reason,"decidedAt") VALUES ('nashville-ga','nashville-ga','nashville-documents','document','https://www.nashvillega.com/agendacenter','blocked','operator maintenance','Disabled nashville-pilot-source-2026-12-11; retain source, parsed-data lineage and adoption history.',CURRENT_TIMESTAMP);
COMMIT;
