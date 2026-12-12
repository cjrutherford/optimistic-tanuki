BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
SELECT 'locality', slug, name, active, edition FROM localities WHERE slug IN ('adel-ga','nashville-ga','tifton-ga') ORDER BY slug;
SELECT 'sources', "ownerSlug", enabled, count(*) FROM sources WHERE "ownerSlug" IN ('adel-ga','nashville-ga','tifton-ga') GROUP BY 2,3 ORDER BY 2,3;
SELECT 'briefings', "localitySlug", count(*), max("periodEnd") FROM briefings WHERE "localitySlug" IN ('adel-ga','nashville-ga','tifton-ga') GROUP BY 2 ORDER BY 2;
SELECT 'decisions', slug, decision, count(*), max("decidedAt") FROM sourcing_decisions WHERE slug IN ('adel-ga','nashville-ga','tifton-ga') GROUP BY 2,3 ORDER BY 2,3;
SELECT 'latest-search', slug, "localDate", detail::jsonb->>'pagesRead', detail::jsonb->>'adopted', detail::jsonb->>'refused' FROM (SELECT DISTINCT ON (slug) slug, "localDate", detail FROM sourcing_decisions WHERE decision = 'searched' AND slug IN ('adel-ga','nashville-ga','tifton-ga') ORDER BY slug, "decidedAt" DESC) latest;
SELECT 'last-runs', "localitySlug", status, "currentStage", "startedAt", "completedAt" FROM (SELECT *, row_number() OVER (PARTITION BY "localitySlug" ORDER BY id DESC) rn FROM pipeline_runs WHERE "localitySlug" IN ('adel-ga','nashville-ga','tifton-ga')) runs WHERE rn <= 2 ORDER BY "localitySlug", "startedAt" DESC;
ROLLBACK;
