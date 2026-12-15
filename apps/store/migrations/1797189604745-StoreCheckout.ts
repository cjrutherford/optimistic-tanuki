import { MigrationInterface, QueryRunner } from 'typeorm';

export class StoreCheckout1797189604745 implements MigrationInterface {
  name = 'StoreCheckout1797189604745';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "store_checkouts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "requestId" uuid NOT NULL, "fingerprint" character varying NOT NULL, "kind" character varying NOT NULL, "amountCents" integer NOT NULL, "status" character varying NOT NULL DEFAULT 'opening', "referenceId" uuid, "lines" jsonb NOT NULL, "sessionId" character varying, "intentId" character varying, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_df7c5d48b90c3a1bf6a6fad36d7" UNIQUE ("referenceId"), CONSTRAINT "UQ_848aac827e57835f8a5c9415242" UNIQUE ("sessionId"), CONSTRAINT "UQ_0ad29cf9be5820048ac66c757d4" UNIQUE ("intentId"), CONSTRAINT "PK_acd7b7d085583ca12c0b8ce7e19" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ffc9e7f4f12069589c43f20a40" ON "store_checkouts" ("status", "expiresAt") `
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_fbd77ec9907734d73986add973" ON "store_checkouts" ("userId", "requestId") `
    );
    await queryRunner.query(
      `CREATE TABLE "store_checkout_ledger" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "checkoutId" uuid NOT NULL, "kind" character varying NOT NULL, "amountCents" integer NOT NULL, "providerReference" character varying NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_866cf3e09217911b5fefff0f60a" UNIQUE ("providerReference"), CONSTRAINT "PK_5ebbe8a0915cca1b6aa8d03ef98" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_8b6c71af9b48165da425083be4" ON "store_checkout_ledger" ("checkoutId", "kind") `
    );
    await queryRunner.query(
      `ALTER TABLE "store_checkout_ledger" ADD CONSTRAINT "FK_d0074e9212db791958daf4081e3" FOREIGN KEY ("checkoutId") REFERENCES "store_checkouts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_checkout_ledger" DROP CONSTRAINT "FK_d0074e9212db791958daf4081e3"`
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_8b6c71af9b48165da425083be4"`
    );
    await queryRunner.query(`DROP TABLE "store_checkout_ledger"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_fbd77ec9907734d73986add973"`
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_ffc9e7f4f12069589c43f20a40"`
    );
    await queryRunner.query(`DROP TABLE "store_checkouts"`);
  }
}
