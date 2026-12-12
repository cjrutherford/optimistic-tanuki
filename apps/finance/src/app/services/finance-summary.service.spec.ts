jest.mock('isomorphic-dompurify', () => ({
  __esModule: true,
  default: {
    sanitize: (value: string) => value,
  },
}));

import { FinanceSummaryService } from './finance-summary.service';
import type { AccountService } from './account.service';
import type { TransactionService } from './transaction.service';
import type { BudgetService } from './budget.service';
import type { InventoryItemService } from './inventory-item.service';
import type { RecurringItemService } from './recurring-item.service';
import type { FinanceTenantService } from './finance-tenant.service';

describe('FinanceSummaryService', () => {
  let service: FinanceSummaryService;
  let accountService: { findAll: jest.Mock; create: jest.Mock };
  let transactionService: { findAll: jest.Mock };
  let budgetService: { findAll: jest.Mock; create: jest.Mock };
  let inventoryItemService: { findAll: jest.Mock; create: jest.Mock };
  let recurringItemService: { findAll: jest.Mock; create: jest.Mock };
  let financeTenantService: { getCurrentTenant: jest.Mock };

  beforeEach(() => {
    accountService = { findAll: jest.fn(), create: jest.fn() };
    transactionService = { findAll: jest.fn() };
    budgetService = { findAll: jest.fn(), create: jest.fn() };
    inventoryItemService = { findAll: jest.fn(), create: jest.fn() };
    recurringItemService = { findAll: jest.fn(), create: jest.fn() };
    financeTenantService = { getCurrentTenant: jest.fn() };

    service = new FinanceSummaryService(
      accountService as unknown as AccountService,
      transactionService as unknown as TransactionService,
      budgetService as unknown as BudgetService,
      inventoryItemService as unknown as InventoryItemService,
      recurringItemService as unknown as RecurringItemService,
      financeTenantService as unknown as FinanceTenantService
    );
  });

  it('builds a net-worth rollup from personal, business, and asset records', async () => {
    accountService.findAll.mockResolvedValue([
      { id: 'a1', balance: 1000, type: 'bank', workspace: 'personal' },
      { id: 'a2', balance: 2500, type: 'bank', workspace: 'business' },
      { id: 'a3', balance: -700, type: 'credit', workspace: 'personal' },
    ]);
    transactionService.findAll.mockResolvedValue([]);
    budgetService.findAll.mockResolvedValue([]);
    inventoryItemService.findAll.mockResolvedValue([
      { id: 'i1', totalValue: 5000, workspace: 'net-worth' },
      { id: 'i2', totalValue: 1500, workspace: 'personal' },
    ]);
    recurringItemService.findAll.mockResolvedValue([]);

    const summary = await service.getWorkspaceSummary(
      {
        userId: 'user-1',
        profileId: 'profile-1',
        appScope: 'finance',
      },
      'net-worth'
    );

    expect(summary.workspace).toBe('net-worth');
    expect(summary.metrics.netWorth).toBe(9300);
    expect(summary.metrics.assetValue).toBe(6500);
    expect(summary.metrics.liabilityValue).toBe(700);
    expect(summary.metrics.accountCount).toBe(3);
  });

  it('flags onboarding as required when no personal or business accounts exist', async () => {
    accountService.findAll.mockResolvedValue([]);
    budgetService.findAll.mockResolvedValue([]);
    inventoryItemService.findAll.mockResolvedValue([]);

    const state = await service.getOnboardingState({
      userId: 'user-1',
      profileId: 'profile-1',
      appScope: 'finance',
    });

    expect(state.requiresOnboarding).toBe(true);
    expect(state.availableWorkspaces).toEqual([]);
  });

  it('keeps decimal cents exact across balances, recorded spending and net worth', async () => {
    accountService.findAll.mockResolvedValue([
      { balance: '0.10', workspace: 'personal' },
      { balance: '0.20', workspace: 'personal' },
      { balance: '-0.05', workspace: 'personal' },
    ]);
    transactionService.findAll.mockResolvedValue([
      {
        amount: '0.10',
        type: 'debit',
        transactionDate: new Date('2026-12-15T12:00:00Z'),
        category: 'food',
        workspace: 'personal',
      },
      {
        amount: '0.20',
        type: 'debit',
        transactionDate: new Date('2026-12-15T12:00:00Z'),
        category: 'food',
        workspace: 'personal',
      },
      { amount: '99.99', type: 'credit', workspace: 'personal' },
      {
        amount: '99.99',
        type: 'debit',
        transactionDate: new Date('2026-12-15T12:00:00Z'),
        workspace: 'business',
      },
    ]);
    budgetService.findAll.mockResolvedValue([]);
    inventoryItemService.findAll.mockResolvedValue([
      { totalValue: '0.05', workspace: 'personal' },
    ]);
    recurringItemService.findAll.mockResolvedValue([]);
    const summary = await service.getWorkspaceSummary(
      { userId: 'u', profileId: 'p', appScope: 'finance' },
      'personal'
    );
    expect(summary.metrics.totalBalance).toBe(0.25);
    expect(summary.metrics.monthlySpend).toBe(0.3);
    expect(summary.metrics.netWorth).toBe(0.3);
    expect(summary.metrics.liabilityValue).toBe(0.05);
  });

  it('flags a budget at exactly eighty percent without floating point threshold drift', async () => {
    accountService.findAll.mockResolvedValue([
      { balance: 1, workspace: 'personal', lastReviewedAt: new Date() },
    ]);
    transactionService.findAll.mockResolvedValue([
      {
        amount: '0.08',
        type: 'debit',
        transactionDate: new Date('2026-12-15T12:00:00Z'),
        category: 'food',
        workspace: 'personal',
      },
    ]);
    budgetService.findAll.mockResolvedValue([
      {
        category: 'food',
        limit: '0.10',
        startDate: new Date('2026-12-01T00:00:00Z'),
        endDate: new Date('2026-12-31T23:59:59.999Z'),
        workspace: 'personal',
        isActive: true,
      },
    ]);
    inventoryItemService.findAll.mockResolvedValue([]);
    recurringItemService.findAll.mockResolvedValue([]);
    const summary = await service.getWorkspaceSummary(
      { userId: 'u', profileId: 'p', appScope: 'finance' },
      'personal'
    );
    expect(summary.metrics.budgetsAtRiskCount).toBe(1);
    expect(
      summary.coachCards.some((card) => card.ruleId === 'budget-near-limit')
    ).toBe(true);
  });

  it('prioritizes uncategorized transactions ahead of budget warnings in the work queue', async () => {
    accountService.findAll.mockResolvedValue([
      {
        id: 'a1',
        balance: 2000,
        workspace: 'business',
        lastReviewedAt: new Date(),
      },
    ]);
    transactionService.findAll.mockResolvedValue([
      {
        id: 't1',
        type: 'debit',
        transactionDate: new Date('2026-12-15T12:00:00Z'),
        amount: 40,
        workspace: 'business',
        category: '',
        description: 'Owner draw?',
      },
      {
        id: 't2',
        type: 'debit',
        transactionDate: new Date('2026-12-15T12:00:00Z'),
        amount: 90,
        workspace: 'business',
        category: 'Operations',
        description: 'Vendor payment',
      },
    ]);
    budgetService.findAll.mockResolvedValue([
      {
        id: 'b1',
        workspace: 'business',
        category: 'Operations',
        limit: 100,
        startDate: new Date('2026-12-01T00:00:00Z'),
        endDate: new Date('2026-12-31T23:59:59.999Z'),
        spent: 0,
        isActive: true,
      },
    ]);
    inventoryItemService.findAll.mockResolvedValue([]);
    recurringItemService.findAll.mockResolvedValue([]);

    const queue = await service.getWorkQueue(
      { userId: 'user-1', profileId: 'profile-1', appScope: 'finance' },
      'business'
    );

    expect(queue.items[0]?.ruleId).toBe('uncategorized-transactions');
    expect(
      queue.items.some(
        (item: { ruleId: string }) => item.ruleId === 'budget-near-limit'
      )
    ).toBe(true);
  });

  it('derives budget pressure from categorized transactions that match the budget category', async () => {
    accountService.findAll.mockResolvedValue([
      {
        id: 'a1',
        balance: 1200,
        workspace: 'personal',
        lastReviewedAt: new Date(),
      },
    ]);
    transactionService.findAll.mockResolvedValue([
      {
        id: 't1',
        type: 'debit',
        amount: 85,
        workspace: 'personal',
        category: 'Groceries',
        transactionDate: new Date('2026-12-15T12:00:00Z'),
      },
    ]);
    budgetService.findAll.mockResolvedValue([
      {
        id: 'b1',
        workspace: 'personal',
        category: 'Groceries',
        limit: 100,
        startDate: new Date('2026-12-01T00:00:00Z'),
        endDate: new Date('2026-12-31T23:59:59.999Z'),
        spent: 0,
        isActive: true,
      },
    ]);
    inventoryItemService.findAll.mockResolvedValue([]);
    recurringItemService.findAll.mockResolvedValue([]);

    const queue = await service.getWorkQueue(
      { userId: 'user-1', profileId: 'profile-1', appScope: 'finance' },
      'personal'
    );

    expect(
      queue.items.some(
        (item: { ruleId: string }) => item.ruleId === 'budget-near-limit'
      )
    ).toBe(true);
  });

  it('does not add fictitious equipment to net worth during business setup', async () => {
    accountService.findAll.mockResolvedValue([]);
    budgetService.findAll.mockResolvedValue([]);
    await service.bootstrap(
      { userId: 'owner', profileId: 'p', tenantId: 't' },
      { workspaces: ['business'] }
    );
    expect(accountService.create).toHaveBeenCalledWith(
      expect.objectContaining({ balance: 0, workspace: 'business' })
    );
    expect(inventoryItemService.create).not.toHaveBeenCalled();
  });

  it('resolves tenantId before bootstrapping starter finance records', async () => {
    financeTenantService.getCurrentTenant.mockResolvedValue({
      id: 'tenant-1',
      name: 'Household',
      profileId: 'profile-1',
      appScope: 'finance',
    });
    accountService.findAll.mockResolvedValue([]);
    budgetService.findAll.mockResolvedValue([]);
    accountService.create.mockResolvedValue({ id: 'account-1' });
    budgetService.create.mockResolvedValue({ id: 'budget-1' });

    await service.bootstrap(
      {
        userId: 'user-1',
        profileId: 'profile-1',
        appScope: 'finance',
      },
      { workspaces: ['personal'] }
    );

    expect(financeTenantService.getCurrentTenant).toHaveBeenCalledWith({
      userId: 'user-1',
      profileId: 'profile-1',
      appScope: 'finance',
    });
    expect(accountService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
      })
    );
    expect(budgetService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
      })
    );
  });
  it.each([
    ['before the start', '2026-11-30T23:59:59.999Z', 0],
    ['at the start', '2026-12-01T00:00:00Z', 1],
    ['at the end', '2026-12-31T23:59:59.999Z', 1],
    ['after the end', '2027-01-01T00:00:00Z', 0],
    ['offset instant inside', '2026-11-30T20:00:00-05:00', 1],
    ['offset instant outside', '2026-12-31T20:00:00-05:00', 0],
  ])(
    'bounds summary and coach spending %s',
    async (_label, transactionDate, risk) => {
      accountService.findAll.mockResolvedValue([]);
      transactionService.findAll.mockResolvedValue([
        {
          amount: '80.00',
          type: 'debit',
          category: 'food',
          workspace: 'personal',
          transactionDate,
        },
        {
          amount: '999.00',
          type: 'credit',
          category: 'food',
          workspace: 'personal',
          transactionDate,
        },
        {
          amount: '999.00',
          type: 'debit',
          category: 'food',
          workspace: 'business',
          transactionDate,
        },
        {
          amount: '999.00',
          type: 'debit',
          category: 'travel',
          workspace: 'personal',
          transactionDate,
        },
      ]);
      budgetService.findAll.mockResolvedValue([
        {
          id: 'budget',
          category: 'food',
          workspace: 'personal',
          limit: '100.00',
          isActive: true,
          startDate: new Date('2026-12-01T00:00:00Z'),
          endDate: new Date('2026-12-31T23:59:59.999Z'),
        },
      ]);
      inventoryItemService.findAll.mockResolvedValue([]);
      recurringItemService.findAll.mockResolvedValue([]);
      const summary = await service.getWorkspaceSummary(
        { userId: 'u', profileId: 'p', appScope: 'finance' },
        'personal'
      );
      expect(summary.metrics.budgetsAtRiskCount).toBe(risk);
      const queue = await service.getWorkQueue(
        { userId: 'u', profileId: 'p', appScope: 'finance' },
        'personal'
      );
      expect(
        queue.items.some((card) => card.ruleId === 'budget-near-limit')
      ).toBe(Boolean(risk));
      expect(
        queue.items.some((card) => card.ruleId === 'budget-over-limit')
      ).toBe(false);
      // Recorded spending retains its all-time contract.
      expect(summary.metrics.monthlySpend).toBe(1079);
    }
  );

  it.each([
    [
      'invalid start',
      'bad-date',
      '2026-12-31T23:59:59.999Z',
      '2026-12-15T12:00:00Z',
    ],
    [
      'missing start',
      undefined,
      '2026-12-31T23:59:59.999Z',
      '2026-12-15T12:00:00Z',
    ],
    [
      'reversed period',
      '2027-01-01T00:00:00Z',
      '2026-12-01T00:00:00Z',
      '2026-12-15T12:00:00Z',
    ],
    [
      'invalid relevant transaction',
      '2026-12-01T00:00:00Z',
      '2026-12-31T23:59:59.999Z',
      'bad-date',
    ],
  ])(
    'rejects %s instead of inventing budget totals',
    async (_label, startDate, endDate, transactionDate) => {
      accountService.findAll.mockResolvedValue([]);
      transactionService.findAll.mockResolvedValue([
        {
          amount: 80,
          type: 'debit',
          category: 'food',
          workspace: 'personal',
          transactionDate,
        },
      ]);
      budgetService.findAll.mockResolvedValue([
        {
          id: 'budget',
          category: 'food',
          workspace: 'personal',
          limit: 100,
          isActive: true,
          startDate,
          endDate,
        },
      ]);
      inventoryItemService.findAll.mockResolvedValue([]);
      recurringItemService.findAll.mockResolvedValue([]);
      await expect(
        service.getWorkspaceSummary(
          { userId: 'u', profileId: 'p', appScope: 'finance' },
          'personal'
        )
      ).rejects.toThrow(RangeError);
    }
  );
  it('keeps USD and EUR totals separate and never compares EUR spending with a USD budget', async () => {
    accountService.findAll.mockResolvedValue([
      { id: 'usd', currency: 'USD', balance: '100.10', workspace: 'personal' },
      { id: 'eur', currency: 'EUR', balance: '200.20', workspace: 'personal' },
    ]);
    transactionService.findAll.mockResolvedValue([
      {
        accountId: 'usd',
        amount: '5.10',
        type: 'debit',
        category: 'food',
        workspace: 'personal',
        transactionDate: new Date('2026-12-15'),
      },
      {
        accountId: 'eur',
        amount: '90.00',
        type: 'debit',
        category: 'food',
        workspace: 'personal',
        transactionDate: new Date('2026-12-15'),
      },
    ]);
    budgetService.findAll.mockResolvedValue([
      {
        currency: 'USD',
        category: 'food',
        limit: 100,
        isActive: true,
        workspace: 'personal',
        startDate: new Date('2026-12-01'),
        endDate: new Date('2026-12-31'),
      },
    ]);
    inventoryItemService.findAll.mockResolvedValue([
      { currency: 'EUR', totalValue: '30.30', workspace: 'personal' },
    ]);
    recurringItemService.findAll.mockResolvedValue([]);
    const result = await service.getWorkspaceSummary(
      { userId: 'u', profileId: 'p', appScope: 'finance' },
      'personal'
    );
    expect(result.metrics.totalBalance).toBeNull();
    expect(result.metrics.monthlySpend).toBeNull();
    expect(Reflect.get(result, 'currencyTotals')).toEqual([
      expect.objectContaining({
        currency: 'EUR',
        totalBalance: 200.2,
        recordedSpending: 90,
        assetValue: 30.3,
        netWorth: 230.5,
      }),
      expect.objectContaining({
        currency: 'USD',
        totalBalance: 100.1,
        recordedSpending: 5.1,
        assetValue: 0,
        netWorth: 100.1,
      }),
    ]);
    expect(result.metrics.budgetsAtRiskCount).toBe(0);
    expect(
      result.coachCards.some(
        (c) =>
          c.ruleId === 'budget-near-limit' || c.ruleId === 'budget-over-limit'
      )
    ).toBe(false);
  });
  it('keeps orphan account spending unresolved rather than assigning USD', async () => {
    accountService.findAll.mockResolvedValue([
      { id: 'usd', currency: 'USD', balance: 100, workspace: 'personal' },
    ]);
    transactionService.findAll.mockResolvedValue([
      {
        accountId: 'foreign-or-missing',
        amount: 90,
        type: 'debit',
        workspace: 'personal',
      },
    ]);
    budgetService.findAll.mockResolvedValue([]);
    inventoryItemService.findAll.mockResolvedValue([]);
    recurringItemService.findAll.mockResolvedValue([]);
    const result = await service.getWorkspaceSummary(
      { userId: 'u', profileId: 'p', appScope: 'finance' },
      'personal'
    );
    expect(result.metrics.monthlySpend).toBeNull();
    expect(result.currencyTotals).toContainEqual(
      expect.objectContaining({ currency: null, recordedSpending: 90 })
    );
    expect(result.currencyTotals).toContainEqual(
      expect.objectContaining({ currency: 'USD', recordedSpending: 0 })
    );
  });
  it('normalizes currency codes and keeps malformed legacy codes unresolved', async () => {
    accountService.findAll.mockResolvedValue([
      { id: 'usd', currency: ' usd ', balance: 10, workspace: 'personal' },
      { id: 'bad', currency: 'USDT', balance: 20, workspace: 'personal' },
    ]);
    transactionService.findAll.mockResolvedValue([]);
    budgetService.findAll.mockResolvedValue([]);
    inventoryItemService.findAll.mockResolvedValue([]);
    recurringItemService.findAll.mockResolvedValue([]);
    const result = await service.getWorkspaceSummary(
      { userId: 'u', profileId: 'p', appScope: 'finance' },
      'personal'
    );
    expect(result.metrics.totalBalance).toBeNull();
    expect(result.currencyTotals).toContainEqual(
      expect.objectContaining({ currency: 'USD', totalBalance: 10 })
    );
    expect(result.currencyTotals).toContainEqual(
      expect.objectContaining({ currency: null, totalBalance: 20 })
    );
  });
});
