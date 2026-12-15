import 'reflect-metadata';
import assert = require('node:assert/strict');
import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import express = require('express');
import { Test } from '@nestjs/testing';
import { ExecutionContext, Logger, ValidationPipe } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { defer } from 'rxjs';
import { chromium } from '@playwright/test';
import * as commands from '@optimistic-tanuki/constants';
import {
  TimeLockedOtpService,
  TypeOrmOtpChallengeStore,
  TenantResolverService,
} from '@optimistic-tanuki/business-security';
import { VaultController } from '../../gateway/src/controllers/vault/vault.controller';
import { VaultTokenService as GatewayTokens } from '../../gateway/src/security/vault-token.service';
import { VaultTenantResolver } from '../../gateway/src/security/vault-tenant-resolver.service';
import { AuthGuard } from '../../gateway/src/auth/auth.guard';
import { PermissionsGuard } from '../../gateway/src/guards/permissions.guard';
import { VaultEscrowService } from '../../finance/src/app/services/vault-escrow.service';
import { VaultTokenService } from '../../finance/src/app/services/vault-token.service';
import financeConfig from '../../finance/src/app/staticDatabase';
import audit from '../../compliance-audit/src/app/staticDatabase';
import { VaultDocumentService } from '../../compliance-audit/src/app/vault-document.service';
import { AuditLedgerService } from '../../compliance-audit/src/app/audit-ledger.service';
import { DataSource } from 'typeorm';

