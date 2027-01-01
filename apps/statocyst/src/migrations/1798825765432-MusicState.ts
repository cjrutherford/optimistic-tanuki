import { MigrationInterface, QueryRunner } from 'typeorm';

export class MusicState1798825765432 implements MigrationInterface {
  name = 'MusicState1798825765432';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "statocyst_account" ADD "musicState" jsonb NOT NULL DEFAULT '{}'`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "statocyst_account" DROP COLUMN "musicState"`
    );
  }
}
