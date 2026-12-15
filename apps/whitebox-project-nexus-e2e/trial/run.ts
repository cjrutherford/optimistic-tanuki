import 'reflect-metadata';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { mkdtempSync, cpSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Test } from '@nestjs/testing';
import { ExecutionContext, ValidationPipe } from '@nestjs/common';
import {
  ClientProxyFactory,
  Transport,
  MicroserviceOptions,
} from '@nestjs/microservices';
import type { Server } from 'node:net';
import { MicroserviceExceptionFilter } from '../../gateway/src/filters/microservice-exception.filter';
import { TenantResolverService } from '@optimistic-tanuki/business-security';
import { DataSource } from 'typeorm';
import { PDFDocument } from 'pdf-lib';
import { chromium } from '@playwright/test';
import express from 'express';
import { ServiceTokens } from '@optimistic-tanuki/constants';
import { EnvelopeEncryptionService } from '@optimistic-tanuki/storage';
import { NexusController as Gateway } from '../../gateway/src/controllers/nexus/nexus.controller';
import { AuthGuard } from '../../gateway/src/auth/auth.guard';

import { NexusController } from '../../project-planning/src/app/nexus/nexus.controller';
import { NexusService } from '../../project-planning/src/app/nexus/nexus.service';
import { Project } from '../../project-planning/src/app/entities/project.entity';
import { NexusDrawing } from '../../project-planning/src/app/entities/nexus-drawing.entity';
import { NexusInspectionPhoto } from '../../project-planning/src/app/entities/nexus-inspection-photo.entity';

