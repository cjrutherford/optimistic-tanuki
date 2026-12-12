BEGIN READ ONLY;
SET LOCAL statement_timeout='8s';
SELECT 'errors-by-host',substring("requestUrl" from '^https?://([^/]+)'),"errorKind",status,count(*) FROM fetch_attempts WHERE "attemptedAt">='2026-12-04' AND outcome='failed' GROUP BY 2,3,4 ORDER BY count(*) DESC LIMIT 12;
SELECT 'run-causes',"localitySlug",CASE WHEN error ILIKE '%all enabled sources failed%' THEN 'all sources failed' WHEN error ILIKE '%claim-grounding/%' THEN substring(error from 'claim-grounding/([a-z-]+)') WHEN error ILIKE '%truncated-ellipsis%' THEN 'truncated model prose' ELSE left(error,70) END,count(*) FROM pipeline_runs WHERE status='failed' AND "startedAt">='2026-12-04' GROUP BY 2,3 ORDER BY count(*) DESC LIMIT 12;
SELECT 'corolla-source',"sourceKey",coverage,name FROM sources WHERE "ownerSlug"='corolla-nc' AND kind='news';
SELECT 'digest-count',count(*) FROM daylight_alerts WHERE kind='digest' AND "firstSeenAt">='2026-12-04';
ROLLBACK;
