import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMapsUsage1797109653537 implements MigrationInterface {
  name = 'AddMapsUsage1797109653537';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "lead_maps_usage" ("day" date NOT NULL, "requests" integer NOT NULL, CONSTRAINT "PK_d3f1846307d3a2b29c8be91df71" PRIMARY KEY ("day"))`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "lead_maps_usage"`);
  }
}
