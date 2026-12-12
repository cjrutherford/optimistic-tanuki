jest.mock('isomorphic-dompurify', () => ({
  __esModule: true,
  default: { sanitize: (value: string) => value },
}));
import source from '../staticDatabase';
import { FinanceSummaryService } from './finance-summary.service';
import { AccountService } from './account.service';
import { TransactionService } from './transaction.service';
import { BudgetService } from './budget.service';
import { InventoryItemService } from './inventory-item.service';
import { RecurringItemService } from './recurring-item.service';
import { FinanceTenantService } from './finance-tenant.service';
import { Account } from '../../entities/account.entity';
import { Transaction } from '../../entities/transaction.entity';
import { Budget } from '../../entities/budget.entity';
import { InventoryItem } from '../../entities/inventory-item.entity';
import { RecurringItem } from '../../entities/recurring-item.entity';
import { FinanceTenant } from '../../entities/finance-tenant.entity';

const suite =
  process.env.RUN_FINANCE_CURRENCY_DB === 'true' ? describe : describe.skip;
suite('currency accounting on migrated Postgres', () => {
  it('reads persisted currencies separately and preserves profile-private scope', async () => {
    await source.initialize();
    const runner = source.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const m = runner.manager;
      const tenant = await m.save(
        FinanceTenant,
        m.create(FinanceTenant, {
          name: 'currency DB fixture',
          profileId: 'owner',
        })
      );
      const scope = {
        tenantId: tenant.id,
        userId: 'owner',
        profileId: 'owner',
        appScope: 'finance',
      };
      const accountRepo = m.getRepository(Account);
      const usd = await accountRepo.save(
        accountRepo.create({
          ...scope,
          name: 'USD',
          type: 'bank',
          currency: 'USD',
          balance: 100.1,
          workspace: 'personal',
        })
      );
      const eur = await accountRepo.save(
        accountRepo.create({
          ...scope,
          name: 'EUR',
          type: 'bank',
          currency: 'EUR',
          balance: 200.2,
          workspace: 'personal',
        })
      );
      await accountRepo.save(
        accountRepo.create({
          ...scope,
          userId: 'foreign',
          profileId: 'foreign',
          name: 'private',
          type: 'bank',
          currency: 'USD',
          balance: 99999,
          workspace: 'personal',
        })
      );
      const tr = m.getRepository(Transaction);
      for (const [accountId, amount] of [
        [usd.id, 5.1],
        [eur.id, 90],
      ] as const)
        await tr.save(
          tr.create({
            ...scope,
            accountId,
            amount,
            type: 'debit',
            category: 'food',
            workspace: 'personal',
            transactionDate: new Date('2026-12-15'),
          })
        );
      const budgets = m.getRepository(Budget);
      await budgets.save(
        budgets.create({
          ...scope,
          name: 'USD food',
          category: 'food',
          currency: 'USD',
          limit: 100,
          period: 'monthly',
          startDate: new Date('2026-12-01'),
          endDate: new Date('2026-12-31'),
          workspace: 'personal',
        })
      );
      const inventory = m.getRepository(InventoryItem);
      await inventory.save(
        inventory.create({
          ...scope,
          name: 'EUR asset',
          category: 'equipment',
          quantity: 1,
          unitValue: 30.3,
          totalValue: 30.3,
          currency: 'EUR',
          workspace: 'personal',
        })
      );
      const accounts = new AccountService(accountRepo);
      const service = new FinanceSummaryService(
        accounts,
        new TransactionService(tr, accounts),
        new BudgetService(budgets),
        new InventoryItemService(inventory),
        new RecurringItemService(m.getRepository(RecurringItem)),
        {} as FinanceTenantService
      );
      const result = await service.getWorkspaceSummary(scope, 'personal');
      expect(result.metrics.accountCount).toBe(2);
      expect(result.metrics.totalBalance).toBeNull();
      expect(result.metrics.budgetsAtRiskCount).toBe(0);
      expect(result.currencyTotals).toEqual([
        expect.objectContaining({
          currency: 'EUR',
          netWorth: 230.5,
          recordedSpending: 90,
        }),
        expect.objectContaining({
          currency: 'USD',
          netWorth: 100.1,
          recordedSpending: 5.1,
        }),
      ]);
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
      await source.destroy();
    }
  }, 30000);
  it('preserves concurrent decimal balance deltas without permitting a foreign profile update', async () => {
    await source.initialize();
    const runner = source.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const m = runner.manager;
      const tenant = await m.save(
        FinanceTenant,
        m.create(FinanceTenant, { name: 'atomic fixture', profileId: 'owner' })
      );
      const scope = {
        tenantId: tenant.id,
        userId: 'owner',
        profileId: 'owner',
        appScope: 'finance',
      };
      const repo = m.getRepository(Account);
      const account = await repo.save(
        repo.create({
          ...scope,
          name: 'Balance',
          type: 'bank',
          currency: 'USD',
          balance: 0,
          workspace: 'personal',
        })
      );
      const service = new AccountService(repo);
      await Promise.all(
        [0.1, 0.2, 0.3].map((delta) =>
          service.updateBalance(account.id, delta, scope)
        )
      );
      expect((await repo.findOneByOrFail({ id: account.id })).balance).toBe(
        '0.60'
      );
      await expect(
        service.updateBalance(account.id, 99, {
          ...scope,
          profileId: 'foreign',
        })
      ).rejects.toThrow('not found');
      await expect(
        service.updateBalance(account.id, 0.001, scope)
      ).rejects.toThrow('two decimal places');
      expect((await repo.findOneByOrFail({ id: account.id })).balance).toBe(
        '0.60'
      );
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
      await source.destroy();
    }
  }, 30000);
  it('rolls back failed entries and imports, serializes edits and reconciles replayed bank corrections', async () => {
    await source.initialize();
    const tenants = source.getRepository(FinanceTenant);
    const accounts = source.getRepository(Account);
    const rows = source.getRepository(Transaction);
    const ledger = new TransactionService(rows, new AccountService(accounts));
    const tenant = await tenants.save(
      tenants.create({ name: 'Ledger rollback fixture', profileId: 'owner' })
    );
    const scope = {
      tenantId: tenant.id,
      userId: 'owner',
      profileId: 'owner',
      appScope: 'finance',
    };
    try {
      const makeAccount = (profileId: string) =>
        accounts.save(
          accounts.create({
            ...scope,
            profileId,
            name: 'Ledger',
            type: 'bank',
            currency: 'USD',
            balance: 100,
          })
        );
      const a = await makeAccount('owner');
      const b = await makeAccount('owner');
      const foreign = await makeAccount('other');
      const balance = async (id: string) =>
        Number((await accounts.findOneByOrFail({ id })).balance);
      const input = {
        ...scope,
        accountId: a.id,
        amount: 10,
        type: 'debit',
        transactionDate: new Date(),
        isRecurring: false,
      };
      await expect(
        ledger.create({ ...input, transactionDate: new Date(NaN) } as never)
      ).rejects.toThrow();
      expect(await balance(a.id)).toBe(100);
      await expect(
        ledger.create({ ...input, accountId: foreign.id } as never)
      ).rejects.toThrow(/not found/);
      expect(await rows.countBy(scope)).toBe(0);
      const row = await ledger.create(input as never);
      await expect(
        ledger.update(row.id, { accountId: foreign.id }, scope)
      ).rejects.toThrow(/not found/);
      expect(await balance(a.id)).toBe(90);
      expect(await balance(foreign.id)).toBe(100);
      expect((await rows.findOneByOrFail({ id: row.id })).accountId).toBe(a.id);
      await Promise.all(
        [20, 30].map((amount) => ledger.update(row.id, { amount }, scope))
      );
      const final = await rows.findOneByOrFail({ id: row.id });
      expect(await balance(a.id)).toBe(100 - Number(final.amount));
      await ledger.update(row.id, { accountId: b.id, amount: 7 }, scope);
      expect(await balance(a.id)).toBe(100);
      expect(await balance(b.id)).toBe(93);
      const removals = await Promise.allSettled([
        ledger.remove(row.id, scope),
        ledger.remove(row.id, scope),
      ]);
      expect(removals.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await balance(b.id)).toBe(100);
      const feed = { ...input, externalTransactionId: 'bank-1' };
      await expect(
        ledger.syncBankFeed('bank', scope, [
          feed,
          { ...feed, externalTransactionId: 'bank-2', accountId: foreign.id },
        ] as never)
      ).rejects.toThrow(/not found/);
      expect(await rows.countBy(scope)).toBe(0);
      expect(await balance(a.id)).toBe(100);
      await Promise.all(
        [1, 2].map(() => ledger.syncBankFeed('bank', scope, [feed] as never))
      );
      expect(await rows.countBy(scope)).toBe(1);
      expect(await balance(a.id)).toBe(90);
      await ledger.syncBankFeed('bank', scope, [
        { ...feed, amount: 4, profileId: 'other' },
      ] as never);
      expect(await balance(a.id)).toBe(96);
      expect(await rows.countBy(scope)).toBe(1);
      const changes = { accountIds: [a.id], removedIds: ['bank-1'] };
      expect(
        (
          await ledger.syncBankFeed('bank', scope, [], {
            ...changes,
            accountIds: [b.id],
          })
        ).removed
      ).toBe(0);
      expect(
        (await ledger.syncBankFeed('bank', scope, [], changes)).removed
      ).toBe(1);
      expect(
        (await ledger.syncBankFeed('bank', scope, [], changes)).removed
      ).toBe(0);
      expect(await balance(a.id)).toBe(100);
      expect(await rows.countBy(scope)).toBe(0);
      const purchase = {
        ...input,
        description: 'Coffee',
        category: 'Food',
        workspace: 'personal',
        amount: 1.25,
      };
      const batch = { currency: 'USD', transactions: [purchase, purchase] };
      await expect(
        ledger.importTransactions({ ...batch, currency: 'EUR' } as never, scope)
      ).rejects.toThrow(/currency/);
      await expect(
        ledger.importTransactions(
          {
            ...batch,
            transactions: [purchase, { ...purchase, amount: 99999999999999 }],
          } as never,
          scope
        )
      ).rejects.toThrow();
      expect(await rows.countBy(scope)).toBe(0);
      expect(await balance(a.id)).toBe(100);
      const attempts = await Promise.all(
        [1, 2].map(() => ledger.importTransactions(batch as never, scope))
      );
      expect(attempts.map((r) => r.added).sort()).toEqual([0, 2]);
      expect(await rows.countBy(scope)).toBe(2);
      expect(await balance(a.id)).toBe(97.5);
    } finally {
      await rows.delete({ tenantId: tenant.id });
      await accounts.delete({ tenantId: tenant.id });
      await tenants.delete(tenant.id);
      await source.destroy();
    }
  }, 30000);
});
