import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { bankEnabled, openToken, sealToken } from './bank-token';
import { PlaidBankProviderService } from './plaid-bank-provider.service';
import { BankConnectionService } from './bank-connection.service';
import { AccountService } from './account.service';
import { TransactionService } from './transaction.service';
import source from '../staticDatabase';
import {
  Account,
  BankConnection,
  LinkedBankAccount,
  Transaction,
  FinanceTenant,
} from '../../entities';

jest.mock('isomorphic-dompurify', () => ({
  __esModule: true,
  default: { sanitize: (value: string) => value },
}));
const original = process.env;
beforeEach(() => {
  process.env = {
    ...original,
    PLAID_ENV: 'sandbox',
    PLAID_CLIENT_ID: 'fixture',
    PLAID_SECRET: 'fixture',
    FINANCE_BANKING_MODE: 'sandbox',
    FINANCE_BANK_ACTIVE_KEY: 'A',
    FINANCE_BANK_KEY_A: 'ab'.repeat(32),
  };
});
afterEach(() => {
  process.env = original;
  jest.restoreAllMocks();
});

it('authenticates owner and item, supports key rotation and rejects unsealed credentials', () => {
  const owner = { itemId: 'item', tenantId: 't', profileId: 'p', userId: 'u' };
  const first = sealToken('private-bank-token', owner);
  expect(first).not.toContain('private-bank-token');
  expect(sealToken('private-bank-token', owner)).not.toBe(first);
  process.env.FINANCE_BANK_KEY_B = 'de'.repeat(32);
  process.env.FINANCE_BANK_ACTIVE_KEY = 'B';
  expect(openToken(first, owner)).toBe('private-bank-token');
  expect(sealToken(openToken(first, owner), owner)).toMatch(/^v1\.B\./);
  for (const changed of [
    { itemId: 'other' },
    { profileId: 'other' },
    { tenantId: 'other' },
    { appScope: 'other' },
  ]) {
    expect(() => openToken(first, { ...owner, ...changed })).toThrow();
  }
  expect(() => openToken('plaintext', owner)).toThrow();
  delete process.env.FINANCE_BANKING_MODE;
  expect(bankEnabled()).toBe(false);
  expect(() => openToken(first, owner)).toThrow('disabled');
});

it('checks Plaid signatures, freshness, algorithm, and the original webhook bytes', async () => {
  const provider = new PlaidBankProviderService();
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });
  const key = {
    ...publicKey.export({ format: 'jwk' }),
    alg: 'ES256',
    kid: 'fixture',
    expired_at: null,
  };
  jest
    .spyOn(global, 'fetch')
    .mockResolvedValue({ ok: true, json: async () => ({ key }) } as Response);
  const raw = '{ "item_id": "item" }';
  const encode = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj)).toString('base64url');
  const jwt = (age: number, alg = 'ES256') => {
    const data =
      encode({ alg, kid: key.kid }) +
      '.' +
      encode({
        iat: Math.floor(Date.now() / 1000) - age,
        request_body_sha256: createHash('sha256').update(raw).digest('hex'),
      });
    return (
      data +
      '.' +
      sign('sha256', Buffer.from(data), {
        key: privateKey,
        dsaEncoding: 'ieee-p1363',
      }).toString('base64url')
    );
  };
  await expect(provider.verifyWebhook(raw, jwt(0))).resolves.toEqual({
    item_id: 'item',
  });
  for (const invalid of [
    jwt(301),
    jwt(-120),
    jwt(0, 'none'),
    jwt(0).slice(0, -8) + 'aaaaaaaa',
  ]) {
    await expect(provider.verifyWebhook(raw, invalid)).rejects.toThrow();
  }
  await expect(provider.verifyWebhook(raw + ' ', jwt(0))).rejects.toThrow();
});

