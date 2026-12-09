import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProjectAccountDeletionFence1796783119913
  implements MigrationInterface
{
  name = 'ProjectAccountDeletionFence1796783119913';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "account_deletion_write_fence" ("key" character varying(64) NOT NULL, "kind" character varying(24) NOT NULL, "operationId" uuid NOT NULL, "installedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_60a9ab88c38291fb14c1a8a44ad" PRIMARY KEY ("key"))`
    );
    await queryRunner.query(
      "CREATE OR REPLACE FUNCTION ot_account_deletion_write_fence_guard() RETURNS trigger LANGUAGE plpgsql AS $ot$\nDECLARE side jsonb; raw_value text; op text; locked text[] := ARRAY[]::text[]; fenced_ops text[] := ARRAY[]::text[]; k text;\nBEGIN\n  IF TG_OP <> 'INSERT' THEN locked := locked || ot_collect_deletion_fence_keys(to_jsonb(OLD), TG_ARGV); END IF;\n  IF TG_OP <> 'DELETE' THEN locked := locked || ot_collect_deletion_fence_keys(to_jsonb(NEW), TG_ARGV); END IF;\n  SELECT array_agg(DISTINCT x ORDER BY x) INTO locked FROM unnest(locked) x;\n  FOREACH k IN ARRAY COALESCE(locked, ARRAY[]::text[]) LOOP PERFORM pg_advisory_xact_lock(hashtextextended(k, 0)); END LOOP;\n  op := current_setting('ot.deletion_operation', true);\n  FOREACH k IN ARRAY COALESCE(locked, ARRAY[]::text[]) LOOP\n    SELECT \"operationId\"::text INTO raw_value FROM account_deletion_write_fence WHERE \"key\" = k;\n    IF FOUND THEN fenced_ops := array_append(fenced_ops, raw_value); END IF;\n  END LOOP;\n  -- Trusted owner adapters enforce precise ownership and counterpart field policy.\n  IF cardinality(fenced_ops) > 0 AND (op IS NULL OR NOT (op = ANY(fenced_ops))) THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ACCOUNT_DELETION_FENCED'; END IF;\n  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF; RETURN NEW;\nEND $ot$;\nCREATE OR REPLACE FUNCTION ot_collect_deletion_fence_keys(side jsonb, args text[]) RETURNS text[] LANGUAGE plpgsql AS $ot$\nDECLARE i integer := 0; col text; identity_kind text; mode text; v jsonb; s text; item jsonb; result text[] := ARRAY[]::text[]; k text;\nBEGIN\n  WHILE i < COALESCE(array_length(args, 1), 0) LOOP col := args[i]; identity_kind := args[i+1]; mode := args[i+2]; v := side -> col;\n    IF v IS NOT NULL AND v <> 'null'::jsonb THEN\n      IF mode = 'json' AND jsonb_typeof(v) = 'array' THEN FOR item IN SELECT value FROM jsonb_array_elements(v) LOOP k := ot_deletion_fence_key(item #>> '{}', identity_kind); IF k IS NOT NULL THEN result := array_append(result, k); END IF; END LOOP;\n      ELSIF mode = 'csv' AND jsonb_typeof(v) = 'string' THEN s := v #>> '{}'; FOREACH col IN ARRAY string_to_array(s, ',') LOOP k := ot_deletion_fence_key(col, identity_kind); IF k IS NOT NULL THEN result := array_append(result, k); END IF; END LOOP;\n      ELSE k := ot_deletion_fence_key(v #>> '{}', identity_kind); IF k IS NOT NULL THEN result := array_append(result, k); END IF; END IF;\n    END IF; i := i + 3; END LOOP; RETURN result;\nEND $ot$;\nCREATE OR REPLACE FUNCTION ot_deletion_fence_key(raw_id text, identity_kind text) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $ot$\nDECLARE canon text; BEGIN\n  IF identity_kind IN ('account','profile') THEN IF raw_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' OR lower(raw_id) = '00000000-0000-0000-0000-000000000000' THEN RETURN NULL; END IF; canon := lower(raw_id);\n  ELSIF identity_kind = 'legacy-profile' THEN IF length(raw_id) NOT BETWEEN 1 AND 512 OR raw_id ~ '^[[:space:]]|[[:space:]]$' THEN RETURN NULL; END IF; canon := CASE WHEN raw_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN lower(raw_id) ELSE raw_id END; ELSE RETURN NULL; END IF;\n  RETURN encode(sha256(convert_to('ot-account-deletion-v1:' || identity_kind || ':' || canon, 'UTF8')), 'hex');\nEND $ot$;"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_project\" BEFORE INSERT OR UPDATE OR DELETE ON \"project\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('owner', 'profile', 'scalar', 'owner', 'account', 'scalar', 'createdBy', 'profile', 'scalar', 'createdBy', 'account', 'scalar', 'updatedBy', 'profile', 'scalar', 'updatedBy', 'account', 'scalar', 'deletedBy', 'profile', 'scalar', 'deletedBy', 'account', 'scalar', 'members', 'profile', 'json', 'members', 'account', 'json');"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_task\" BEFORE INSERT OR UPDATE OR DELETE ON \"task\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('assignee', 'profile', 'scalar', 'assignee', 'account', 'scalar', 'createdBy', 'profile', 'scalar', 'createdBy', 'account', 'scalar', 'updatedBy', 'profile', 'scalar', 'updatedBy', 'account', 'scalar', 'deletedBy', 'profile', 'scalar', 'deletedBy', 'account', 'scalar');"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_risk\" BEFORE INSERT OR UPDATE OR DELETE ON \"risk\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('riskOwner', 'profile', 'scalar', 'riskOwner', 'account', 'scalar', 'createdBy', 'profile', 'scalar', 'createdBy', 'account', 'scalar', 'updatedBy', 'profile', 'scalar', 'updatedBy', 'account', 'scalar', 'deletedBy', 'profile', 'scalar', 'deletedBy', 'account', 'scalar');"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_change\" BEFORE INSERT OR UPDATE OR DELETE ON \"change\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('requestor', 'profile', 'scalar', 'requestor', 'account', 'scalar', 'approver', 'profile', 'scalar', 'approver', 'account', 'scalar', 'createdBy', 'profile', 'scalar', 'createdBy', 'account', 'scalar', 'updatedBy', 'profile', 'scalar', 'updatedBy', 'account', 'scalar');"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_project_journal\" BEFORE INSERT OR UPDATE OR DELETE ON \"project_journal\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('profileId', 'profile', 'scalar', 'profileId', 'account', 'scalar', 'updatedBy', 'profile', 'scalar', 'updatedBy', 'account', 'scalar', 'deletedBy', 'profile', 'scalar', 'deletedBy', 'account', 'scalar');"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_task_note\" BEFORE INSERT OR UPDATE OR DELETE ON \"task_note\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('profileId', 'profile', 'scalar', 'profileId', 'account', 'scalar', 'updatedBy', 'profile', 'scalar', 'updatedBy', 'account', 'scalar', 'deletedBy', 'profile', 'scalar', 'deletedBy', 'account', 'scalar');"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_task_time_entry\" BEFORE INSERT OR UPDATE OR DELETE ON \"task_time_entry\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('createdBy', 'profile', 'scalar', 'createdBy', 'account', 'scalar', 'updatedBy', 'profile', 'scalar', 'updatedBy', 'account', 'scalar', 'deletedBy', 'profile', 'scalar', 'deletedBy', 'account', 'scalar');"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_task_tag\" BEFORE INSERT OR UPDATE OR DELETE ON \"task_tag\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('createdBy', 'profile', 'scalar', 'createdBy', 'account', 'scalar', 'updatedBy', 'profile', 'scalar', 'updatedBy', 'account', 'scalar', 'deletedBy', 'profile', 'scalar', 'deletedBy', 'account', 'scalar');"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_task_reminder\" BEFORE INSERT OR UPDATE OR DELETE ON \"task_reminder\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('requestingUserId', 'profile', 'scalar', 'requestingUserId', 'account', 'scalar', 'userId', 'profile', 'scalar', 'userId', 'account', 'scalar');"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_project_invite\" BEFORE INSERT OR UPDATE OR DELETE ON \"project_invite\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('invitedBy', 'profile', 'scalar', 'invitedBy', 'account', 'scalar', 'claimedBy', 'profile', 'scalar', 'claimedBy', 'account', 'scalar');"
    );
    await queryRunner.query(
      "CREATE TRIGGER \"ot_deletion_write_fence_ai_change\" BEFORE INSERT OR UPDATE OR DELETE ON \"ai_change\" FOR EACH ROW EXECUTE FUNCTION ot_account_deletion_write_fence_guard('proposedBy', 'profile', 'scalar', 'proposedBy', 'account', 'scalar', 'reviewedBy', 'profile', 'scalar', 'reviewedBy', 'account', 'scalar');"
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_ai_change" ON "ai_change";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_project_invite" ON "project_invite";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_task_reminder" ON "task_reminder";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_task_tag" ON "task_tag";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_task_time_entry" ON "task_time_entry";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_task_note" ON "task_note";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_project_journal" ON "project_journal";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_change" ON "change";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_risk" ON "risk";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_task" ON "task";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_deletion_write_fence_project" ON "project";'
    );
    await queryRunner.query(
      'DROP FUNCTION IF EXISTS ot_deletion_fence_key(text, text);'
    );
    await queryRunner.query(
      'DROP FUNCTION IF EXISTS ot_collect_deletion_fence_keys(jsonb, text[]);'
    );
    await queryRunner.query(
      'DROP FUNCTION IF EXISTS ot_account_deletion_write_fence_guard();'
    );
    await queryRunner.query(`DROP TABLE "account_deletion_write_fence"`);
  }
}
