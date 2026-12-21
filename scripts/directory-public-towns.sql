-- Run with psql -X -qAt -v ON_ERROR_STOP=1 against the authoritative Social DB.
-- Capture the single output line in a private file. Never install a partial list.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
DO $$
DECLARE
  towns text;
BEGIN
  SELECT string_agg(slug || '=' || id::text, ',' ORDER BY slug)
    INTO towns
    FROM community
    WHERE "appScope" = 'local-hub' AND "isPrivate" IS FALSE
      AND "localityType" IN ('city', 'town')
      AND "mergedIntoId" IS NULL
      AND "adminArea" IS DISTINCT FROM 'Development fixture'
    HAVING count(*) > 0 AND count(*) = count(DISTINCT slug)
      AND bool_and(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
  IF towns IS NULL THEN
    RAISE EXCEPTION 'Directory census is empty or contains invalid or duplicate town routes';
  END IF;
  PERFORM set_config('directory.public_towns', towns, true);
END $$;
SELECT 'DIRECTORY_CANARY_TOWNS=' || current_setting('directory.public_towns');
COMMIT;
