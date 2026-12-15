import 'reflect-metadata';
import assert = require('node:assert/strict');
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import express = require('express');
import { Test } from '@nestjs/testing';
import { ClientProxyFactory, Transport } from '@nestjs/microservices';
import { ExecutionContext } from '@nestjs/common';
import { chromium } from '@playwright/test';
import { ServiceTokens } from '@optimistic-tanuki/constants';
import { TenantResolverService } from '../../gateway/src/guards/tenant-context.guard';
import { configureCivicLocalities } from '../../gateway/src/controllers/civic/civic-localities';
import { AuthGuard } from '../../gateway/src/auth/auth.guard';
import { PermissionsGuard } from '../../gateway/src/guards/permissions.guard';
import { CivicController as Gateway } from '../../gateway/src/controllers/civic/civic.controller';
import { CivicController as Backend } from '../../civic/src/app/civic/civic.controller';
import { CivicService } from '../../civic/src/app/civic/civic.service';
import db from '../../civic/src/app/staticDatabase';
import { CivicTenant } from '../../civic/src/app/entities/civic-tenant.entity';

async function run() {
  assert(
    process.env['POSTGRES_DB'] === 't01_trial' &&
      process.env['POSTGRES_HOST'] === '127.0.0.1' &&
      process.env['POSTGRES_PORT'],
    'Requires dedicated loopback t01_trial DB'
  );
  const source = JSON.parse(
    readFileSync(join(__dirname, 'nashville.json'), 'utf8')
  );
  const { tenantId, reviewedImage: review } = source;
  await db.initialize();
  await db.getRepository(CivicTenant).save({
    id: tenantId,
    displayName: 'Nashville, Georgia local trial',
    townName: 'Nashville',
    state: 'GA',
    kind: 'city',
  });
  let mode: 'down' | 'changed' | 'live' = 'down';
  const service = new CivicService(db, {
    agendaSources: [source],
    fetcher: async (url, init) => {
      assert.equal(String(url), source.url);
      if (mode === 'down') return new Response(null, { status: 503 });
      if (mode === 'changed')
        return new Response(Uint8Array.from([255, 216, 1]), {
          headers: { 'Content-Type': 'image/jpeg' },
        });
      return fetch(url, init);
    },
  });
  const opts = {
    transport: Transport.TCP,
    options: { host: '127.0.0.1', port: 14326 },
  } as const;
  const backend = await Test.createTestingModule({
    controllers: [Backend],
    providers: [{ provide: CivicService, useValue: service }],
  }).compile();
  const rpc = backend.createNestMicroservice({ ...opts, logger: false });
  await rpc.listen();
  const client = ClientProxyFactory.create(opts);
  const resolver = configureCivicLocalities(
    new TenantResolverService([]),
    JSON.stringify([
      {
        tenantId,
        name: 'Nashville GA',
        host: '127.0.0.1',
        staffUserIds: ['nashville-staff'],
      },
      {
        tenantId: 'other-trial',
        name: 'Other locality',
        host: 'localhost',
        staffUserIds: ['other-staff'],
      },
    ])
  );
  const staff = randomUUID(),
    other = randomUUID();
  // These ephemeral identities both have the platform permission. Keep the local staff and tenant guards real.
  const gateway = await Test.createTestingModule({
    controllers: [Gateway],
    providers: [
      { provide: ServiceTokens.CIVIC_SERVICE, useValue: client },
      { provide: TenantResolverService, useValue: resolver },
    ],
  })
    .overrideGuard(AuthGuard)
    .useValue({
      canActivate(ctx: ExecutionContext) {
        const req = ctx.switchToHttp().getRequest();
        const token = req.headers.authorization;
        const userId =
          token === 'Bearer ' + staff
            ? 'nashville-staff'
            : token === 'Bearer ' + other
            ? 'other-staff'
            : null;
        req.user = { userId };
        return !!userId;
      },
    })
    .overrideGuard(PermissionsGuard)
    .useValue({ canActivate: () => true })
    .compile();
  const app = gateway.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  app.use(
    express.static(resolve('dist/apps/whitebox-civic-core/browser'), {
      index: ['index.csr.html'],
    })
  );
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const api = base + '/api/v1/civic/';
  const post = (path: string, body: object, token = staff) =>
    fetch(api + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
      },
      body: JSON.stringify(body),
    });
  const list = async () => {
    const r = await fetch(api + 'agendas?search=wastewater');
    assert.equal(r.status, 200);
    return r.json();
  };
  const path = 'agendas/import-source';
  const input = {
    sourceId: source.id,
    title: review.title,
    meetingBody: source.meetingBody,
    meetingDate: review.meetingDate,
  };
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    assert.equal((await post(path, input, other)).status, 403);
    const before = await list();
    const outage = await post(path, input);
    assert.equal(outage.status, 503);
    assert.deepEqual(await list(), before);
    mode = 'live';
    const imported = await post(path, { ...input, tenantId: 'other-trial' });
    assert(
      imported.ok,
      'Official agenda import HTTP ' +
        imported.status +
        ' ' +
        (await imported.clone().text())
    );
    const agenda = await imported.json();
    assert.equal(agenda.sourceUrl, source.url);
    assert.deepEqual(
      agenda.items.map((i: { title: string }) => i.title),
      review.items
    );
    assert.equal((await service.getAgendas('other-trial', {})).length, 0);
    mode = 'changed';
    const changed = await post(path, input);
    assert.equal(changed.status, 409);
    mode = 'live';
    assert.equal((await (await post(path, input)).json()).id, agenda.id);
    assert.deepEqual(
      (await list()).map((a: { id: string }) => a.id),
      [agenda.id]
    );
    console.log(
      'Verified source, outage recovery, replacement refusal and replay',
      outage.status,
      changed.status
    );
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === base ? r.continue() : r.abort()
    );
    const notice = {
      severity: 'emergency',
      headline: 'LOCAL TRIAL ONLY ' + Date.now(),
      body: 'Local trial only. No action required.',
      expiresAt: new Date(Date.now() + 8000).toISOString(),
    };
    assert.equal((await post('broadcasts', notice, other)).status, 403);
    const posted = await post('broadcasts', notice);
    assert(posted.ok, 'Notice HTTP ' + posted.status);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page
      .getByText(notice.headline, { exact: false })
      .first()
      .waitFor({ timeout: 6000 });
    await page.getByText(notice.body).first().waitFor();
    const search = page.locator('[name=searchText]');
    await search.fill('wastewater');
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('agendas?search=wastewater') && r.ok()
      ),
      search.press('Enter'),
    ]);
    await page
      .getByText(/wastewater sampler/i)
      .first()
      .waitFor();
    assert.equal(
      await page
        .getByRole('link', { name: 'Official agenda' })
        .getAttribute('href'),
      source.url
    );
    const map = new URL(
      (await page
        .getByText('View meeting location on map')
        .getAttribute('href'))!
    );
    assert.equal(
      map.searchParams.get('query'),
      '405 W Washington Ave, Nashville, GA 31639'
    );
    const marker = page.getByRole('img', {
      name: /View agenda items for Nashville/,
    });
    await marker.evaluate((img: HTMLImageElement) => img.decode());
    await marker.click();
    assert.equal(new URL(page.url()).hash, '#business-' + agenda.id);
    assert(
      await page
        .locator(':target')
        .getByText(/wastewater sampler/i)
        .first()
        .isVisible()
    );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      ),
      'Mobile page overflow'
    );
    await page.context().setOffline(true);
    await page
      .getByText(notice.headline, { exact: false })
      .first()
      .waitFor({ state: 'hidden', timeout: 12000 });
    assert(
      !(await service.getBroadcasts(tenantId)).some(
        (b) => b.headline === notice.headline
      )
    );
    console.log(
      'Verified mobile search, map navigation and address, cross-town denials and offline notice expiry',
      new Date().toISOString()
    );
  } finally {
    await browser.close();
    client.close();
    await app.close();
    await rpc.close();
    await db.destroy();
  }
}
run().catch((error) => {
  console.error(error.message, error.stack?.split('\n')[1]);
  process.exit(1);
});
