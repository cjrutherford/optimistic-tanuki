import 'reflect-metadata';
import assert = require('node:assert/strict');
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import express = require('express');
import { Test } from '@nestjs/testing';
import { ClientProxyFactory, Transport } from '@nestjs/microservices';
import { ExecutionContext, ValidationPipe } from '@nestjs/common';
import { chromium } from '@playwright/test';
import { ServiceTokens } from '@optimistic-tanuki/constants';
import { TenantResolverService } from '../../apps/gateway/src/guards/tenant-context.guard';
import { AuthGuard } from '../../apps/gateway/src/auth/auth.guard';
import { FlowController } from '../../apps/gateway/src/controllers/flow/flow.controller';
import { FlowMessageController } from '../../apps/lead-tracker/src/app/flow-message.controller';
import { FlowService } from '../../apps/lead-tracker/src/app/flow.service';
import db from '../../apps/lead-tracker/src/app/staticDatabase';

async function run() {
  assert(
    process.env.POSTGRES_DB === 't02_trial' &&
      process.env.POSTGRES_HOST === '127.0.0.1' &&
      process.env.POSTGRES_PORT,
    'Dedicated local t02_trial database required'
  );
  const tenantId = 'apex-detailing';
  const customer = randomUUID(),
    other = randomUUID(),
    staff = randomUUID();
  process.env.FLOW_TRIAL_STAFF = JSON.stringify({ [tenantId]: [staff] });
  await db.initialize();
  const service = new FlowService(db);
  const opts = {
    transport: Transport.TCP,
    options: { host: '127.0.0.1', port: 14327 },
  } as const;
  const mod = await Test.createTestingModule({
    controllers: [FlowMessageController],
    providers: [{ provide: FlowService, useValue: service }],
  }).compile();
  const rpc = mod.createNestMicroservice({ ...opts, logger: false });
  await rpc.listen();
  const client = ClientProxyFactory.create(opts);
  const resolver = new TenantResolverService([
    {
      tenantId,
      name: 'Apex trial',
      hostPatterns: ['127.0.0.1'],
      cnameDomains: [],
    },
  ]);
  const gateway = await Test.createTestingModule({
    controllers: [FlowController],
    providers: [
      { provide: TenantResolverService, useValue: resolver },
      { provide: ServiceTokens.LEAD_SERVICE, useValue: client },
      {
        provide: ServiceTokens.PAYMENTS_SERVICE,
        useValue: { send: () => assert.fail('Unexpected payment') },
      },
    ],
  })
    .overrideGuard(AuthGuard)
    .useValue({
      canActivate(ctx: ExecutionContext) {
        const req = ctx.switchToHttp().getRequest();
        const userId = req.headers['x-trial'];
        if (![customer, other, staff].includes(userId)) return false;
        req.user = { userId };
        return true;
      },
    })
    .compile();
  const app = gateway.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    })
  );
  const root = resolve('dist/apps/whitebox-field-flow/browser');
  app.use(express.static(root, { index: ['index.csr.html'] }));
  app.use('/api/authentication/session', (_req, res) =>
    res.json({
      userId: customer,
      name: 'Trial Customer',
      email: 'trial@example.org',
    })
  );
  app.use('/status', (_req, res) =>
    res.sendFile(resolve(root, 'index.csr.html'))
  );
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const request = (path: string, body?: object, actor = customer) =>
    fetch(base + '/api/v1/flow/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'x-trial': actor },
      body: body ? JSON.stringify(body) : undefined,
    });
  const ok = async (r: Response) => {
    assert(
      r.ok,
      'HTTP ' +
        r.status +
        ' ' +
        new URL(r.url).pathname +
        ' ' +
        (await r.clone().text()).slice(0, 180)
    );
    return r.json();
  };
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    assert.equal(
      (
        await request('sync', {
          expectedCustomerId: other,
          items: [
            {
              id: 'stale',
              type: 'estimate',
              timestamp: Date.now(),
              payload: {},
              synced: false,
              attempts: 0,
              idempotencyKey: 'stale',
            },
          ],
        })
      ).status,
      403
    );
    const estimate = (id: string) =>
      request('estimates', {
        serviceId: id,
        servicePackage: id,
        size: 'compact',
        condition: 'light',
      }).then(ok);
    const a = await estimate('standard'),
      b = await estimate('premium');
    assert.equal(a.basePrice, 120);
    assert.equal(b.basePrice, 220);
    assert.equal(a.depositRequired, 50);
    const restoration = await estimate('restoration');
    assert.equal(restoration.basePrice, 360);
    const date = (
      await db.query(
        'SELECT (GREATEST(CURRENT_DATE + 365, MAX("scheduledDate")) + 3)::text AS next FROM flow_bookings'
      )
    )[0].next;
    const book = (quote: typeof a) => ({
      estimateId: quote.estimateId,
      serviceId: quote.serviceId,
      customerName: 'Trial Customer',
      customerPhone: '9125550100',
      customerEmail: 'trial@example.org',
      serviceAddress: 'Trial address',
      scheduledDate: date,
      arrivalWindow: '8:00 AM - 10:00 AM',
    });
    const results = await Promise.all(
      [a, b].map((q) => request('bookings', book(q)))
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    const index = results.findIndex((r) => r.ok);
    const booked = await ok(results[index]),
      payload = book([a, b][index]);
    const id = booked.bookingId;
    const availability = await ok(
      await request('availability?serviceId=restoration&date=' + date)
    );
    assert.equal(availability.windows[0].available, false);
    assert.equal(availability.windows[3].available, false);
    assert.equal(
      (await request('status/' + booked.trackingCode, undefined, other)).status,
      404
    );
    assert.equal((await request('bookings', payload, other)).status, 404);
    assert.equal(
      (
        await request('payments/deposit', {
          bookingId: id,
          idempotencyKey: 'trial-only',
        })
      ).status,
      503
    );
    const sync = async (data: object) =>
      ok(
        await request('sync', {
          items: [
            {
              id: 'retry',
              type: 'booking',
              timestamp: Date.now(),
              payload: data,
              synced: false,
              attempts: 0,
              idempotencyKey: 'replay',
            },
          ],
        })
      );
    assert.equal((await sync(payload)).results[0].acknowledged, true);
    assert.equal(
      (await sync({ ...payload, serviceAddress: 'changed' })).results[0]
        .acknowledged,
      false
    );
    const advance = (expectedStatus: string, status: string, actor = staff) =>
      request('jobs/' + id + '/advance', { expectedStatus, status }, actor);
    assert.equal(
      (await advance('scheduled', 'en_route', customer)).status,
      403
    );
    assert.equal((await advance('scheduled', 'completed')).status, 400);
    for (const [from, to] of [
      ['scheduled', 'en_route'],
      ['en_route', 'in_progress'],
      ['in_progress', 'completed'],
    ]) {
      await ok(await advance(from, to));
      await ok(await advance(from, to));
      assert.equal((await ok(await request('status/' + id))).status, to);
    }
    assert.equal((await advance('scheduled', 'en_route')).status, 409);
    assert.equal(
      (
        await db.query(
          'SELECT count(*)::int AS n FROM flow_booking_updates WHERE "bookingId"=$1',
          [id]
        )
      )[0].n,
      4
    );
    console.log(
      'Verified pricing, concurrent booking, customer isolation, payment hold, replay/conflict, staff transitions and audit records'
    );
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      extraHTTPHeaders: { 'x-trial': customer },
    });
    page.setDefaultTimeout(6000);
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === base ? r.continue() : r.abort()
    );
    async function fillBooking(offset: number) {
      await page.goto(base);
      await page
        .getByText('Standard Detailing Wash', { exact: true })
        .first()
        .click();
      await page.getByText('Continue to scheduling').click();
      await page
        .locator('#service-date')
        .fill(
          new Date(Date.parse(date) + offset * 86400000)
            .toISOString()
            .slice(0, 10)
        );
      await page.locator('.window-btn:enabled').first().click();
      await page
        .getByRole('textbox', { name: 'Mobile phone' })
        .fill('9125550100');
      await page
        .getByRole('textbox', { name: 'Service address' })
        .fill('Trial address');
    }
    await fillBooking(1);
    await page.getByText('Book trial appointment').click();
    await page.getByText('Job status tracker').waitFor();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      ),
      'Overflow on status'
    );
    await page.goto(base + '/status/' + id);
    await page.getByText('Job status tracker').waitFor();
    assert.equal(await page.locator('.step-item.current').count(), 1);
    console.log(
      'Verified mobile estimate, booking, status and completed job readback'
    );
    await fillBooking(2);
    await page.route(
      '**/api/v1/flow/bookings',
      (route) => route.abort('internetdisconnected'),
      { times: 1 }
    );
    await page.getByText('Book trial appointment').click();
    await page.getByText('Request saved on this device').waitFor();
    await page.goto(base);
    await page.getByText('View your synced appointment').click();
    await page.getByText('Job status tracker').waitFor();
    const saved = await db.query(
      'SELECT count(*)::int AS n FROM flow_bookings WHERE "scheduledDate"=$1',
      [new Date(Date.parse(date) + 2 * 86400000).toISOString().slice(0, 10)]
    );
    assert.equal(saved[0].n, 1);
    console.log(
      'Verified interrupted booking persisted across reload and replayed once'
    );
  } finally {
    await browser.close();
    client.close();
    await app.close();
    await rpc.close();
    await db.destroy();
  }
}
run().catch((e) => {
  console.error(e.message, e.stack?.split('\n')[1]);
  process.exit(1);
});
