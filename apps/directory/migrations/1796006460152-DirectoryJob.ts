import { MigrationInterface, QueryRunner } from 'typeorm';

export class DirectoryJob1796006460152 implements MigrationInterface {
  name = 'DirectoryJob1796006460152';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "directory_job" ("id" uuid NOT NULL, "kind" character varying(32) NOT NULL, "status" character varying(16) NOT NULL, "dryRun" boolean NOT NULL, "townId" uuid, "actorId" uuid, "counts" jsonb NOT NULL, "error" text, "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "finishedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_7ff5c55fd3834be08f6e9374f08" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_directory_job_one_running" ON "directory_job" ("kind") WHERE "status" = 'running'`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_directory_job_started" ON "directory_job" ("startedAt") `
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_directory_job_started"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_directory_job_one_running"`
    );
    await queryRunner.query(`DROP TABLE "directory_job"`);
  }
}
