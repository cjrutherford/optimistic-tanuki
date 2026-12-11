BEGIN READ ONLY;
SET LOCAL statement_timeout='8s';
SELECT 'fetch-outcome',outcome,status,"errorKind",count(*) FROM fetch_attempts WHERE "attemptedAt">='2026-12-04' GROUP BY 2,3,4 ORDER BY count(*) DESC LIMIT 14;
SELECT 'fetch-error',status,"errorKind",left(error,180),count(*) FROM fetch_attempts WHERE "attemptedAt">='2026-12-09' AND outcome!='ok' AND error IS NOT NULL GROUP BY 2,3,4 ORDER BY count(*) DESC LIMIT 15;
SELECT 'active-alert',a.kind,a."localitySlug",s.name,a.key,left(a.detail,250) FROM daylight_alerts a LEFT JOIN sources s ON s."sourceKey"=split_part(a.key,':',2) WHERE a."resolvedAt" IS NULL AND a.kind IN ('run-failed','source-failing') ORDER BY a.kind,a."localitySlug" LIMIT 24;
SELECT 'corolla-timeline',key,"firstSeenAt","resolvedAt" FROM daylight_alerts WHERE key LIKE 'run:corolla-nc:%' AND "firstSeenAt">='2026-12-09' ORDER BY "firstSeenAt";
ROLLBACK;