async function trial() {
  const env = process.env;
  assert(
    env.POSTGRES_DB === 't03_vault' &&
      env.POSTGRES_HOST === '127.0.0.1' &&
      env.POSTGRES_PORT &&
      env.CLAMAV_HOST === '127.0.0.1' &&
      env.CLAMAV_PORT,
    'Dedicated loopback scanner and t03_vault database required'
  );
  const docker = (...args: string[]) =>
    execFileSync('docker', args, { maxBuffer: 32 * 1024 * 1024 });
  assert.equal(
    docker('port', 't03-local', '5432').toString().trim(),
    '127.0.0.1:' + env.POSTGRES_PORT
  );
  for (const key of [
    'VAULT_TOKEN_SECRET',
    'VAULT_ENCRYPTION_SECRET',
    'VAULT_DOCUMENT_KEY',
  ])
    env[key] = randomBytes(32).toString('hex');
  Logger.overrideLogger(false);
  const finance = new DataSource({ ...financeConfig.options, logging: false });
  await finance.initialize();
  await audit.initialize();
  const tenantId = 'coastal-title-shield',
    id = randomUUID(),
    customer = randomUUID(),
    staff = randomUUID(),
    other = randomUUID(),
    outside = randomUUID();
  const tokens = new VaultTokenService(finance);
  const otp = new TimeLockedOtpService(new TypeOrmOtpChallengeStore(finance), {
    dispatchOtp: async () => {
      throw Error('Unexpected SMS');
    },
  });
  const documents = new VaultDocumentService(audit),
    ledger = new AuditLedgerService(audit);
  // In-process transports use the same service methods and RPC error shape.
  const compliance = {
    send: (pattern: string, p: any) =>
      defer(async () => {
        switch (pattern) {
          case commands.VAULT_APPEND_AUDIT_EVENT:
            return ledger.append(p);
          case commands.VAULT_INGEST_DOCUMENT:
            return documents.ingest(p);
          case commands.VAULT_READ_ORIGINAL:
            return documents.original(p.tenantId, p.documentId);
          case commands.VAULT_GET_WISP_AUDIT:
            return ledger.wispReport(p.tenantId);
          case commands.VAULT_EXPORT_WISP_AUDIT:
            return ledger.exportWispAudit(p.tenantId, p.format);
          default:
            throw Error('Unknown audit command');
        }
      }),
  };
  const escrow = new VaultEscrowService(otp, compliance as never, finance);
  const client = {
    send: (pattern: any, p: any) =>
      defer(async () => {
        try {
          if (pattern.cmd === commands.FinanceTenantCommands.GET_CURRENT_TENANT)
            return { id: p.userId === staff ? tenantId : 'savannah-tax-vault' };
          switch (pattern) {
            case commands.VAULT_ISSUE_TOKEN:
              return { token: await tokens.issue(p) };
            case commands.VAULT_VALIDATE_TOKEN:
              return await tokens.validate(p);
            case commands.VAULT_CONSUME_TOKEN:
              return await tokens.consume(p);
            case commands.VAULT_REVOKE_TOKEN:
              return await tokens.revoke(p.token, p.expectedTenantId);
            case commands.VAULT_REGISTER_ESCROW:
              return await escrow.registerEscrowRecord(p);
            case commands.VAULT_VERIFY_ESCROW_OTP:
              return await escrow.verifyAndRevealWire(p);
            default:
              throw Error('Unknown finance command');
          }
        } catch (error) {
          if (error instanceof RpcException) throw error.getError();
          throw error;
        }
      }),
  };
  const tenant = new TenantResolverService([
    {
      tenantId,
      name: 'Coastal Title & Escrow Group',
      hostPatterns: ['127.0.0.1'],
      cnameDomains: [],
    },
  ]);
  const module = await Test.createTestingModule({
    controllers: [VaultController],
    providers: [
      { provide: commands.ServiceTokens.FINANCE_SERVICE, useValue: client },
      {
        provide: commands.ServiceTokens.COMPLIANCE_AUDIT_SERVICE,
        useValue: compliance,
      },
      {
        provide: commands.ServiceTokens.AI_ORCHESTRATION_SERVICE,
        useValue: {},
      },
      { provide: TimeLockedOtpService, useValue: otp },
      { provide: TenantResolverService, useValue: tenant },
      GatewayTokens,
      VaultTenantResolver,
    ],
  })
    .overrideGuard(AuthGuard)
    .useValue({
      canActivate(ctx: ExecutionContext) {
        const req = ctx.switchToHttp().getRequest(),
          userId = req.headers['x-trial'];
        if (![staff, customer, other, outside].includes(userId)) return false;
        req.user = { userId, profileId: userId };
        return true;
      },
    })
    .overrideGuard(PermissionsGuard)
    .useValue({
      canActivate: (ctx: ExecutionContext) =>
        [staff, outside].includes(ctx.switchToHttp().getRequest().user.userId),
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    })
  );
  const root = resolve('dist/apps/whitebox-practice-vault/browser');
  app.use(['/drop', '/escrow-verify', '/admin/compliance'], (_req, res) =>
    res.sendFile(resolve(root, 'index.csr.html'))
  );
  app.use(express.static(root));
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const call = (path: string, body?: object, actor = staff) =>
    fetch(base + '/api/v1/vault/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'x-trial': actor },
      body: body ? JSON.stringify(body) : undefined,
    });
  const ok = async (r: Response) => {
    assert(
      r.ok,
      'Unexpected HTTP ' + r.status + ' on ' + new URL(r.url).pathname
    );
    return r.json();
  };
  const issue = async (purpose = 'document-drop', expiresInSeconds = 600) =>
    (
      await ok(
        await call('tokens/issue', {
          recipientUserId: customer,
          purpose,
          documentId: id,
          expiresInSeconds,
        })
      )
    ).token;
  const bytes = Buffer.from('Synthetic closing statement ' + id);
  const upload = (token: string, actor = customer, data = bytes) =>
    call(
      'drop',
      {
        token,
        fileName: 'closing.txt',
        mimeType: 'text/plain',
        fileSizeBytes: data.length,
        fileBase64: data.toString('base64'),
      },
      actor
    );
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const expired = await issue('document-drop', 1);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const revoked = await issue();
    assert.equal(
      (await call('tokens/revoke', { token: revoked }, outside)).status,
      403
    );
    await ok(await call('tokens/revoke', { token: revoked }));
    assert.equal((await upload(revoked)).status, 403);
    const token = await issue();
    assert.equal((await upload(token, other)).status, 403);
    // Standard non-executable EICAR antivirus test file.
    const testFile = Buffer.from(
      'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'
    );
    const infected = await upload(token, customer, testFile);
    assert(
      !infected.ok && (await infected.text()).includes('Malware detected'),
      'Scanner did not reject antivirus test file'
    );
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      extraHTTPHeaders: { 'x-trial': customer },
    });
    page.setDefaultTimeout(6000);
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === base ? r.continue() : r.abort()
    );
    await page.goto(base + '/drop/' + token);
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: id + '.txt',
        mimeType: 'text/plain',
        buffer: bytes,
      });
    await page.getByText('Document sealed and audited').waitFor();
    assert.equal((await upload(token)).status, 401);
    assert.equal((await upload(expired)).status, 401);
    const holdPath = 'documents/' + id + '/holds';
    for (const actor of [customer, outside])
      assert.equal((await call(holdPath, {}, actor)).status, 403);
    const hold = await ok(await call(holdPath, {}));
    assert(hold.recordId && hold.documentId === id);
    const intake = (await ledger.wispReport(tenantId)).records.find(
      (row) =>
        row.documentId === id && row.action === 'PRACTICE_VAULT_DOCUMENT_UPLOAD'
    );
    assert(
      intake?.antivirusStatus === 'clean' && intake.wispCompliant === false
    );

    assert(
      (await upload(await issue(), customer, Buffer.from('replacement')))
        .status >= 400
    );
    const path = 'documents/' + id + '/original';
    for (const actor of [customer, outside])
      assert.equal((await call(path, undefined, actor)).status, 403);
    const downloaded = await call(path);
    assert.equal(downloaded.status, 200);
    assert(Buffer.from(await downloaded.arrayBuffer()).equals(bytes));
    console.log(
      'Verified clean and rejected scans, assigned recipient, expiration, revocation, replay, preservation and staff retrieval'
    );
    await page.setExtraHTTPHeaders({ 'x-trial': staff });
    await page.goto(base + '/admin/compliance');
    const download = page.waitForEvent('download');
    await page
      .getByRole('button', { name: 'Download original ' + id + '.txt' })
      .click();
    const file = await download;
    assert.equal(file.suggestedFilename(), id + '.txt');
    assert(
      (await import('node:fs')).readFileSync(await file.path()).equals(bytes)
    );
    console.log('Verified staff browser download from ledger');
    await page.setExtraHTTPHeaders({ 'x-trial': customer });
    const wire = {
      token: id,
      beneficiary: 'Synthetic escrow',
      bankName: 'Trial only',
      accountNumber: '0000000000',
      routingNumber: '000000000',
      reference: 'Trial',
    };
    const enrollment = await ok(await call('escrow/register', wire));
    assert.equal(
      (await call('escrow/register', { ...wire, accountNumber: 'changed' }))
        .status,
      409
    );
    const secret = new URL(enrollment.enrollmentUri).searchParams.get(
      'secret'
    )!;
    const wireToken = await issue('escrow-wire');
    const code = otp.rfc6238TotpForCounter(
      secret,
      Math.floor(Date.now() / 30000)
    );
    const verify = (t: string, c: string, actor = customer) =>
      call('escrow-verify', { token: t, otpCode: c }, actor);
    assert.equal((await verify(wireToken, code, other)).status, 403);
    assert.equal(
      (
        await verify(
          wireToken,
          String((Number(code) + 1) % 1000000).padStart(6, '0')
        )
      ).status,
      401
    );
    await page.goto(base + '/escrow-verify/' + wireToken);
    await page.getByLabel('Enter 6-digit rolling code').fill(code);
    await page.getByRole('button', { name: 'Decrypt wire details' }).click();
    await page.locator('.wire-revealed-card').waitFor();
    assert(
      (await page.locator('.wire-revealed-card').innerText()).includes(
        wire.accountNumber
      )
    );
    await page.getByRole('button', { name: 'Re-encrypt instructions' }).click();
    await page.locator('.wire-revealed-card').waitFor({ state: 'detached' });
    assert.equal((await verify(wireToken, code)).status, 401);
    assert.equal((await verify(await issue('escrow-wire'), code)).status, 401);
    const exported = await call('compliance/wisp/export?format=json');
    assert.equal(exported.status, 200);
    const report = await exported.text();
    for (const item of [
      'PRACTICE_VAULT_DOCUMENT_UPLOAD',
      'PRACTICE_VAULT_DOCUMENT_DOWNLOAD',
      'ESCROW_REGISTERED',
      'ESCROW_WIRE_REVEALED',
      'PRACTICE_VAULT_HOLD_RECORDED',
      hold.recordId,
    ])
      assert(report.includes(item));
    assert(
      !report.includes(secret) &&
        !report.includes(token) &&
        !report.includes(bytes.toString())
    );
    assert((await ledger.verify(tenantId)).valid);
    console.log(
      'Verified wire amendment denial, authenticator reveal and relock, replay refusal and audit chain export'
    );
    const recoveryId = randomUUID();
    const recoveryEnrollment = await ok(
      await call('escrow/register', { ...wire, token: recoveryId })
    );
    const recoverySecret = new URL(
      recoveryEnrollment.enrollmentUri
    ).searchParams.get('secret')!;
    const backup = docker(
      'exec',
      't03-local',
      'pg_dump',
      '-U',
      'postgres',
      '-d',
      't03_vault',
      '--no-owner',
      '--no-privileges'
    );
    assert(
      !backup.includes(bytes) &&
        !backup.includes(Buffer.from(bytes.toString('base64'))) &&
        !backup.includes(Buffer.from(secret)) &&
        !backup.includes(Buffer.from(recoverySecret))
    );
    const name = 'restore_' + randomUUID().replace(/-/g, '');
    docker('exec', 't03-local', 'createdb', '-U', 'postgres', name);
    execFileSync(
      'docker',
      [
        'exec',
        '-i',
        't03-local',
        'psql',
        '-q',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        '-d',
        name,
      ],
      { input: backup }
    );
    const restored = await new DataSource({
      ...audit.options,
      database: name,
    } as typeof audit.options).initialize();
    try {
      const archive = new VaultDocumentService(restored);
      assert(
        (await archive.original(tenantId, id))?.fileBase64 ===
          bytes.toString('base64')
      );
      assert((await new AuditLedgerService(restored).verify(tenantId)).valid);
      const restoredReport = await new AuditLedgerService(
        restored
      ).exportWispAudit(tenantId, 'json');
      assert(restoredReport.content.includes(hold.recordId));
      const restoredFinance = await new DataSource({
        ...finance.options,
        database: name,
      } as typeof finance.options).initialize();
      try {
        const recoveredOtp = new TimeLockedOtpService(
          new TypeOrmOtpChallengeStore(restoredFinance),
          {
            dispatchOtp: async () => {
              throw Error('Unexpected SMS');
            },
          }
        );
        const recovered = new VaultEscrowService(
          recoveredOtp,
          {
            send: (
              _pattern: string,
              p: Parameters<AuditLedgerService['append']>[0]
            ) => defer(() => new AuditLedgerService(restored).append(p)),
          } as never,
          restoredFinance
        );
        const recoveredWire = await recovered.verifyAndRevealWire({
          tenantId,
          token: recoveryId,
          otpCode: recoveredOtp.rfc6238TotpForCounter(
            recoverySecret,
            Math.floor(Date.now() / 30000)
          ),
        });
        assert.equal(recoveredWire.accountNumber, wire.accountNumber);
        assert.equal(recoveredWire.routingNumber, wire.routingNumber);
      } finally {
        await restoredFinance.destroy();
      }
      env.VAULT_DOCUMENT_KEY = randomBytes(32).toString('hex');
      await assert.rejects(archive.original(tenantId, id), /authenticated/);
      console.log(
        'Verified separate database restore, audit chain, wire details, document byte equality and wrong-key refusal'
      );
    } finally {
      await restored.destroy();
    }
  } finally {
    await browser.close();
    await app.close();
    await finance.destroy();
    await audit.destroy();
  }
}
trial().catch((e) => {
  console.error(
    'Coastal trial failed',
    e.name,
    typeof e.actual === 'number' ? e.actual : '',
    e.message
      ?.split('\n')[0]
      .replace(/([\w-]{60,})/g, '[redacted]')
      .slice(0, 140),
    e.stack
      ?.split('\n')
      .find((s: string) => s.includes('run.ts:'))
      ?.slice(-95)
  );
  process.exit(1);
});
