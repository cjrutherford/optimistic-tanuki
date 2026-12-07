import { MigrationInterface, QueryRunner } from 'typeorm';

export class StatocystOAuthDeviceCode1796605767680
  implements MigrationInterface
{
  name = 'StatocystOAuthDeviceCode1796605767680';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "oauth_device_code" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "deviceCodeHash" character varying(64) NOT NULL, "userCodeHash" character varying(64) NOT NULL, "clientId" character varying(64) NOT NULL, "clientName" character varying(100) NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'pending', "userId" uuid, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "lastPolledAt" TIMESTAMP WITH TIME ZONE, "consumedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_2476c1d7532ff09c0ec263693b4" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_01856f7fc07113597b443354ee" ON "oauth_device_code" ("deviceCodeHash") `
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_67dae6de2f4b092dc9ed6a97d5" ON "oauth_device_code" ("userCodeHash") `
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_67dae6de2f4b092dc9ed6a97d5"`
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_01856f7fc07113597b443354ee"`
    );
    await queryRunner.query(`DROP TABLE "oauth_device_code"`);
  }
}
