import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitStatocyst1796578922125 implements MigrationInterface {
  name = 'InitStatocyst1796578922125';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "statocyst_device" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "accountId" uuid NOT NULL, "deviceKey" character varying(128) NOT NULL, "name" character varying(120) NOT NULL, "platform" character varying(16) NOT NULL, "appVersion" character varying(40) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lastSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "revokedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_3575ac2f33cfcf448b2428f843e" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_statocyst_device_account_key" ON "statocyst_device" ("accountId", "deviceKey") `
    );
    await queryRunner.query(
      `CREATE TABLE "statocyst_library" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "accountId" uuid NOT NULL, "kind" character varying(16) NOT NULL DEFAULT 'jellyfin', "serverId" character varying(128) NOT NULL, "name" character varying(200) NOT NULL, "urls" jsonb NOT NULL DEFAULT '[]', "relayHost" character varying(253), "userName" character varying(200), "settings" jsonb NOT NULL DEFAULT '{}', "version" integer NOT NULL DEFAULT '1', "updatedByDeviceId" uuid, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "deletedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_1d31b291a7e4c67f087e7178845" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_statocyst_library_account_updated" ON "statocyst_library" ("accountId", "updatedAt") `
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_statocyst_library_account_server_live" ON "statocyst_library" ("accountId", "serverId") WHERE "deletedAt" IS NULL`
    );
    await queryRunner.query(
      `CREATE TABLE "statocyst_account" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "profileId" uuid, "email" character varying(320) NOT NULL, "displayName" character varying(200), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lastSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_c30239a41b269869c5d9c11d708" UNIQUE ("userId"), CONSTRAINT "PK_1ad8cd4d26b11eaef425f4d4957" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `ALTER TABLE "statocyst_device" ADD CONSTRAINT "FK_3932b8bcd8ddc4cecac2cd6392c" FOREIGN KEY ("accountId") REFERENCES "statocyst_account"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "statocyst_library" ADD CONSTRAINT "FK_001f8f47c2495c7f1c8b045ed02" FOREIGN KEY ("accountId") REFERENCES "statocyst_account"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "statocyst_library" DROP CONSTRAINT "FK_001f8f47c2495c7f1c8b045ed02"`
    );
    await queryRunner.query(
      `ALTER TABLE "statocyst_device" DROP CONSTRAINT "FK_3932b8bcd8ddc4cecac2cd6392c"`
    );
    await queryRunner.query(`DROP TABLE "statocyst_account"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_statocyst_library_account_server_live"`
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_statocyst_library_account_updated"`
    );
    await queryRunner.query(`DROP TABLE "statocyst_library"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_statocyst_device_account_key"`
    );
    await queryRunner.query(`DROP TABLE "statocyst_device"`);
  }
}
