import { MigrationInterface, QueryRunner } from 'typeorm';

export class AccountPlaylists1797090677634 implements MigrationInterface {
  name = 'AccountPlaylists1797090677634';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "statocyst_account" ADD "playlists" jsonb NOT NULL DEFAULT '[]'`
    );
    await queryRunner.query(
      `ALTER TABLE "statocyst_account" ADD "playlistRevision" integer NOT NULL DEFAULT '0'`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "statocyst_account" DROP COLUMN "playlistRevision"`
    );
    await queryRunner.query(
      `ALTER TABLE "statocyst_account" DROP COLUMN "playlists"`
    );
  }
}
