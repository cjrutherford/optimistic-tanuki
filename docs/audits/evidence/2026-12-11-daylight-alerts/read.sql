BEGIN READ ONLY;
SET LOCAL statement_timeout='8s';
SELECT 'alert-total',kind,count(*),count(*) FILTER(WHERE "notifiedAt" IS NOT NULL),count(*) FILTER(WHERE "resolvedAt" IS NULL) FROM daylight_alerts GROUP BY kind;
SELECT 'alert-day',substring("notifiedAt",1,10),kind,count(*) FROM daylight_alerts WHERE "notifiedAt" >= '2026-12-04' GROUP BY 2,3 ORDER BY 2 DESC,3;
SELECT 'recent-alert',kind,"localitySlug",key,"firstSeenAt","notifiedAt","resolvedAt",left(detail,350) FROM daylight_alerts WHERE "notifiedAt" >= '2026-12-09' ORDER BY "notifiedAt" DESC LIMIT 18;
SELECT 'run-status',substring("startedAt",1,10),status,count(*) FROM pipeline_runs WHERE "startedAt">='2026-12-04' GROUP BY 2,3 ORDER BY 2 DESC,3;
SELECT 'failure',"currentStage",left(error,350),count(*),max("startedAt") FROM pipeline_runs WHERE status='failed' AND "startedAt">='2026-12-09' GROUP BY 2,3 ORDER BY count(*) DESC LIMIT 16;
ROLLBACK;
