import { MigrationInterface, QueryRunner } from 'typeorm';

export class MusicState1798750000000 implements MigrationInterface {
  async up(db: QueryRunner): Promise<void> {
    await db.query(
      `ALTER TABLE "statocyst_account" ADD "musicState" jsonb NOT NULL DEFAULT '{}'`
    );
  }
  async down(db: QueryRunner): Promise<void> {
    await db.query('ALTER TABLE "statocyst_account" DROP COLUMN "musicState"');
  }
}