async function run() {
  const env = process.env;
  const docker = (...args: string[]) =>
    execFileSync('docker', args, { maxBuffer: 32 * 1024 * 1024 });
  assert(
    env.POSTGRES_HOST === '127.0.0.1' &&
      env.POSTGRES_DB === 't04_nexus' &&
      env.CLAMAV_HOST === '127.0.0.1'
  );
  for (const [name, port, expected] of [
    ['t04-db', '5432', env.POSTGRES_PORT],
    ['t04-scan', '3310', env.CLAMAV_PORT],
  ] as const)
    assert.equal(
      docker('port', name, port).toString().trim(),
      '127.0.0.1:' + expected
    );
  env.VAULT_STORAGE_KEK = randomBytes(32).toString('hex');
  const root = resolve('dist/apps/whitebox-project-nexus/browser');
  const cwd = process.cwd();
  process.chdir('apps/project-planning');
  const db: DataSource =
    require('../../project-planning/src/app/staticDatabase').default;
  process.chdir(cwd);
  await db.initialize();
  const dir = mkdtempSync(join(tmpdir(), 'nexus-local-'));
  const photoStoragePath = join(dir, 'original');
  const tenantId = 'chatham-builders-nexus',
    owner = randomUUID(),
    member = randomUUID(),
    other = randomUUID();
  const create = (name: string, user: string, members: string[]) =>
    db.getRepository(Project).save({
      name,
      owner: user,
      members,
      description: 'Synthetic local trial',
      appScope: 'nexus:' + tenantId,
      status: 'active',
      createdBy: user,
      updatedBy: user,
      createdAt: new Date(),
      updatedAt: new Date(),
      startDate: new Date(),
    });
  const { id } = await create('Harbor workshop', owner, [member]),
    second = await create('Warehouse', owner, []),
    hidden = await create('Private site', other, []);
  const planning = new NexusService(db, { photoStoragePath });
  const rpcModule = await Test.createTestingModule({
    controllers: [NexusController],
    providers: [{ provide: NexusService, useValue: planning }],
  }).compile();
  const host = '127.0.0.1';
  const rpc = rpcModule.createNestMicroservice<MicroserviceOptions>({
    transport: Transport.TCP,
    options: { host, port: 0 },
  });
  await rpc.listen();
  const address = rpc.unwrap<Server>().address();
  assert(address && typeof address === 'object' && address.address === host);
  const client = ClientProxyFactory.create({
    transport: Transport.TCP,
    options: { host, port: address.port },
  });
  const module = await Test.createTestingModule({
    controllers: [Gateway],
    providers: [
      {
        provide: TenantResolverService,
        useValue: new TenantResolverService([
          {
            tenantId,
            name: 'Chatham Commercial Builders',
            hostPatterns: [host],
            cnameDomains: [],
          },
        ]),
      },
      { provide: ServiceTokens.PROJECT_PLANNING_SERVICE, useValue: client },
    ],
  })
    .overrideGuard(AuthGuard)
    .useValue({
      canActivate(ctx: ExecutionContext) {
        const req = ctx.switchToHttp().getRequest();
        const profileId = req.headers['x-local-profile'];
        req.user = { profileId };
        return [owner, member, other].includes(profileId);
      },
    })
    .compile();
  const app = module.createNestApplication({ logger: ['error'] });
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new MicroserviceExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    })
  );
  app.use(express.static(root));
  app.use((req, res, next) =>
    req.path === '/' || req.path.startsWith('/projects/')
      ? res.sendFile(join(root, 'index.csr.html'))
      : next()
  );
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const headers = (actor: string) => ({
    'x-local-profile': actor,
    'Content-Type': 'application/json',
  });
  const call = (
    path: string,
    body?: object,
    actor = owner,
    method = body ? 'POST' : 'GET'
  ) =>
    fetch(base + '/api/v1/nexus/projects' + path, {
      method,
      headers: headers(actor),
      body: body ? JSON.stringify(body) : undefined,
    });
  const ok = async (r: Response) => {
    assert(
      r.ok,
      'Unexpected HTTP ' + r.status + ' on ' + new URL(r.url).pathname
    );
    return r.json();
  };
  const path = '/' + id + '/';
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const jobs = await ok(await call('', undefined, member));
    assert.deepEqual(
      jobs.map((j: Project) => j.id),
      [id]
    );
    assert.equal((await call('/' + hidden.id + '/milestones')).status, 404);
    assert.equal((await call(path + 'photos', undefined, other)).status, 404);
    await assert.rejects(
      planning.authorize({
        tenantId: 'another-practice',
        projectId: id,
        profileId: owner,
      })
    );
    const phase = await ok(
      await call(path + 'milestones', {
        phase: 'Slab inspection',
        plannedStart: '2026-12-01',
        plannedEnd: '2026-12-20',
      })
    );
    const patch = { progressPercent: 25, revision: phase.revision };
    assert.equal(
      (
        await call(
          '/' + second.id + '/milestones/' + phase.id,
          patch,
          owner,
          'PATCH'
        )
      ).status,
      404
    );
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      extraHTTPHeaders: { 'x-local-profile': owner },
    });
    page.setDefaultTimeout(5500);
    page.on('pageerror', (e) =>
      console.log('Problem', e.message.slice(0, 110))
    );
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === base ? r.continue() : r.abort()
    );
    const open = async (name: string) => {
      await page.goto(base);
      await page
        .locator('otui-card')
        .filter({ hasText: 'Harbor workshop' })
        .getByRole('button', { name, exact: true })
        .click();
    };
    await open('Schedule and history');
    const checkWidth = async () =>
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        ),
        'Horizontal overflow on ' + new URL(page.url()).pathname
      );
    const progress = page.getByLabel('Progress (%) for Slab inspection');
    await progress.fill('50');
    await checkWidth();
    const save = page.getByRole('button', { name: 'Save progress' });
    await page.context().setOffline(true);
    await save.click();
    await page.getByText(/Offline. Keep/).waitFor();
    await ok(
      await call(path + 'milestones/' + phase.id, patch, member, 'PATCH')
    );
    await page.context().setOffline(false);
    await save.click();
    await page.getByText(/Schedule changed/).waitFor();
    await page.getByRole('button', { name: 'Reload latest schedule' }).click();
    await page.getByText(/in_progress · 25%/).waitFor();
    await progress.fill('100');
    await save.click();
    await page.getByText(/completed · 100%/).waitFor();
    console.log(
      'Verified discovery, project isolation and offline conflict recovery'
    );
    await open('Drawings');
    const drawingFiles: Buffer[] = [];
    await page.getByLabel('Drawing title').fill('Footing plan');
    for (const version of ['A', 'B']) {
      const doc = await PDFDocument.create();
      doc.addPage().drawText('Synthetic footing plan ' + version);
      const buffer = Buffer.from(await doc.save());
      drawingFiles.push(buffer);
      await page.getByLabel('Revision', { exact: true }).fill(version);
      await page.locator('input[type=file]').setInputFiles({
        name: version + '.pdf',
        mimeType: 'application/pdf',
        buffer,
      });
      await page.getByRole('button', { name: 'Record revision' }).click();
      await page.locator('td').getByText(version, { exact: true }).waitFor();
    }
    assert.equal(
      (
        await call(path + 'drawings', {
          title: 'Footing plan',
          version: 'A',
          fileBase64: drawingFiles[0].toString('base64'),
        })
      ).status,
      409
    );
    await checkWidth();
    await open('Inspection photos');
    const photo = Buffer.from(
      await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 200;
        c.height = 100;
        c.getContext('2d')!.fillText('Synthetic inspection', 5, 30);
        return c.toDataURL().split(',')[1];
      }),
      'base64'
    );
    await page.locator('input[type=file]').setInputFiles({
      name: 'slab.png',
      mimeType: 'image/png',
      buffer: photo,
    });
    await page.getByRole('button', { name: 'Seal photo' }).click();
    await page.getByText(/Sealed slab.png/).waitFor();
    await page.reload();
    await page.locator('.photo-name').getByText('slab.png').waitFor();
    assert.equal(
      (
        await call(path + 'photos', {
          projectId: id,
          fileName: 'again.png',
          mimeType: 'image/png',
          fileBase64: photo.toString('base64'),
        })
      ).status,
      409
    );
    console.log(
      'Verified two drawing revisions, inspection reload and duplicate denials'
    );
    await checkWidth();
    await open('Change orders');
    for (const [label, value] of [
      ['Title', 'Ramp extension'],
      ['Description', 'Extend the accessible ramp'],
      ['Amount (USD)', '120.50'],
      ['Owner name', 'Test Owner'],
      ['Contractor name', 'Test Contractor'],
    ])
      await page.getByLabel(label, { exact: true }).fill(value);
    let offset = 0;
    for (const pad of await page.locator('canvas').all()) {
      offset += 10;
      await pad.scrollIntoViewIfNeeded();
      const b = (await pad.boundingBox())!;
      await page.mouse.move(b.x + 12, b.y + 32);
      await page.mouse.down();
      await page.mouse.move(b.x + 85, b.y + 62 + offset, { steps: 8 });
      await page.mouse.move(b.x + 135, b.y + 19, { steps: 6 });
      await page.mouse.up();
    }
    await checkWidth();
    const request = page.waitForRequest(
      (r) => r.url().endsWith('/change-orders') && r.method() === 'POST'
    );
    await page.getByRole('button', { name: 'Submit for approval' }).click();
    const submission = (await request).postDataJSON();
    await page.getByText('Ramp extension', { exact: true }).waitFor();
    assert.equal((await call(path + 'change-orders', submission)).status, 409);
    assert.equal(
      (
        await call(path + 'change-orders', {
          ...submission,
          title: 'Different order',
        })
      ).status,
      409
    );
    const [order] = await ok(await call(path + 'change-orders'));
    assert.equal(order.amountCents, 12050);
    assert(!JSON.stringify(order).includes('signaturePng'));
    const suffix = 'change-orders/' + order.id;
    const approve = { transition: 'approved' };
    assert.equal(
      (await call('/' + second.id + '/' + suffix + '/transition', approve))
        .status,
      404
    );
    assert.equal(
      (await call(path + suffix + '/transition', approve, member)).status,
      404
    );
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await page.getByRole('button', { name: 'Signed PDF' }).waitFor();
    assert.equal(
      (await call(path + suffix + '/transition', approve)).status,
      409
    );
    assert.equal(
      (await call('/' + second.id + '/' + suffix + '/document')).status,
      404
    );
    const pdf = Buffer.from(
      await (await call(path + suffix + '/document')).arrayBuffer()
    );
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Signed PDF' }).click();
    assert(readFileSync(await (await download).path()).equals(pdf));
    await db.getRepository(Project).update(id, { members: [] });
    assert.equal((await call(path + 'history', undefined, member)).status, 404);
    assert.equal((await call(path + 'photos', undefined, member)).status, 404);
    const events = await ok(await call(path + 'history'));
    assert.equal(events.length, 8);
    assert(events.some((e: { profileId: string }) => e.profileId === member));
    console.log(
      'Verified canvas signatures, owner approval, PDF, project scope, replay and actor history'
    );
    const backup = docker(
      'exec',
      't04-db',
      'pg_dump',
      '-U',
      'postgres',
      '--no-owner',
      '--no-privileges',
      't04_nexus'
    );
    const name = 'restore_' + randomBytes(8).toString('hex');
    docker('exec', 't04-db', 'createdb', '-U', 'postgres', name);
    execFileSync(
      'docker',
      [
        'exec',
        '-i',
        't04-db',
        'psql',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        name,
      ],
      { input: backup }
    );
    const copy = join(dir, 'copy');
    cpSync(photoStoragePath, copy, { recursive: true });
    const restored = await new DataSource({
      ...db.options,
      database: name,
    } as typeof db.options).initialize();
    try {
      const recovery = new NexusService(restored, { photoStoragePath: copy });
      const access = { tenantId, profileId: owner, projectId: id };
      assert.equal((await recovery.history(access)).length, 8);
      assert.equal(
        (await recovery.getChangeOrderDocument(tenantId, order.id, access))
          .fileBase64,
        pdf.toString('base64')
      );
      const originals = [...drawingFiles, photo];
      const files = [
        ...(await restored
          .getRepository(NexusDrawing)
          .findBy({ tenantId, projectId: id })),
        ...(await restored
          .getRepository(NexusInspectionPhoto)
          .findBy({ tenantId, projectId: id })),
      ];
      assert.equal(files.length, 3);
      for (const file of files) {
        const encrypted = readFileSync(join(copy, file.storageKey));
        const service = new EnvelopeEncryptionService();
        assert.equal(service.readAssociatedData(encrypted), file.storageKey);
        const plain = service.decrypt(encrypted);
        assert(originals.some((o) => o.equals(plain)));
        assert.equal(
          createHash('sha256').update(plain).digest('hex'),
          file.sha256
        );
        encrypted[encrypted.length - 1] ^= 1;
        assert.throws(() => service.decrypt(encrypted));
      }
      console.log(
        'Verified separate database and storage restore, hashes and tamper refusal'
      );
    } finally {
      await restored.destroy();
    }
  } finally {
    await browser.close();
    await app.close();
    client.close();
    await rpc.close();
    await db.destroy();
    rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((e) => {
  console.error(
    'Failed trial',
    e.name,
    e.message?.split('\n')[0].slice(0, 170),
    e.stack
      ?.split('\n')
      .find((s: string) => s.includes('run.ts:'))
      ?.slice(-90)
  );
  process.exit(1);
});
