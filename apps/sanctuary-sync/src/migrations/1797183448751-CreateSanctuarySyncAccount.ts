import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateSanctuarySyncAccount1797183448751 implements MigrationInterface {
    name = 'CreateSanctuarySyncAccount1797183448751'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "sanctuary_sync_account" ("accountId" uuid NOT NULL, "revision" integer NOT NULL DEFAULT '0', "snapshot" jsonb, "recovery" jsonb, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), CONSTRAINT "PK_ff791ad8b600b155a4636b0fdb8" PRIMARY KEY ("accountId"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "sanctuary_sync_account"`);
    }

}
