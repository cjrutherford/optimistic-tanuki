BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
SELECT 'tifton-sources', "sourceKey", "ownerSlug", coverage, kind, name FROM sources WHERE "ownerSlug" = 'tifton-ga' ORDER BY "sourceKey";
SELECT 'albany-item', c.id, left(c.title,160), c."sourceId", s."ownerSlug", s.coverage, c."jurisdictionSlug", c."scopeSlug", c."geographyDecision", e.decision, e.reason, position('tifton' IN lower(c.body)) > 0 AS body_mentions_tifton FROM civic_items c LEFT JOIN sources s ON s."sourceKey"=c."sourceId" LEFT JOIN edition_items e ON e."civicItemId"=c.id AND e."localitySlug"='tifton-ga' WHERE c.title ILIKE '%CBS44%Holiday%' OR c.title ILIKE '%Movie Night in Albany%' ORDER BY c.id DESC LIMIT 8;
SELECT 'nashville-refusal', left(reason,180), count(*) FROM sourcing_decisions WHERE slug='nashville-ga' AND decision='refused' GROUP BY reason ORDER BY count(*) DESC LIMIT 8;
ROLLBACK;
