import { FinCommanderProjectionService } from './fin-commander-projection.service';

jest.mock('isomorphic-dompurify', () => ({
  __esModule: true,
  default: { sanitize: jest.fn((value: string) => value) },
}));

describe('FinCommanderProjectionService', () => {
  it('projects approved goal funding once alongside ordinary recurring income and expenses', async () => {
    const service = new FinCommanderProjectionService(
      {
        assertAccess: jest.fn().mockResolvedValue(undefined),
        findOne: jest.fn().mockResolvedValue({ defaultWorkspace: 'personal' }),
      } as never,
      {
        findAll: jest.fn().mockResolvedValue([
          {
            id: 'account-1',
            currency: 'USD',
            balance: 1000,
            isActive: true,
            workspace: 'personal',
          },
        ]),
      } as never,
      {
        findAll: jest.fn().mockResolvedValue([
          {
            id: 'income',
            accountId: 'account-1',
            name: 'Salary',
            amount: 2000,
            type: 'credit',
            cadence: 'monthly',
            nextDueDate: '2026-08-15',
            isActive: true,
            workspace: 'personal',
          },
          {
            id: 'approved-goal',
            name: 'Approved funding instruction',
            amount: 100,
            type: 'goal-funding',
            fundingDirectiveId: 'directive-1',
            cadence: 'monthly',
            nextDueDate: '2026-09-01',
            isActive: true,
            workspace: 'personal',
          },
          {
            id: 'rent',
            accountId: 'account-1',
            name: 'Rent',
            amount: 750,
            type: 'debit',
            cadence: 'monthly',
            nextDueDate: '2026-08-20',
            isActive: true,
            workspace: 'personal',
          },
        ]),
      } as never,
      {
        findAll: jest
          .fn()
          .mockResolvedValue([
            { id: 'goal', name: 'Reserve', fundingAccountId: 'account-1' },
          ]),
        getFundingDirective: jest
          .fn()
          .mockResolvedValue({ requiredMonthlyContributionCents: 10000 }),
      } as never
    );

    await expect(
      service.getProjection(
        'plan-1',
        { tenantId: 'tenant-1', appScope: 'finance' },
        new Date('2026-08-12T12:00:00.000Z')
      )
    ).resolves.toMatchObject({
      openingBalanceCents: 100000,
      projectedBalanceCents: 445000,
      horizonDays: 90,
      events: expect.arrayContaining([
        expect.objectContaining({
          date: '2026-08-15',
          amountCents: 200000,
          kind: 'recurring-income',
        }),
        expect.objectContaining({
          date: '2026-08-20',
          amountCents: -75000,
          kind: 'recurring-expense',
        }),
        expect.objectContaining({
          date: '2026-09-01',
          amountCents: -10000,
          kind: 'goal-funding',
        }),
      ]),
    });
  });

  it('keeps daily balances separate and omits inputs without a scoped denomination', async () => {
    const account = { isActive: true, workspace: 'personal' };
    const item = {
      ...account,
      amount: '0.20',
      type: 'debit',
      nextDueDate: '2026-08-12',
      cadence: 'yearly',
      name: 'Bill',
    };
    const service = new FinCommanderProjectionService(
      {
        assertAccess: jest.fn(),
        findOne: async () => ({ defaultWorkspace: 'personal' }),
      } as never,
      {
        findAll: async () => [
          { ...account, id: 'a', currency: 'EUR', balance: '1.10' },
          { ...account, id: 'b', currency: 'USD', balance: '2.00' },
        ],
      } as never,
      {
        findAll: async () => [
          { ...item, accountId: 'a' },
          item,
          { ...item, accountId: 'foreign' },
        ],
      } as never,
      { findAll: async () => [] } as never
    );
    const result = await service.getProjection(
      'plan',
      {},
      new Date('2026-08-12')
    );
    expect(result).toMatchObject({
      excludedInputs: 2,
      openingBalanceCents: null,
      projectedBalanceCents: null,
      dailyBalances: [],
      currencyProjections: [
        {
          currency: 'EUR',
          openingBalanceCents: 110,
          projectedBalanceCents: 90,
        },
        {
          currency: 'USD',
          openingBalanceCents: 200,
          projectedBalanceCents: 200,
        },
      ],
    });
    expect(result.events.map((e) => e.currency)).toEqual(['EUR']);
    expect(
      result.currencyProjections.map(
        (c) => c.dailyBalances[0].closingBalanceCents
      )
    ).toEqual([90, 200]);
  });
});
