import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { AvailabilityOverrideMode } from '@optimistic-tanuki/models';
import { AppointmentsService } from '../appointments/appointments.service';
import { AppointmentEntity } from '../appointments/entities/appointment.entity';
import { ResourceEntity } from '../appointments/entities/resource.entity';
import { AvailabilityEntity } from '../appointments/entities/availability.entity';
import { AvailabilityOverrideEntity } from '../appointments/entities/availability-override.entity';
import { InvoiceEntity } from '../appointments/entities/invoice.entity';
import { ProductEntity } from '../products/entities/product.entity';
import { OrderEntity } from './entities/order.entity';
import { OrderItemEntity } from './entities/order-item.entity';
import { CheckoutEntity, CheckoutEntry } from './entities/checkout.entity';
import { CheckoutService } from './checkout.service';
import { TestStripe, Session } from './stripe-test';

it('rejects live credentials even if test checkout is selected', () => {
  const env = process.env;
  try {
    process.env = {
      ...env,
      STORE_CHECKOUT_MODE: 'stripe-test',
      STORE_PUBLIC_URL: 'http://localhost',
      STORE_STRIPE_TEST_KEY: 'sk_live_' + 'fixture',
    };
    expect(new TestStripe().enabled).toBe(false);
  } finally {
    process.env = env;
  }
});

