import { RpcException } from '@nestjs/microservices';
import { NotFoundException } from '@nestjs/common';

jest.mock('isomorphic-dompurify', () => ({
  __esModule: true,
  default: {
    sanitize: jest.fn((value: string) => value),
  },
}));

import { AppController } from './app.controller';
import { AccountService } from './services/account.service';
import { TransactionService } from './services/transaction.service';
import { InventoryItemService } from './services/inventory-item.service';
import { BudgetService } from './services/budget.service';
import { FinanceSummaryService } from './services/finance-summary.service';
import { RecurringItemService } from './services/recurring-item.service';
import { FinanceTenantService } from './services/finance-tenant.service';
import { BankConnectionService } from './services/bank-connection.service';
import { FinancialUtilitiesService } from './services/financial-utilities.service';
import { FinCommanderPlanService } from './services/fin-commander-plan.service';
import { FinCommanderGoalService } from './services/fin-commander-goal.service';
import { FinCommanderScenarioService } from './services/fin-commander-scenario.service';
import { FinCommanderProjectionService } from './services/fin-commander-projection.service';
import { FinCommanderFundingDirectiveService } from './services/fin-commander-funding-directive.service';

describe('AppController (tenant isolation)', () => {
  let controller: AppController;

  let accountService: jest.Mocked<
    Pick<AccountService, 'create' | 'findOne' | 'findAll' | 'update' | 'remove'>
  >;
  let financeTenantService: jest.Mocked<
    Pick<FinanceTenantService, 'assertTenantAccess' | 'getCurrentTenant'>
  >;
  let finCommanderPlanService: jest.Mocked<
    Pick<
      FinCommanderPlanService,
      'assertAccess' | 'create' | 'findOne' | 'findAll'
    >
  >;
  let finCommanderGoalService: jest.Mocked<
    Pick<FinCommanderGoalService, 'create' | 'getFundingDirective'>
  >;
  let finCommanderScenarioService: jest.Mocked<
    Pick<FinCommanderScenarioService, 'create'>
  >;
  let finCommanderProjectionService: jest.Mocked<
    Pick<FinCommanderProjectionService, 'getProjection'>
  >;
  let bankConnectionService: jest.Mocked<
    Pick<
      BankConnectionService,
      'exchangePublicToken' | 'createConnection' | 'createLinkToken'
    >
  >;

  const accessDenied = () =>
    new RpcException({
      statusCode: 404,
      message: 'Finance tenant not found or access denied',
      error: 'Not Found',
    });

  beforeEach(() => {
    accountService = {
      create: jest.fn().mockResolvedValue({ id: 'account-1' }),
      findOne: jest.fn().mockResolvedValue({ id: 'account-1' }),
      findAll: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({ id: 'account-1' }),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    financeTenantService = {
      assertTenantAccess: jest.fn().mockResolvedValue(undefined),
      getCurrentTenant: jest.fn().mockResolvedValue({ id: 'default-tenant' }),
    };
    finCommanderPlanService = {
      assertAccess: jest.fn().mockResolvedValue(undefined),
      create: jest.fn().mockResolvedValue({ id: 'plan-1' }),
      findOne: jest.fn().mockResolvedValue({ id: 'plan-1' }),
      findAll: jest.fn().mockResolvedValue([]),
    };
    finCommanderGoalService = {
      create: jest.fn().mockResolvedValue({ id: 'goal-1' }),
      getFundingDirective: jest.fn().mockResolvedValue(null),
    };
    finCommanderScenarioService = {
      create: jest.fn().mockResolvedValue({ id: 'scenario-1' }),
    };
    finCommanderProjectionService = { getProjection: jest.fn() };
    bankConnectionService = {
      exchangePublicToken: jest.fn().mockResolvedValue({ id: 'connection-1' }),
      createConnection: jest.fn().mockResolvedValue({ id: 'connection-1' }),
      createLinkToken: jest.fn().mockResolvedValue({ linkToken: 'link-1' }),
    };

    controller = new AppController(
      accountService as unknown as AccountService,
      {} as TransactionService,
      {} as InventoryItemService,
      {} as BudgetService,
      {} as FinanceSummaryService,
      {} as RecurringItemService,
      financeTenantService as unknown as FinanceTenantService,
      bankConnectionService as unknown as BankConnectionService,
      {} as FinancialUtilitiesService,
      finCommanderPlanService as unknown as FinCommanderPlanService,
      finCommanderGoalService as unknown as FinCommanderGoalService,
      finCommanderScenarioService as unknown as FinCommanderScenarioService,
      finCommanderProjectionService as unknown as FinCommanderProjectionService,
      {} as FinCommanderFundingDirectiveService
    );
  });

  describe('reads (resolveScope chokepoint)', () => {
    it('returns a transport-safe 404 when a scoped account is absent', async () => {
      accountService.findOne.mockResolvedValue(null);
      try {
        await controller.findOneAccount({
          id: 'foreign-account',
          profileId: 'caller-profile',
          tenantId: 'own-tenant',
        });
        throw new Error('Expected a missing-account error');
      } catch (error) {
        expect(error).toBeInstanceOf(RpcException);
        expect((error as RpcException).getError()).toMatchObject({
          statusCode: 404,
        });
      }
    });

    it('preserves a missing-account status across update and delete RPC calls', async () => {
      accountService.update.mockRejectedValue(new NotFoundException('missing'));
      accountService.remove.mockRejectedValue(new NotFoundException('missing'));
      for (const work of [
        () =>
          controller.updateAccount({
            id: 'foreign-account',
            data: {},
            profileId: 'caller-profile',
            tenantId: 'own-tenant',
          }),
        () =>
          controller.removeAccount({
            id: 'foreign-account',
            profileId: 'caller-profile',
            tenantId: 'own-tenant',
          }),
      ]) {
        try {
          await work();
          throw new Error('Expected a missing-account error');
        } catch (error) {
          expect(error).toBeInstanceOf(RpcException);
          expect((error as RpcException).getError()).toMatchObject({
            statusCode: 404,
          });
        }
      }
    });

    it('rejects a foreign tenantId and never calls the underlying service', async () => {
      financeTenantService.assertTenantAccess.mockRejectedValue(accessDenied());

      await expect(
        controller.findOneAccount({
          id: 'account-1',
          userId: 'user-1',
          profileId: 'caller-profile',
          tenantId: 'foreign-tenant',
        })
      ).rejects.toBeInstanceOf(RpcException);

      expect(financeTenantService.assertTenantAccess).toHaveBeenCalledWith(
        'caller-profile',
        'foreign-tenant'
      );
      expect(accountService.findOne).not.toHaveBeenCalled();
    });

    it('passes through with scope intact for an owned/member tenantId', async () => {
      const result = await controller.findOneAccount({
        id: 'account-1',
        userId: 'user-1',
        profileId: 'caller-profile',
        tenantId: 'own-tenant',
      });

      expect(financeTenantService.assertTenantAccess).toHaveBeenCalledWith(
        'caller-profile',
        'own-tenant'
      );
      expect(accountService.findOne).toHaveBeenCalledWith('account-1', {
        userId: 'user-1',
        profileId: 'caller-profile',
        tenantId: 'own-tenant',
        appScope: undefined,
      });
      expect(result).toEqual({ id: 'account-1' });
    });

    it('skips the membership lookup entirely for internal calls without profileId', async () => {
      await controller.findOneAccount({
        id: 'account-1',
        tenantId: 'some-tenant',
      } as never);

      expect(financeTenantService.assertTenantAccess).not.toHaveBeenCalled();
      expect(accountService.findOne).toHaveBeenCalledWith('account-1', {
        tenantId: 'some-tenant',
        userId: undefined,
        profileId: undefined,
        appScope: undefined,
      });
    });

    it('rejects a foreign tenantId on the fin-commander plan read path', async () => {
      financeTenantService.assertTenantAccess.mockRejectedValue(accessDenied());

      await expect(
        controller.findOneFinCommanderPlan({
          id: 'plan-1',
          userId: 'user-1',
          profileId: 'caller-profile',
          tenantId: 'foreign-tenant',
        })
      ).rejects.toBeInstanceOf(RpcException);

      expect(finCommanderPlanService.findOne).not.toHaveBeenCalled();
    });
  });

  describe('creates (withResolvedTenant chokepoint)', () => {
    it('rejects a create for a foreign tenantId — the cross-tenant write hole', async () => {
      financeTenantService.assertTenantAccess.mockRejectedValue(accessDenied());

      await expect(
        controller.createAccount({
          userId: 'user-1',
          profileId: 'caller-profile',
          tenantId: 'foreign-tenant',
          name: 'Sneaky account',
        } as never)
      ).rejects.toBeInstanceOf(RpcException);

      expect(financeTenantService.assertTenantAccess).toHaveBeenCalledWith(
        'caller-profile',
        'foreign-tenant'
      );
      expect(accountService.create).not.toHaveBeenCalled();
    });

    it('allows a create for the caller own/member tenantId', async () => {
      const payload = {
        userId: 'user-1',
        profileId: 'caller-profile',
        tenantId: 'own-tenant',
        name: 'My account',
      };

      await controller.createAccount(payload as never);

      expect(financeTenantService.assertTenantAccess).toHaveBeenCalledWith(
        'caller-profile',
        'own-tenant'
      );
      expect(accountService.create).toHaveBeenCalledWith(payload);
    });

    it('rejects a fin-commander plan create for a foreign tenantId', async () => {
      financeTenantService.assertTenantAccess.mockRejectedValue(accessDenied());

      await expect(
        controller.createFinCommanderPlan({
          userId: 'user-1',
          profileId: 'caller-profile',
          tenantId: 'foreign-tenant',
        } as never)
      ).rejects.toBeInstanceOf(RpcException);

      expect(finCommanderPlanService.create).not.toHaveBeenCalled();
    });

    it('leaves internal creates without profileId unscoped-trusted (no membership lookup)', async () => {
      const payload = { tenantId: 'some-tenant', name: 'Seed account' };

      await controller.createAccount(payload as never);

      expect(financeTenantService.assertTenantAccess).not.toHaveBeenCalled();
      expect(accountService.create).toHaveBeenCalledWith(payload);
    });

    it('resolves the current tenant when no tenantId is supplied at all', async () => {
      const payload = { userId: 'user-1', profileId: 'caller-profile' };

      await controller.createAccount(payload as never);

      expect(financeTenantService.assertTenantAccess).not.toHaveBeenCalled();
      expect(financeTenantService.getCurrentTenant).toHaveBeenCalledWith({
        userId: 'user-1',
        profileId: 'caller-profile',
        tenantId: undefined,
        appScope: undefined,
      });
      expect(accountService.create).toHaveBeenCalledWith({
        ...payload,
        tenantId: 'default-tenant',
      });
    });
  });

  describe('bank-connection handlers (previously bypassed the chokepoint)', () => {
    it('rejects exchangePublicToken for a foreign tenantId — the cross-tenant bank-write hole', async () => {
      financeTenantService.assertTenantAccess.mockRejectedValue(accessDenied());

      await expect(
        controller.exchangePublicToken({
          userId: 'user-1',
          profileId: 'caller-profile',
          tenantId: 'foreign-tenant',
          provider: 'plaid',
          publicToken: 'public-token',
        } as never)
      ).rejects.toBeInstanceOf(RpcException);

      expect(financeTenantService.assertTenantAccess).toHaveBeenCalledWith(
        'caller-profile',
        'foreign-tenant'
      );
      expect(bankConnectionService.exchangePublicToken).not.toHaveBeenCalled();
    });

    it('passes exchangePublicToken through with the validated tenant for an owned/member tenantId', async () => {
      const payload = {
        userId: 'user-1',
        profileId: 'caller-profile',
        tenantId: 'own-tenant',
        provider: 'plaid',
        publicToken: 'public-token',
      };

      await controller.exchangePublicToken(payload as never);

      expect(financeTenantService.assertTenantAccess).toHaveBeenCalledWith(
        'caller-profile',
        'own-tenant'
      );
      expect(bankConnectionService.exchangePublicToken).toHaveBeenCalledWith(
        payload
      );
    });

    it('leaves an internal exchangePublicToken call without profileId unscoped-trusted', async () => {
      const payload = {
        tenantId: 'some-tenant',
        provider: 'plaid',
        publicToken: 'public-token',
      };

      await controller.exchangePublicToken(payload as never);

      expect(financeTenantService.assertTenantAccess).not.toHaveBeenCalled();
      expect(bankConnectionService.exchangePublicToken).toHaveBeenCalledWith(
        payload
      );
    });

    it('rejects createBankConnection for a foreign tenantId', async () => {
      financeTenantService.assertTenantAccess.mockRejectedValue(accessDenied());

      await expect(
        controller.createBankConnection({
          userId: 'user-1',
          profileId: 'caller-profile',
          tenantId: 'foreign-tenant',
          appScope: 'finance',
          provider: 'plaid',
          itemId: 'item-1',
          accessToken: 'access-token',
          status: 'healthy',
          accounts: [],
        } as never)
      ).rejects.toBeInstanceOf(RpcException);

      expect(financeTenantService.assertTenantAccess).toHaveBeenCalledWith(
        'caller-profile',
        'foreign-tenant'
      );
      expect(bankConnectionService.createConnection).not.toHaveBeenCalled();
    });

    it('passes createBankConnection through with the validated tenant for an owned/member tenantId', async () => {
      const payload = {
        userId: 'user-1',
        profileId: 'caller-profile',
        tenantId: 'own-tenant',
        appScope: 'finance',
        provider: 'plaid',
        itemId: 'item-1',
        accessToken: 'access-token',
        status: 'healthy',
        accounts: [],
      };

      await controller.createBankConnection(payload as never);

      expect(financeTenantService.assertTenantAccess).toHaveBeenCalledWith(
        'caller-profile',
        'own-tenant'
      );
      expect(bankConnectionService.createConnection).toHaveBeenCalledWith(
        payload
      );
    });

    it('leaves an internal createBankConnection call without profileId unscoped-trusted', async () => {
      const payload = {
        tenantId: 'some-tenant',
        appScope: 'finance',
        provider: 'plaid',
        itemId: 'item-1',
        accessToken: 'access-token',
        status: 'healthy',
        accounts: [],
      };

      await controller.createBankConnection(payload as never);

      expect(financeTenantService.assertTenantAccess).not.toHaveBeenCalled();
      expect(bankConnectionService.createConnection).toHaveBeenCalledWith(
        payload
      );
    });

    it('rejects createBankLinkToken for a foreign tenantId', async () => {
      financeTenantService.assertTenantAccess.mockRejectedValue(accessDenied());

      await expect(
        controller.createBankLinkToken({
          userId: 'user-1',
          profileId: 'caller-profile',
          tenantId: 'foreign-tenant',
          provider: 'plaid',
        } as never)
      ).rejects.toBeInstanceOf(RpcException);

      expect(financeTenantService.assertTenantAccess).toHaveBeenCalledWith(
        'caller-profile',
        'foreign-tenant'
      );
      expect(bankConnectionService.createLinkToken).not.toHaveBeenCalled();
    });

    it('passes createBankLinkToken through for an owned/member tenantId', async () => {
      const payload = {
        userId: 'user-1',
        profileId: 'caller-profile',
        tenantId: 'own-tenant',
        provider: 'plaid',
      };

      await controller.createBankLinkToken(payload as never);

      expect(financeTenantService.assertTenantAccess).toHaveBeenCalledWith(
        'caller-profile',
        'own-tenant'
      );
      expect(bankConnectionService.createLinkToken).toHaveBeenCalledWith(
        payload
      );
    });
  });

  describe('Fin Commander child creation', () => {
    it('returns the Finance-calculated funding directive with a created goal', async () => {
      finCommanderGoalService.create.mockResolvedValue({
        id: 'goal-1',
        fundingAccountId: 'account-1',
      } as never);
      finCommanderGoalService.getFundingDirective.mockResolvedValue({
        fundingAccountId: 'account-1',
        fundingAccountName: 'Emergency savings',
        fundingAccountBalanceCents: 400_000,
        remainingAmountCents: 600_000,
        monthsRemaining: 3,
        requiredMonthlyContributionCents: 200_000,
        isOverdue: false,
      });

      await expect(
        controller.createFinCommanderGoal({
          planId: 'plan-1',
          name: 'Emergency fund',
          targetAmountCents: 1_000_000,
          dueDate: '2026-10-15',
          fundingAccountId: 'account-1',
          userId: 'user-1',
          profileId: 'caller-profile',
          tenantId: 'own-tenant',
          appScope: 'finance',
        } as never)
      ).resolves.toEqual(
        expect.objectContaining({
          id: 'goal-1',
          fundingDirective: expect.objectContaining({
            requiredMonthlyContributionCents: 200_000,
          }),
        })
      );
    });

    it('rejects a goal whose parent plan is outside the resolved tenant scope', async () => {
      finCommanderPlanService.assertAccess.mockRejectedValue(accessDenied());

      await expect(
        controller.createFinCommanderGoal({
          planId: 'foreign-plan',
          name: 'Foreign goal',
          targetAmountCents: 100,
          dueDate: '2026-12-31',
          profileId: 'caller-profile',
          tenantId: 'own-tenant',
          userId: 'user-1',
          appScope: 'finance',
        })
      ).rejects.toBeInstanceOf(RpcException);

      expect(finCommanderPlanService.assertAccess).toHaveBeenCalledWith(
        'foreign-plan',
        expect.objectContaining({
          profileId: 'caller-profile',
          tenantId: 'own-tenant',
        })
      );
      expect(finCommanderGoalService.create).not.toHaveBeenCalled();
    });
  });

  describe('Fin Commander cash-flow projection', () => {
    it('resolves scope and delegates projection calculation to the Finance service', async () => {
      const projection = {
        openingBalanceCents: 100_000,
        projectedBalanceCents: 445_000,
      };
      finCommanderProjectionService.getProjection.mockResolvedValue(
        projection as never
      );

      await expect(
        controller.getFinCommanderCashFlowProjection({
          planId: 'plan-1',
          profileId: 'caller-profile',
          tenantId: 'own-tenant',
          userId: 'user-1',
          appScope: 'finance',
        } as never)
      ).resolves.toEqual(projection);

      expect(finCommanderProjectionService.getProjection).toHaveBeenCalledWith(
        'plan-1',
        expect.objectContaining({
          profileId: 'caller-profile',
          tenantId: 'own-tenant',
          userId: 'user-1',
          appScope: 'finance',
        })
      );
    });
  });
});
