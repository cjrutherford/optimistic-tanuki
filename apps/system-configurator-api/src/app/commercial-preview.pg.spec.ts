import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { InitSystemConfigurator1764400000000 } from '../migrations/1764400000000-init-system-configurator';
import { AddCommercialPersistence1790554190543 } from '../migrations/1790554190543-AddCommercialPersistence';
import { AddSupplierOfferSourceChannel1790594261336 } from '../migrations/1790594261336-AddSupplierOfferSourceChannel';
import { CommercialQuoteEntity } from '../hardware/entities/commercial-quote.entity';
import { SupplierOfferEntity } from '../hardware/entities/supplier-offer.entity';
import { CommercialQuoteService } from './commercial-quote.service';
import { ClientDeploymentArtifactService } from './client-deployment-artifact.service';

// Simulated distributor observations stay inside a disposable local database.
// This intentionally exercises the underlying engine without opening HTTP sales.
(process.env.C02_TEST_PORT ? describe : describe.skip)(
  'commercial preview on PostgreSQL',
  () => {
    const db = new DataSource({
      type: 'postgres',
      host: '127.0.0.1',
      port: Number(process.env.C02_TEST_PORT),
      username: 'postgres',
      database: 'c02',
      entities: [CommercialQuoteEntity, SupplierOfferEntity],
      migrations: [
        InitSystemConfigurator1764400000000,
        AddCommercialPersistence1790554190543,
        AddSupplierOfferSourceChannel1790594261336,
      ],
    });
    beforeAll(async () => {
      await db.initialize();
      await db.runMigrations();
    });
    afterAll(async () => {
      if (db.isInitialized) await db.destroy();
    });
    it('issues one snapshot, accepts once, generates a preview and enforces expiry', async () => {
      const offers = db.getRepository(SupplierOfferEntity),
        quotes = db.getRepository(CommercialQuoteEntity);
      let now = new Date();
      const clock = () => new Date(now);
      const service = new CommercialQuoteService(offers, quotes, clock);
      const sourceId = randomUUID();
      const fixture = await offers.save({
        vendor: 'Amazon Business',
        sourceId,
        sourceSku: 'FIXTURE',
        productName: 'Synthetic workstation',
        sourceChannel: 'file-import',
        currency: 'USD',
        amount: 400,
        availability: 'in_stock',
        observedAt: now,
      });
      const request = {
        tierId: 'tier2',
        items: [{ offerId: fixture.id, quantity: 2 }],
        freightAmount: 20,
        taxAmount: 32,
        setupHours: 2,
        monthlySupportHours: 1,
        monthlyCloudCost: 10,
        monthlySmsCost: 2,
        monthlyNetworkCost: 3,
        idempotencyKey: randomUUID(),
      };
      await expect(service.issueQuote(request)).rejects.toThrow(
        'live distributor'
      );
      await offers.update(fixture.id, { sourceChannel: 'live-api' });
      const [one, two] = await Promise.all([
        service.issueQuote(request),
        service.issueQuote(request),
      ]);
      expect(one.id).toBe(two.id);
      expect(
        await quotes.countBy({ idempotencyKey: request.idempotencyKey })
      ).toBe(1);
      expect(one.pricingSnapshot).toMatchObject({
        hardwareCost: 800,
        setupLabor: 130,
        outrightPrice: 982,
        monthlySupport: { monthlyTotal: 80 },
      });
      await expect(
        service.issueQuote({ ...request, taxAmount: 0 })
      ).rejects.toThrow('different quote');
      const stale = await service.issueQuote({
        ...request,
        idempotencyKey: randomUUID(),
      });
      await offers.update(fixture.id, { amount: 900 });
      const accepted = await Promise.all([
        service.acceptQuote(one.id),
        service.acceptQuote(one.id),
      ]);
      expect(accepted.map((q) => q.state)).toEqual(['accepted', 'accepted']);
      expect(accepted[0].sourceCost).toBe(800);
      expect(accepted[0].inputs).toMatchObject({
        sourceOffers: [
          { sourceId, sourceChannel: 'live-api', unitAmount: 400 },
        ],
      });
      const packages = new ClientDeploymentArtifactService(service, clock);
      const options = {
        quoteId: one.id,
        organization: 'Test Organization',
        contactName: 'Test Operator',
        imageTag: 'sha-2850755da05286086a098d1dbdaf74f339af2a62',
        gatewayUrl: 'https://gateway.example.test',
        gatewayWsUrl: 'https://gateway.example.test',
        socketUrl: 'https://apps.example.test',
      };
      const preview = await packages.generate(options);
      expect(preview['proposal.md']).toContain('PREVIEW — INCOMPLETE');
      expect(preview['proposal.md']).toContain('$982.00');
      expect(preview['proposal.md']).toContain('$80.00');
      expect(preview['docker-compose.client.yml']).toContain(options.imageTag);
      if (process.env.C02_CHECK_COMPOSE === 'true') {
        const cwd = mkdtempSync(join(tmpdir(), 'hai-preview-'));
        try {
          for (const [name, content] of Object.entries(preview)) {
            writeFileSync(join(cwd, name), content, { mode: 0o600 });
          }
          // Keep generated secrets and interpolated Compose output out of logs.
          const result = spawnSync(
            'docker',
            [
              'compose',
              '--env-file',
              '.env',
              '-f',
              'docker-compose.client.yml',
              'config',
              '--format',
              'json',
            ],
            {
              cwd,
              env: { PATH: process.env.PATH, HOME: process.env.HOME },
              encoding: 'utf8',
              timeout: 10000,
            }
          );
          expect(result.status).toBe(0);
          const bootstrap = JSON.parse(result.stdout).services[
            'database-bootstrap'
          ];
          expect(bootstrap.entrypoint).toEqual(['/bin/sh', '-ec']);
          expect(bootstrap.command).toHaveLength(1);
          expect(
            spawnSync('/bin/sh', ['-n', '-c', bootstrap.command[0]], {
              stdio: 'ignore',
            }).status
          ).toBe(0);
          expect(
            spawnSync(process.execPath, ['--check', 'bootstrap-owner.mjs'], {
              cwd,
              stdio: 'ignore',
            }).status
          ).toBe(0);
        } finally {
          rmSync(cwd, { recursive: true, force: true });
        }
      }
      now = new Date(one.validUntil);
      await expect(service.acceptQuote(stale.id)).rejects.toThrow('expired');
      await expect(packages.generate(options)).rejects.toThrow('expired');
    });
  }
);
