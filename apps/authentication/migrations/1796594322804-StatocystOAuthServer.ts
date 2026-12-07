import { MigrationInterface, QueryRunner } from 'typeorm';

export class StatocystOAuthServer1796594322804 implements MigrationInterface {
  name = 'StatocystOAuthServer1796594322804';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "oauth_authorization_code" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "codeHash" character varying(64) NOT NULL, "clientId" character varying(64) NOT NULL, "redirectUri" text NOT NULL, "codeChallenge" character varying(128) NOT NULL, "userId" uuid NOT NULL, "familyId" uuid NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "usedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_0bf55695b94d317034bbff8afb9" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_c6b14b7b5fac0607263a73cc22" ON "oauth_authorization_code" ("codeHash") `
    );
    await queryRunner.query(
      `CREATE TABLE "oauth_refresh_token" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tokenHash" character varying(64) NOT NULL, "familyId" uuid NOT NULL, "clientId" character varying(64) NOT NULL, "userId" uuid NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "rotatedAt" TIMESTAMP WITH TIME ZONE, "revokedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_662a1052b3332c19fb979ff1825" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_e10730c2b0165a3710c3a9135a" ON "oauth_refresh_token" ("tokenHash") `
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f994553a6359f8d85acb942c23" ON "oauth_refresh_token" ("familyId") `
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_13b7f2098d0152626ff8cdacb8" ON "oauth_refresh_token" ("userId") `
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_13b7f2098d0152626ff8cdacb8"`
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f994553a6359f8d85acb942c23"`
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_e10730c2b0165a3710c3a9135a"`
    );
    await queryRunner.query(`DROP TABLE "oauth_refresh_token"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c6b14b7b5fac0607263a73cc22"`
    );
    await queryRunner.query(`DROP TABLE "oauth_authorization_code"`);
  }
}
