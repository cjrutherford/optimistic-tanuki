import { MigrationInterface, QueryRunner } from 'typeorm';

export class DenominateBudgetInventory1797085321656
  implements MigrationInterface
{
  name = 'DenominateBudgetInventory1797085321656';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "inventory_item" ADD "currency" character varying(3) NOT NULL DEFAULT 'USD'`
    );
    await queryRunner.query(
      `ALTER TABLE "budget" ADD "currency" character varying(3) NOT NULL DEFAULT 'USD'`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "budget" DROP COLUMN "currency"`);
    await queryRunner.query(
      `ALTER TABLE "inventory_item" DROP COLUMN "currency"`
    );
  }
}
