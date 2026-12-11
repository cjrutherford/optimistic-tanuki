BEGIN READ ONLY;
SET LOCAL statement_timeout='8s';
SELECT 'mail-batches',substring("notifiedAt",1,10),count(DISTINCT "notifiedAt"),count(*),count(DISTINCT key) FROM daylight_alerts WHERE "notifiedAt">='2026-12-04' AND kind!='digest' GROUP BY 2 ORDER BY 2;
SELECT 'repeated-key',key,count(*),count(DISTINCT "firstSeenAt"),count(*) FILTER(WHERE "notifiedAt">='2026-12-04') FROM daylight_alerts WHERE kind!='digest' GROUP BY key HAVING count(*)>1 ORDER BY count(*) DESC LIMIT 14;
SELECT 'same-batch-duplicate',key,"firstSeenAt",count(*) FROM daylight_alerts WHERE "firstSeenAt">='2026-12-04' GROUP BY 1,2,3 HAVING count(*)>1 ORDER BY count(*) DESC LIMIT 8;
SELECT 'today-run',"localitySlug",status,"startedAt","completedAt",left(error,220) FROM pipeline_runs WHERE "localitySlug" IN ('corolla-nc','bridgeport-ct') AND "startedAt">='2026-12-11' ORDER BY "startedAt";
SELECT 'failure-bucket',CASE WHEN error ILIKE '%all enabled sources failed%' THEN 'all sources failed' WHEN error ILIKE '%claim-grounding/%' THEN 'grounding rejection' WHEN error ILIKE '%truncated-ellipsis%' THEN 'truncated model prose' WHEN error ILIKE '%lease expired%' THEN 'lease expired' WHEN error ILIKE '%timeout%' THEN 'timeout' ELSE left(error,90) END,count(*) FROM pipeline_runs WHERE status='failed' AND "startedAt">='2026-12-04' GROUP BY 2 ORDER BY count(*) DESC;
ROLLBACK;
