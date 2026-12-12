BEGIN;
SET LOCAL statement_timeout='8s';
SELECT pg_advisory_xact_lock(hashtext('nashville-pilot-source-repair-2026-12-11'));
DO $$ BEGIN
 IF (SELECT count(*) FROM localities WHERE slug='nashville-ga' AND state='GA' AND active=true) <> 1 THEN RAISE EXCEPTION 'Nashville GA locality precondition failed'; END IF;
 IF EXISTS(SELECT 1 FROM sources WHERE "sourceKey"='nashville-documents' OR lower(url)=lower('https://www.nashvillega.com/agendacenter')) THEN RAISE EXCEPTION 'Source already exists; review instead of overwriting'; END IF;
 IF EXISTS(SELECT 1 FROM source_overrides WHERE "sourceKey"='nashville-documents' AND kind='block' AND "clearedAt" IS NULL) THEN RAISE EXCEPTION 'Operator block exists'; END IF;
END $$;
INSERT INTO sources (id,"sourceKey","ownerSlug",coverage,adapter,name,url,kind,config,enabled,desk,"accessMode","aggregateDiscovery",origin)
VALUES ('nashville-documents','nashville-documents','nashville-ga','all','document','City of Nashville GA agenda and minutes documents','https://www.nashvillega.com/agendacenter','meeting','{"indexUrl":"https://www.nashvillega.com/agendacenter","linkPattern":"ViewFile/(Agenda|Minutes|Packet)/"}',true,'government','full',false,'override');
INSERT INTO sourcing_decisions (slug,"ownerSlug","sourceKey",adapter,url,decision,via,reason,evidence,"decidedAt")
VALUES ('nashville-ga','nashville-ga','nashville-documents','document','https://www.nashvillega.com/agendacenter','adopted','operator-authorized production data repair by chris','Restore curated pilot municipal source omitted during database-registry transition; official Georgia identity, allowed agenda paths, live document links and valid PDF checked 2026-12-11. Repair nashville-pilot-source-2026-12-11.','["https://www.nashvillega.com/agendacenter","https://www.nashvillega.com/AgendaCenter/ViewFile/Agenda/_11232026-46","libs/civic/core/test/fixtures/localities/ga/nashville-ga.yaml"]',CURRENT_TIMESTAMP);
SELECT 'restored',"sourceKey","ownerSlug",enabled,origin FROM sources WHERE "sourceKey"='nashville-documents';
COMMIT;
