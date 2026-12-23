import { MigrationInterface, QueryRunner } from 'typeorm';

export class DirectoryFoundation1797995156697 implements MigrationInterface {
  name = 'DirectoryFoundation1797995156697';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "IDX_directory_private_row_sourceless" ON "directory_overture_private_row" ("scanId", "regionId") WHERE "listing" IS NULL OR NOT ("listing" ? 'sources')`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_directory_private_row_sourceless"`
    );
  }
}
