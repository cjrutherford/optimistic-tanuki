import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDailySixPlan1797123636835 implements MigrationInterface {
  name = 'AddDailySixPlan1797123636835';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "daily_six_entity" ADD "planned_pleasurable" text`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "daily_six_entity" DROP COLUMN "planned_pleasurable"`
    );
  }
}