const dbTest = process.env.RUN_FINANCE_CURRENCY_DB === 'true' ? it : it.skip;
dbTest(
  'reconciles backfill, business scope, failure rollback, reconnect and remote removal',
  async () => {
    await source.initialize();
    const tenants = source.getRepository(FinanceTenant);
    const tenant = await tenants.save(
      tenants.create({ name: 'Sandbox test', profileId: 'owner' })
    );
    const scope = {
      tenantId: tenant.id,
      appScope: 'finance',
      profileId: 'owner',
      userId: 'u',
    };
    const connections = source.getRepository(BankConnection);
    const links = source.getRepository(LinkedBankAccount);
    const accounts = source.getRepository(Account);
    const rows = source.getRepository(Transaction);
    const accountService = new AccountService(accounts);
    const snapshot = {
      providerAccountId: 'acct',
      name: 'Checking',
      currency: 'EUR',
      balance: 100,
      type: 'depository',
    };
    const entry = {
      providerAccountId: 'acct',
      externalTransactionId: 'history',
      type: 'debit',
      amount: 25,
      transactionDate: new Date(),
      category: 'Food',
      description: 'Past',
      pending: false,
    };
    const provider = {
      exchangePublicToken: jest.fn().mockResolvedValue({
        itemId: 'item',
        accessToken: 'private-fixture',
        accounts: [snapshot],
      }),
      getAccounts: jest.fn().mockResolvedValue([snapshot]),
      syncTransactions: jest.fn().mockResolvedValue({
        transactions: [entry],
        nextCursor: 'first',
        removedIds: [],
      }),
      createLinkToken: jest.fn(),
      removeItem: jest.fn(),
      verifyWebhook: jest.fn(),
    };
    const assertTenantAccess = jest.fn();
    const service = new BankConnectionService(
      connections,
      { assertTenantAccess } as never,
      accountService,
      new TransactionService(rows, accountService),
      provider as never
    );
    try {
      const created = await service.exchangePublicToken({
        ...scope,
        workspace: 'business',
        provider: 'plaid',
        publicToken: 'fixture',
      } as never);
      expect(created.status).toBe('healthy');
      expect(JSON.stringify(created)).not.toContain('private-fixture');
      const id = created.id;
      const read = () => connections.findOneByOrFail({ id });
      expect((await read()).accessToken).toMatch(/^v1\.A\./);
      expect((await read()).lastCursor).toBe('first');
      expect((await accounts.findOneByOrFail(scope)).balance).toBe('100.00');
      const entryRow = await rows.findOneByOrFail(scope);
      expect(entryRow.workspace).toBe('business');
      await expect(
        accountService.updateBalance(entryRow.accountId, 100, scope)
      ).rejects.toThrow('read-only');
      await expect(
        accountService.update(entryRow.accountId, { balance: 400 }, scope)
      ).rejects.toThrow('read-only');
      const ledger = new TransactionService(rows, accountService);
      await expect(ledger.remove(entryRow.id, scope)).rejects.toThrow(
        'read-only'
      );
      await expect(
        ledger.update(entryRow.id, { amount: 33 }, scope)
      ).rejects.toThrow('read-only');
      provider.syncTransactions.mockResolvedValueOnce({
        transactions: [{ ...entry, externalTransactionId: 'late' }],
        nextCursor: 'failed',
        removedIds: [],
      });
      provider.getAccounts.mockResolvedValueOnce([
        { ...snapshot, balance: 10.001 },
      ]);
      await expect(service.syncConnection(id, scope, [])).rejects.toThrow(
        'Bank sync failed'
      );
      expect((await read()).lastCursor).toBe('first');
      expect(await rows.countBy(scope)).toBe(1);
      expect((await accounts.findOneByOrFail(scope)).balance).toBe('100.00');
      provider.verifyWebhook.mockResolvedValue({
        webhook_type: 'TRANSACTIONS',
        webhook_code: 'SYNC_UPDATES_AVAILABLE',
        item_id: 'item',
      });
      provider.syncTransactions.mockResolvedValueOnce({
        transactions: [{ ...entry, externalTransactionId: 'late' }],
        nextCursor: 'second',
        removedIds: [],
      });
      assertTenantAccess.mockRejectedValueOnce(new Error('Revoked'));
      await expect(
        service.processWebhook({ raw: '{}', signature: 'fixture' })
      ).rejects.toThrow('Revoked');
      expect((await read()).lastCursor).toBe('first');
      await service.processWebhook({ raw: '{}', signature: 'fixture' });
      expect((await read()).lastCursor).toBe('second');
      expect(await rows.countBy(scope)).toBe(2);
      expect((await accounts.findOneByOrFail(scope)).balance).toBe('100.00');
      await service.createLinkToken({
        ...scope,
        provider: 'plaid',
        connectionId: id,
      });
      expect(provider.createLinkToken).toHaveBeenCalledWith(
        expect.anything(),
        'private-fixture'
      );
      provider.removeItem.mockRejectedValueOnce(new Error('offline'));
      await expect(service.disconnectConnection(id, scope)).rejects.toThrow();
      expect((await read()).isActive).toBe(true);
      await service.disconnectConnection(id, scope);
      expect(provider.removeItem).toHaveBeenCalledWith('private-fixture');
      expect(await read()).toMatchObject({
        accessToken: '',
        isActive: false,
        lastCursor: null,
      });
    } finally {
      for (const c of await connections.findBy(scope))
        await links.delete({ connectionId: c.id });
      await rows.delete(scope);
      await accounts.delete(scope);
      await connections.delete(scope);
      await tenants.delete(tenant.id);
      await source.destroy();
    }
  },
  30000
);
