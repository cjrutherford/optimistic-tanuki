BEGIN READ ONLY;
SET LOCAL statement_timeout='8s';
SELECT row_to_json(l) FROM localities l WHERE slug IN ('nashville-ga','berrien-county-ga');
SELECT row_to_json(s) FROM sources s WHERE "ownerSlug" IN ('nashville-ga','berrien-county-ga') OR "sourceKey" IN ('nashville-documents','berrien-documents','berrien-schools-board');
SELECT 'override',"sourceKey",kind,"clearedAt" FROM source_overrides WHERE slug IN ('nashville-ga','berrien-county-ga');
ROLLBACK;