// Run only against a disposable, migrated local Store database.
(process.env.C01_TEST_PORT ? describe : describe.skip)(
  'checkout transactions',
  () => {
    const db = new DataSource({
      type: 'postgres',
      host: '127.0.0.1',
      port: Number(process.env.C01_TEST_PORT),
      username: 'postgres',
      database: 'ot_store',
      entities: [
        CheckoutEntity,
        CheckoutEntry,
        ProductEntity,
        OrderEntity,
        OrderItemEntity,
        AppointmentEntity,
        InvoiceEntity,
        AvailabilityEntity,
        AvailabilityOverrideEntity,
        ResourceEntity,
      ],
    });
    const userId = randomUUID();
    const sessions = new Map<string, Session>();
    let service: CheckoutService;
    const original = process.env;
    const network = global.fetch;
    let loseResponse = false;
    beforeAll(async () => {
      process.env = {
        ...original,
        STORE_CHECKOUT_MODE: 'stripe-test',
        STORE_STRIPE_TEST_KEY: 'sk_test_' + 'fixture',
        STORE_PUBLIC_URL: 'http://localhost',
      };
      process.env.STORE_CATALOG_ID = randomUUID();
      await db.initialize();
      service = new CheckoutService(
        db,
        new TestStripe(),
        new AppointmentsService(
          db.getRepository(AppointmentEntity),
          db.getRepository(InvoiceEntity),
          db.getRepository(AvailabilityEntity),
          db.getRepository(AvailabilityOverrideEntity)
        )
      );
      global.fetch = jest.fn(async (url: string, opts: RequestInit) => {
        const params = opts.body as URLSearchParams;
        const key = (opts.headers as Record<string, string>)['Idempotency-Key'];
        if (url.endsWith('/refunds')) {
          expect(key).toMatch(/^store-refund-/);
          return Response.json({
            id: 're_' + key,
            payment_intent: params.get('payment_intent'),
            amount: Number(params.get('amount')),
            currency: 'usd',
            status: 'succeeded',
          });
        }
        if (url.endsWith('/sessions')) {
          const ref = params.get('client_reference_id')!;
          expect(key).toBe('store-open-' + ref);
          expect(params.get('success_url')).toBe(
            'http://localhost/checkout?receipt=' + ref
          );
          const id = 'cs_test_' + ref.replace(/-/g, '');
          if (!sessions.has(id))
            sessions.set(id, {
              id,
              client_reference_id: ref,
              livemode: false,
              currency: 'usd',
              amount_total:
                Number(params.get('line_items[0][price_data][unit_amount]')) *
                Number(params.get('line_items[0][quantity]')),
              status: 'open',
              payment_status: 'unpaid',
              url: 'https://checkout.stripe.com/' + id,
              payment_intent: null,
            });
          if (loseResponse) {
            loseResponse = false;
            throw Error('timeout');
          }
          return Response.json(sessions.get(id));
        }
        const session = sessions.get(url.split('/sessions/')[1].split('/')[0])!;
        if (url.endsWith('/expire')) session.status = 'expired';
        return Response.json(session);
      }) as unknown as typeof fetch;
    });
    afterAll(async () => {
      global.fetch = network;
      process.env = original;
      if (db.isInitialized) await db.destroy();
    });
    const run = async (...args: Parameters<CheckoutService['execute']>) => {
      const result = await service.execute(...args);
      if (!('status' in result)) throw Error();
      return result;
    };
    const pay = (id: string) => {
      const session = [...sessions.values()].find(
        (s) => s.client_reference_id === id
      )!;
      Object.assign(session, {
        payment_status: 'paid',
        status: 'complete',
        payment_intent: 'pi_' + id,
      });
      return session;
    };
    it('rejects price changes, serializes last stock, settles and refunds once', async () => {
      const product = await db.manager.save(ProductEntity, {
        name: 'Last copy',
        catalogId: process.env.STORE_CATALOG_ID,
        stock: 1,
        priceCents: 2500,
        type: 'physical',
      });
      const other = await db.manager.save(ProductEntity, {
        name: 'Other',
        catalogId: randomUUID(),
        stock: 1,
        priceCents: 2500,
        type: 'physical',
      });
      await expect(
        run({
          action: 'start',
          userId,
          requestId: randomUUID(),
          purchase: {
            kind: 'product',
            items: [{ productId: other.id, quantity: 1, priceCents: 2500 }],
          },
        })
      ).rejects.toThrow('Product unavailable');
      const stock = async () =>
        (await db.manager.findOneByOrFail(ProductEntity, { id: product.id }))
          .stock;
      const start = (priceCents = 2500) =>
        run({
          action: 'start',
          userId,
          requestId: randomUUID(),
          purchase: {
            kind: 'product',
            items: [{ productId: product.id, priceCents, quantity: 1 }],
          },
        });
      await expect(start(1)).rejects.toThrow('Price changed');
      const results = await Promise.allSettled([start(), start()]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await stock()).toBe(0);
      const winner = results.find((r) => r.status === 'fulfilled');
      if (winner?.status !== 'fulfilled') throw Error('No reservation won');
      const { id, referenceId } = winner.value;
      const refresh = () => run({ action: 'refresh', id, userId });
      expect((await refresh()).entries).toHaveLength(0);
      await expect(
        run({ action: 'read', id, userId: randomUUID() })
      ).rejects.toThrow('unavailable');
      const session = pay(id);
      session.amount_total++;
      await expect(refresh()).rejects.toThrow('do not match');
      session.amount_total--;
      await Promise.all([refresh(), refresh()]);
      expect((await refresh()).entries).toMatchObject([{ amountCents: 2500 }]);
      expect(
        (await db.manager.findOneByOrFail(OrderEntity, { id: referenceId! }))
          .status
      ).toBe('paid');
      const refund = () => run({ action: 'refund', id });
      await Promise.all([refund(), refund()]);
      expect((await refund()).entries).toMatchObject([
        { amountCents: 2500 },
        { amountCents: -2500 },
      ]);
      expect(await stock()).toBe(1);
      const next = await start();
      await Promise.all(
        [1, 2].map(() => run({ action: 'cancel', id: next.id, userId }))
      );
      expect(await stock()).toBe(1);
    });
    it('recovers a lost response, holds declined cards open and reconciles donations', async () => {
      const request = {
        action: 'start',
        userId,
        requestId: randomUUID(),
        purchase: { kind: 'donation', amountCents: 500 },
      } as const;
      loseResponse = true;
      await expect(run(request)).rejects.toThrow('timeout');
      const { id } = await run(request);
      expect(await run(request)).toMatchObject({
        id,
        status: 'open',
        entries: [],
      });
      await expect(
        run({ ...request, purchase: { kind: 'donation', amountCents: 600 } })
      ).rejects.toThrow('already used');
      pay(id);
      await service.sweep();
      expect(await run({ action: 'read', id, userId })).toMatchObject({
        status: 'paid',
        entries: [{ amountCents: 500 }],
      });
    });
    it('prices a booking, excludes concurrent access, releases on expiry and fulfills once', async () => {
      const resource = await db.manager.save(ResourceEntity, {
        name: 'Studio',
        type: 'room',
        hourlyRate: 25,
      });
      const startTime = new Date(Date.now() + 86400000),
        endTime = new Date(+startTime + 1800000);
      await db.manager.save(AvailabilityOverrideEntity, {
        startTime,
        endTime,
        mode: AvailabilityOverrideMode.AVAILABLE,
      });
      const book = () =>
        run({
          action: 'start',
          userId,
          requestId: randomUUID(),
          purchase: {
            kind: 'booking',
            title: 'Studio',
            resourceId: resource.id,
            amountCents: 1250,
            startTime: startTime.toISOString(),
            endTime: endTime.toISOString(),
          },
        });
      const first = await book();
      await expect(book()).rejects.toThrow('no longer available');
      sessions.get(first.checkoutUrl!.split('/').pop()!)!.status = 'expired';
      await service.sweep();
      const { id, referenceId } = await book();
      pay(id);
      await service.sweep();
      await run({ action: 'fulfill', id });
      await run({ action: 'fulfill', id });
      expect(
        (
          await db.manager.findOneByOrFail(AppointmentEntity, {
            id: referenceId!,
          })
        ).status
      ).toBe('fulfilled');
      await expect(run({ action: 'refund', id })).rejects.toThrow(
        'unfulfilled'
      );
    });
  }
);
