import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDiscoveryJobs1797109767913 implements MigrationInterface {
  name = 'AddDiscoveryJobs1797109767913';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "lead_discovery_jobs" ("topicId" uuid NOT NULL, "queuedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_52dd472bcc1818fd0aa43d9c40d" PRIMARY KEY ("topicId"))`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9d2b4c2fedcf7736e14ac78024" ON "lead_discovery_jobs" ("queuedAt") `
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9d2b4c2fedcf7736e14ac78024"`
    );
    await queryRunner.query(`DROP TABLE "lead_discovery_jobs"`);
  }
}
