import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProjectStorageDeletionLedger1796783389271
  implements MigrationInterface
{
  name = 'ProjectStorageDeletionLedger1796783389271';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "project_storage_fence" ("projectId" uuid NOT NULL, "operationId" uuid NOT NULL, CONSTRAINT "PK_04f9cff8c4cceab7fba46982ff3" PRIMARY KEY ("projectId"))`
    );
    await queryRunner.query(
      `CREATE TABLE "project_storage_write" ("storageKey" character varying(512) NOT NULL, "tenantId" character varying(128) NOT NULL, "projectId" uuid NOT NULL, CONSTRAINT "PK_58f7ae39a7bd67233660e9bc58c" PRIMARY KEY ("storageKey"))`
    );
    await queryRunner.query(
      "CREATE OR REPLACE FUNCTION ot_project_storage_fence_guard() RETURNS trigger LANGUAGE plpgsql AS $guard$\nDECLARE old_project text; new_project text; p text; owner uuid; op text;\nBEGIN\n  IF TG_OP <> 'INSERT' THEN\n    IF TG_ARGV[0] = 'task' THEN SELECT \"projectId\"::text INTO old_project FROM task WHERE id::text = to_jsonb(OLD)->>TG_ARGV[1];\n    ELSE old_project := to_jsonb(OLD)->>TG_ARGV[1]; END IF;\n  END IF;\n  IF TG_OP <> 'DELETE' THEN\n    IF TG_ARGV[0] = 'task' THEN SELECT \"projectId\"::text INTO new_project FROM task WHERE id::text = to_jsonb(NEW)->>TG_ARGV[1];\n    ELSE new_project := to_jsonb(NEW)->>TG_ARGV[1]; END IF;\n  END IF;\n  FOR p IN SELECT DISTINCT x FROM unnest(ARRAY[old_project,new_project]) x WHERE x IS NOT NULL ORDER BY x LOOP\n    PERFORM pg_advisory_xact_lock(hashtextextended('ot-project-storage:' || lower(p), 0));\n    SELECT \"operationId\" INTO owner FROM project_storage_fence WHERE \"projectId\"::text = lower(p);\n    op := current_setting('ot.deletion_operation', true);\n    IF owner IS NOT NULL AND (op IS NULL OR owner::text <> op) THEN\n      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROJECT_STORAGE_FENCED';\n    END IF;\n  END LOOP;\n  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;\n  RETURN NEW;\nEND $guard$;\n"
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_project" BEFORE INSERT OR UPDATE OR DELETE ON "project" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'id\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_task" BEFORE INSERT OR UPDATE OR DELETE ON "task" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_risk" BEFORE INSERT OR UPDATE OR DELETE ON "risk" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_change" BEFORE INSERT OR UPDATE OR DELETE ON "change" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_project_journal" BEFORE INSERT OR UPDATE OR DELETE ON "project_journal" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_project_invite" BEFORE INSERT OR UPDATE OR DELETE ON "project_invite" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_ai_change" BEFORE INSERT OR UPDATE OR DELETE ON "ai_change" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_task_reminder" BEFORE INSERT OR UPDATE OR DELETE ON "task_reminder" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_task_note" BEFORE INSERT OR UPDATE OR DELETE ON "task_note" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'task\', \'taskId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_task_time_entry" BEFORE INSERT OR UPDATE OR DELETE ON "task_time_entry" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'task\', \'taskId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_task_tags" BEFORE INSERT OR UPDATE OR DELETE ON "task_tags" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'task\', \'task_id\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_nexus_drawings" BEFORE INSERT OR UPDATE OR DELETE ON "nexus_drawings" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_nexus_inspection_photos" BEFORE INSERT OR UPDATE OR DELETE ON "nexus_inspection_photos" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_nexus_change_orders" BEFORE INSERT OR UPDATE OR DELETE ON "nexus_change_orders" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
    await queryRunner.query(
      'CREATE TRIGGER "ot_project_storage_fence_nexus_milestones" BEFORE INSERT OR UPDATE OR DELETE ON "nexus_milestones" FOR EACH ROW EXECUTE FUNCTION ot_project_storage_fence_guard(\'project\', \'projectId\');'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_project" ON "project";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_task" ON "task";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_risk" ON "risk";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_change" ON "change";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_project_journal" ON "project_journal";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_project_invite" ON "project_invite";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_ai_change" ON "ai_change";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_task_reminder" ON "task_reminder";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_task_note" ON "task_note";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_task_time_entry" ON "task_time_entry";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_task_tags" ON "task_tags";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_nexus_drawings" ON "nexus_drawings";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_nexus_inspection_photos" ON "nexus_inspection_photos";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_nexus_change_orders" ON "nexus_change_orders";'
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS "ot_project_storage_fence_nexus_milestones" ON "nexus_milestones";'
    );
    await queryRunner.query(
      'DROP FUNCTION IF EXISTS ot_project_storage_fence_guard();'
    );
    await queryRunner.query(`DROP TABLE "project_storage_write"`);
    await queryRunner.query(`DROP TABLE "project_storage_fence"`);
  }
}
