import { MigrationInterface, QueryRunner } from 'typeorm';

export class TaskReminder1796700059320 implements MigrationInterface {
  name = 'TaskReminder1796700059320';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "task_reminder" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "taskId" uuid NOT NULL, "projectId" uuid NOT NULL, "requestingUserId" character varying NOT NULL, "userId" character varying NOT NULL, "remindAt" TIMESTAMP NOT NULL, "leaseId" uuid, "leaseExpiresAt" TIMESTAMP, CONSTRAINT "UQ_4e607a84d6cb4b48d726a6b6f75" UNIQUE ("taskId", "userId"), CONSTRAINT "PK_ca82bbefd30cb16c89080acf965" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `ALTER TABLE "task_reminder" ADD CONSTRAINT "FK_25aa7ed4a93dab8ea7f8e95a821" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "task_reminder" ADD CONSTRAINT "FK_e89d68badfb88ef9c97ecae41d3" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "task_reminder" DROP CONSTRAINT "FK_e89d68badfb88ef9c97ecae41d3"`
    );
    await queryRunner.query(
      `ALTER TABLE "task_reminder" DROP CONSTRAINT "FK_25aa7ed4a93dab8ea7f8e95a821"`
    );
    await queryRunner.query(`DROP TABLE "task_reminder"`);
  }
}
