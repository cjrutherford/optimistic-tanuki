import {
  BadRequestException,
  Controller,
  NotFoundException,
} from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import {
  AccountCommands,
  TransactionCommands,
  InventoryItemCommands,
  BudgetCommands,
  RecurringItemCommands,
  FinanceSummaryCommands,
  FinanceTenantCommands,
  FinanceBankingCommands,
  FinancialUtilitiesCommands,
  FinCommanderPlanCommands,
  FinCommanderGoalCommands,
  FinCommanderScenarioCommands,
  FinCommanderProjectionCommands,
  CreateFinCommanderPlanDto,
  UpdateFinCommanderPlanDto,
  CreateFinCommanderGoalDto,
  UpdateFinCommanderGoalDto,
  CreateFinCommanderScenarioDto,
  UpdateFinCommanderScenarioDto,
  VAULT_VERIFY_ESCROW_OTP,
  VAULT_ISSUE_TOKEN,
  VAULT_VALIDATE_TOKEN,
  VAULT_CONSUME_TOKEN,
  VAULT_REVOKE_TOKEN,
  VAULT_REGISTER_ESCROW,
  VAULT_REQUEST_WIRE_SMS_OTP,
  VAULT_VERIFY_TWILIO_PROVIDER,
} from '@optimistic-tanuki/constants';
import {
  WireVerificationRequestDto,
  WireInstructionResponseDto,
  VaultTokenCheckInput,
  VaultTokenClaims,
  VaultTokenIssueInput,
  VaultTokenIssueResult,
  RegisterEscrowInput,
  EscrowEnrollmentResult,
  WireSmsOtpRequest,
  WireSmsOtpResult,
  TwilioProviderStatus,
  BankConnectionCreateDto,
  BankConnectionExchangeDto,
  BankConnectionLinkTokenDto,
  BootstrapFinanceWorkspaceDto,
  CreateFinanceTenantDto,
  CreateFinanceTenantMemberDto,
  UpdateFinanceTenantMemberRoleDto,
  CreateAccountDto,
  UpdateAccountDto,
  CreateTransactionDto,
  ImportTransactionsDto,
  UpdateTransactionDto,
  CreateInventoryItemDto,
  UpdateInventoryItemDto,
  CreateBudgetDto,
  CreateRecurringItemDto,
  FinanceWorkspace,
  UpdateRecurringItemDto,
  UpdateBudgetDto,
  CreateFinancialCheckoutSessionDto,
  CreateFinancialInvoiceDto,
  RecordFinancialInvoicePaymentDto,
  UpdateFinancialInvoiceDto,
} from '@optimistic-tanuki/models';
import { AccountService } from './services/account.service';
import { TransactionService } from './services/transaction.service';
import { InventoryItemService } from './services/inventory-item.service';
import { BudgetService } from './services/budget.service';
import { FinanceSummaryService } from './services/finance-summary.service';
import { FindManyOptions } from 'typeorm';
import {
  Account,
  Transaction,
  InventoryItem,
  Budget,
  RecurringItem,
  FinancialInvoice,
  FinancialCheckoutSession,
  FinCommanderPlanEntity,
  FinCommanderGoalEntity,
  FinCommanderScenarioEntity,
} from '../entities';
import { extractFinanceScope, FinanceScope } from './services/finance-scope';
import { RecurringItemService } from './services/recurring-item.service';
import { FinanceTenantService } from './services/finance-tenant.service';
import { bankEnabled } from './services/bank-token';
import { BankConnectionService } from './services/bank-connection.service';
import { FinancialUtilitiesService } from './services/financial-utilities.service';
import { FinCommanderPlanService } from './services/fin-commander-plan.service';
import { FinCommanderGoalService } from './services/fin-commander-goal.service';
import { FinCommanderScenarioService } from './services/fin-commander-scenario.service';
import { FinCommanderProjectionService } from './services/fin-commander-projection.service';
import { FinCommanderFundingDirectiveService } from './services/fin-commander-funding-directive.service';
import { VaultEscrowService } from './services/vault-escrow.service';
import { VaultTokenService } from './services/vault-token.service';

@Controller()
export class AppController {
  constructor(
    private readonly accountService: AccountService,
    private readonly transactionService: TransactionService,
    private readonly inventoryItemService: InventoryItemService,
    private readonly budgetService: BudgetService,
    private readonly financeSummaryService: FinanceSummaryService,
    private readonly recurringItemService: RecurringItemService,
    private readonly financeTenantService: FinanceTenantService,
    private readonly bankConnectionService: BankConnectionService,
    private readonly financialUtilitiesService: FinancialUtilitiesService,
    private readonly finCommanderPlanService: FinCommanderPlanService,
    private readonly finCommanderGoalService: FinCommanderGoalService,
    private readonly finCommanderScenarioService: FinCommanderScenarioService,
    private readonly finCommanderProjectionService: FinCommanderProjectionService,
    private readonly finCommanderFundingDirectiveService: FinCommanderFundingDirectiveService,
    private readonly vaultEscrowService?: VaultEscrowService,
    private readonly vaultTokenService?: VaultTokenService
  ) {}

  private extractFindManyOptions<T>(
    payload?: FindManyOptions<T> & FinanceScope
  ): FindManyOptions<T> | undefined {
    if (!payload) {
      return undefined;
    }

    const { userId, profileId, appScope, ...options } =
      payload as FindManyOptions<T> & FinanceScope;
    return Object.keys(options).length ? options : undefined;
  }

  /**
   * Resolves the finance scope from a raw payload and, when the payload
   * carries both a caller-controlled tenantId and a server-derived
   * profileId, verifies the caller actually belongs to that tenant before
   * the scope is used anywhere (where-clauses, create payloads, etc).
   *
   * When profileId is absent the call is treated as an internal/system
   * call (seeds, service-to-service) and is left unscoped-trusted, matching
   * the repo-wide "identity absent = trusted internal" convention.
   */
  private async resolveScope(
    payload?: Record<string, unknown> | null
  ): Promise<FinanceScope | undefined> {
    const scope = extractFinanceScope(payload);

    if (scope?.tenantId && scope?.profileId) {
      await this.financeTenantService.assertTenantAccess(
        scope.profileId,
        scope.tenantId
      );
    }

    return scope;
  }

  private async withResolvedTenant<
    T extends {
      userId?: string;
      profileId?: string;
      tenantId?: string;
      appScope?: string;
    }
  >(payload: T): Promise<T & { tenantId: string }> {
    if (payload.tenantId) {
      if (payload.profileId) {
        await this.financeTenantService.assertTenantAccess(
          payload.profileId,
          payload.tenantId
        );
      }

      return payload as T & { tenantId: string };
    }

    const tenant = await this.financeTenantService.getCurrentTenant({
      userId: payload.userId,
      profileId: payload.profileId,
      tenantId: payload.tenantId,
      appScope: payload.appScope,
    });

    return {
      ...payload,
      tenantId: tenant.id,
    };
  }

  private async requireScopedFinCommanderPlan(
    planId: string,
    scope: FinanceScope
  ): Promise<void> {
    await this.finCommanderPlanService.assertAccess(planId, scope);
  }

  private async withFundingDirective(
    goal: FinCommanderGoalEntity,
    scope: FinanceScope
  ) {
    return {
      ...goal,
      fundingDirective: await this.finCommanderGoalService.getFundingDirective(
        goal,
        scope
      ),
    };
  }

  // Account endpoints
  private async ledgerOperation<T>(work: () => Promise<T>): Promise<T> {
    try {
      const result = await work();
      if (result === null) throw new NotFoundException();
      return result;
    } catch (error) {
      if (error instanceof BadRequestException)
        throw new RpcException({
          statusCode: 400,
          message: error.message,
          error: 'Bad Request',
        });
      if (error instanceof NotFoundException)
        throw new RpcException({
          statusCode: 404,
          message: 'Ledger record not found',
          error: 'Not Found',
        });
      throw error;
    }
  }

  @MessagePattern({ cmd: AccountCommands.CREATE })
  async createAccount(@Payload() data: CreateAccountDto) {
    return await this.accountService.create(
      await this.withResolvedTenant(data)
    );
  }

  @MessagePattern({ cmd: AccountCommands.FIND_MANY })
  async findAllAccounts(
    @Payload() payload?: FindManyOptions<Account> & FinanceScope
  ) {
    return await this.accountService.findAll(
      await this.resolveScope(payload as Record<string, unknown>),
      this.extractFindManyOptions(payload)
    );
  }

  @MessagePattern({ cmd: AccountCommands.FIND })
  async findOneAccount(@Payload() payload: { id: string } & FinanceScope) {
    return this.ledgerOperation(async () =>
      this.accountService.findOne(
        payload.id,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: AccountCommands.UPDATE })
  async updateAccount(
    @Payload() payload: { id: string; data: UpdateAccountDto } & FinanceScope
  ) {
    return this.ledgerOperation(async () =>
      this.accountService.update(
        payload.id,
        payload.data,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: AccountCommands.DELETE })
  async removeAccount(@Payload() payload: { id: string } & FinanceScope) {
    return this.ledgerOperation(async () =>
      this.accountService.remove(
        payload.id,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: TransactionCommands.IMPORT })
  async importTransactions(
    @Payload() data: ImportTransactionsDto & FinanceScope
  ) {
    return this.ledgerOperation(async () => {
      const resolved = await this.withResolvedTenant(data);
      return this.transactionService.importTransactions(
        data,
        extractFinanceScope(resolved as unknown as Record<string, unknown>)!
      );
    });
  }

  // Transaction endpoints
  @MessagePattern({ cmd: TransactionCommands.CREATE })
  async createTransaction(@Payload() data: CreateTransactionDto) {
    return this.ledgerOperation(async () =>
      this.transactionService.create(await this.withResolvedTenant(data))
    );
  }

  @MessagePattern({ cmd: TransactionCommands.FIND_MANY })
  async findAllTransactions(
    @Payload() payload?: FindManyOptions<Transaction> & FinanceScope
  ) {
    return await this.transactionService.findAll(
      await this.resolveScope(payload as Record<string, unknown>),
      this.extractFindManyOptions(payload)
    );
  }

  @MessagePattern({ cmd: TransactionCommands.FIND })
  async findOneTransaction(@Payload() payload: { id: string } & FinanceScope) {
    return this.ledgerOperation(async () =>
      this.transactionService.findOne(
        payload.id,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: TransactionCommands.UPDATE })
  async updateTransaction(
    @Payload()
    payload: { id: string; data: UpdateTransactionDto } & FinanceScope
  ) {
    return this.ledgerOperation(async () =>
      this.transactionService.update(
        payload.id,
        payload.data,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: TransactionCommands.DELETE })
  async removeTransaction(@Payload() payload: { id: string } & FinanceScope) {
    return this.ledgerOperation(async () =>
      this.transactionService.remove(
        payload.id,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: FinanceBankingCommands.CAPABILITIES })
  bankCapabilities() {
    return { sandbox: bankEnabled() };
  }

  @MessagePattern({ cmd: FinanceBankingCommands.CREATE_CONNECTION })
  async createBankConnection(@Payload() payload: BankConnectionCreateDto) {
    return this.bankConnectionService.createConnection(
      await this.withResolvedTenant(payload)
    );
  }

  @MessagePattern({ cmd: FinanceBankingCommands.LIST_CONNECTIONS })
  async listBankConnections(@Payload() payload: FinanceScope) {
    return this.bankConnectionService.listConnections(
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinanceBankingCommands.SYNC_CONNECTION })
  async syncBankConnection(
    @Payload()
    payload: {
      connectionId: string;
      transactions?: CreateTransactionDto[];
    } & FinanceScope
  ) {
    return this.bankConnectionService.syncConnection(
      payload.connectionId,
      await this.resolveScope(payload as Record<string, unknown>),
      payload.transactions ?? []
    );
  }

  @MessagePattern({ cmd: FinanceBankingCommands.DISCONNECT_CONNECTION })
  async disconnectBankConnection(
    @Payload() payload: { connectionId: string } & FinanceScope
  ) {
    return this.bankConnectionService.disconnectConnection(
      payload.connectionId,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinanceBankingCommands.CREATE_LINK_TOKEN })
  async createBankLinkToken(
    @Payload() payload: BankConnectionLinkTokenDto & FinanceScope
  ) {
    await this.resolveScope(payload as unknown as Record<string, unknown>);
    return this.bankConnectionService.createLinkToken(
      payload as BankConnectionLinkTokenDto & {
        userId: string;
        profileId: string;
      }
    );
  }

  @MessagePattern({ cmd: FinanceBankingCommands.EXCHANGE_PUBLIC_TOKEN })
  async exchangePublicToken(
    @Payload() payload: BankConnectionExchangeDto & FinanceScope
  ) {
    return this.bankConnectionService.exchangePublicToken(
      await this.withResolvedTenant(payload)
    );
  }

  @MessagePattern({ cmd: FinanceBankingCommands.PROCESS_WEBHOOK })
  async processBankWebhook(@Payload() payload: Record<string, unknown>) {
    return this.bankConnectionService.processWebhook(payload);
  }

  @MessagePattern({ cmd: FinancialUtilitiesCommands.CREATE_INVOICE })
  async createFinancialInvoice(@Payload() payload: CreateFinancialInvoiceDto) {
    return this.financialUtilitiesService.createInvoice(
      await this.withResolvedTenant(payload)
    );
  }

  @MessagePattern({ cmd: FinancialUtilitiesCommands.LIST_INVOICES })
  async listFinancialInvoices(
    @Payload() payload?: FindManyOptions<FinancialInvoice> & FinanceScope
  ) {
    return this.financialUtilitiesService.listInvoices(
      await this.resolveScope(payload as Record<string, unknown>),
      this.extractFindManyOptions(payload)
    );
  }

  @MessagePattern({ cmd: FinancialUtilitiesCommands.GET_INVOICE })
  async getFinancialInvoice(@Payload() payload: { id: string } & FinanceScope) {
    return this.financialUtilitiesService.getInvoice(
      payload.id,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinancialUtilitiesCommands.UPDATE_INVOICE })
  async updateFinancialInvoice(
    @Payload()
    payload: { id: string; data: UpdateFinancialInvoiceDto } & FinanceScope
  ) {
    return this.financialUtilitiesService.updateInvoice(
      payload.id,
      payload.data,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinancialUtilitiesCommands.SEND_INVOICE })
  async sendFinancialInvoice(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    return this.financialUtilitiesService.sendInvoice(
      payload.id,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinancialUtilitiesCommands.VOID_INVOICE })
  async voidFinancialInvoice(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    return this.financialUtilitiesService.voidInvoice(
      payload.id,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinancialUtilitiesCommands.RECORD_INVOICE_PAYMENT })
  async recordFinancialInvoicePayment(
    @Payload()
    payload: {
      id: string;
      data: RecordFinancialInvoicePaymentDto;
    } & FinanceScope
  ) {
    return this.financialUtilitiesService.recordInvoicePayment(
      payload.id,
      payload.data,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinancialUtilitiesCommands.CREATE_CHECKOUT_SESSION })
  async createFinancialCheckoutSession(
    @Payload() payload: CreateFinancialCheckoutSessionDto
  ) {
    return this.financialUtilitiesService.createCheckoutSession(
      await this.withResolvedTenant(payload)
    );
  }

  @MessagePattern({ cmd: FinancialUtilitiesCommands.LIST_CHECKOUT_SESSIONS })
  async listFinancialCheckoutSessions(
    @Payload()
    payload?: FindManyOptions<FinancialCheckoutSession> & FinanceScope
  ) {
    return this.financialUtilitiesService.listCheckoutSessions(
      await this.resolveScope(payload as Record<string, unknown>),
      this.extractFindManyOptions(payload)
    );
  }

  @MessagePattern({ cmd: FinancialUtilitiesCommands.GET_CHECKOUT_SESSION })
  async getFinancialCheckoutSession(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    return this.financialUtilitiesService.getCheckoutSession(
      payload.id,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  // Inventory Item endpoints
  @MessagePattern({ cmd: InventoryItemCommands.CREATE })
  async createInventoryItem(@Payload() data: CreateInventoryItemDto) {
    return this.ledgerOperation(async () =>
      this.inventoryItemService.create(await this.withResolvedTenant(data))
    );
  }

  @MessagePattern({ cmd: InventoryItemCommands.FIND_MANY })
  async findAllInventoryItems(
    @Payload() payload?: FindManyOptions<InventoryItem> & FinanceScope
  ) {
    return await this.inventoryItemService.findAll(
      await this.resolveScope(payload as Record<string, unknown>),
      this.extractFindManyOptions(payload)
    );
  }

  @MessagePattern({ cmd: InventoryItemCommands.FIND })
  async findOneInventoryItem(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    return this.ledgerOperation(async () =>
      this.inventoryItemService.findOne(
        payload.id,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: InventoryItemCommands.UPDATE })
  async updateInventoryItem(
    @Payload()
    payload: { id: string; data: UpdateInventoryItemDto } & FinanceScope
  ) {
    return this.ledgerOperation(async () =>
      this.inventoryItemService.update(
        payload.id,
        payload.data,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: InventoryItemCommands.DELETE })
  async removeInventoryItem(@Payload() payload: { id: string } & FinanceScope) {
    return this.ledgerOperation(async () =>
      this.inventoryItemService.remove(
        payload.id,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  // Budget endpoints
  @MessagePattern({ cmd: BudgetCommands.CREATE })
  async createBudget(@Payload() data: CreateBudgetDto) {
    return await this.budgetService.create(await this.withResolvedTenant(data));
  }

  @MessagePattern({ cmd: BudgetCommands.FIND_MANY })
  async findAllBudgets(
    @Payload() payload?: FindManyOptions<Budget> & FinanceScope
  ) {
    return await this.budgetService.findAll(
      await this.resolveScope(payload as Record<string, unknown>),
      this.extractFindManyOptions(payload)
    );
  }

  @MessagePattern({ cmd: BudgetCommands.FIND })
  async findOneBudget(@Payload() payload: { id: string } & FinanceScope) {
    return this.ledgerOperation(async () =>
      this.budgetService.findOne(
        payload.id,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: BudgetCommands.UPDATE })
  async updateBudget(
    @Payload() payload: { id: string; data: UpdateBudgetDto } & FinanceScope
  ) {
    return this.ledgerOperation(async () =>
      this.budgetService.update(
        payload.id,
        payload.data,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: BudgetCommands.DELETE })
  async removeBudget(@Payload() payload: { id: string } & FinanceScope) {
    return this.ledgerOperation(async () =>
      this.budgetService.remove(
        payload.id,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: RecurringItemCommands.CREATE })
  async createRecurringItem(@Payload() data: CreateRecurringItemDto) {
    return this.ledgerOperation(async () =>
      this.recurringItemService.create(await this.withResolvedTenant(data))
    );
  }

  @MessagePattern({ cmd: RecurringItemCommands.FIND_MANY })
  async findAllRecurringItems(
    @Payload() payload?: FindManyOptions<RecurringItem> & FinanceScope
  ) {
    return await this.recurringItemService.findAll(
      await this.resolveScope(payload as Record<string, unknown>),
      this.extractFindManyOptions(payload)
    );
  }

  @MessagePattern({ cmd: RecurringItemCommands.FIND })
  async findOneRecurringItem(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    return this.ledgerOperation(async () =>
      this.recurringItemService.findOne(
        payload.id,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: RecurringItemCommands.UPDATE })
  async updateRecurringItem(
    @Payload()
    payload: { id: string; data: UpdateRecurringItemDto } & FinanceScope
  ) {
    return this.ledgerOperation(async () =>
      this.recurringItemService.update(
        payload.id,
        payload.data,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: RecurringItemCommands.DELETE })
  async removeRecurringItem(@Payload() payload: { id: string } & FinanceScope) {
    return this.ledgerOperation(async () =>
      this.recurringItemService.remove(
        payload.id,
        await this.resolveScope(payload as Record<string, unknown>)
      )
    );
  }

  @MessagePattern({ cmd: FinanceSummaryCommands.GET_WORKSPACE_SUMMARY })
  async getWorkspaceSummary(
    @Payload() payload: { workspace: FinanceWorkspace } & FinanceScope
  ) {
    return await this.financeSummaryService.getWorkspaceSummary(
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {},
      payload.workspace
    );
  }

  @MessagePattern({ cmd: FinanceSummaryCommands.GET_WORK_QUEUE })
  async getWorkQueue(
    @Payload() payload: { workspace: FinanceWorkspace } & FinanceScope
  ) {
    return await this.financeSummaryService.getWorkQueue(
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {},
      payload.workspace
    );
  }

  @MessagePattern({ cmd: FinanceSummaryCommands.GET_ONBOARDING_STATE })
  async getOnboardingState(@Payload() payload?: FinanceScope) {
    return await this.financeSummaryService.getOnboardingState(
      (await this.resolveScope((payload as Record<string, unknown>) ?? {})) ??
        {}
    );
  }

  @MessagePattern({ cmd: FinanceSummaryCommands.BOOTSTRAP })
  async bootstrapFinance(
    @Payload()
    payload: { data: BootstrapFinanceWorkspaceDto } & FinanceScope
  ) {
    return await this.financeSummaryService.bootstrap(
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {},
      payload.data
    );
  }

  @MessagePattern({ cmd: FinanceTenantCommands.GET_CURRENT_TENANT })
  async getCurrentTenant(@Payload() payload?: FinanceScope) {
    return await this.financeTenantService.getCurrentTenant(
      (await this.resolveScope((payload as Record<string, unknown>) ?? {})) ??
        {}
    );
  }

  @MessagePattern({ cmd: FinanceTenantCommands.CREATE_TENANT })
  async createTenant(
    @Payload() payload: CreateFinanceTenantDto & FinanceScope
  ) {
    return await this.financeTenantService.createTenant({
      ...payload,
      profileId: payload.profileId,
      appScope: payload.appScope,
    });
  }

  @MessagePattern({ cmd: FinanceTenantCommands.LIST_TENANTS })
  async listTenants(@Payload() payload?: FinanceScope) {
    return await this.financeTenantService.listTenants(
      (await this.resolveScope((payload as Record<string, unknown>) ?? {})) ??
        {}
    );
  }

  @MessagePattern({ cmd: FinanceTenantCommands.LIST_TENANT_MEMBERS })
  async listTenantMembers(@Payload() payload?: FinanceScope) {
    return await this.financeTenantService.listMembers(
      (await this.resolveScope((payload as Record<string, unknown>) ?? {})) ??
        {}
    );
  }

  @MessagePattern({ cmd: FinanceTenantCommands.CREATE_TENANT_MEMBER })
  async createTenantMember(
    @Payload() payload: CreateFinanceTenantMemberDto & FinanceScope
  ) {
    const scope =
      (await this.resolveScope(
        payload as unknown as Record<string, unknown>
      )) ?? {};
    return await this.financeTenantService.addMember(scope, {
      memberProfileId: payload.memberProfileId,
      role: payload.role,
    });
  }

  @MessagePattern({ cmd: FinanceTenantCommands.UPDATE_TENANT_MEMBER })
  async updateTenantMember(
    @Payload()
    payload: UpdateFinanceTenantMemberRoleDto &
      FinanceScope & { memberId: string }
  ) {
    return this.financeTenantService.updateMemberRole(
      (await this.resolveScope(
        payload as unknown as Record<string, unknown>
      )) ?? {},
      payload.memberId,
      { role: payload.role }
    );
  }

  @MessagePattern({ cmd: FinanceTenantCommands.REMOVE_TENANT_MEMBER })
  async removeTenantMember(
    @Payload() payload: FinanceScope & { memberId: string }
  ) {
    return this.financeTenantService.removeMember(
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {},
      payload.memberId
    );
  }

  // Fin Commander plan endpoints
  @MessagePattern({ cmd: FinCommanderPlanCommands.CREATE })
  async createFinCommanderPlan(@Payload() data: CreateFinCommanderPlanDto) {
    return await this.finCommanderPlanService.create(
      await this.withResolvedTenant(data)
    );
  }

  @MessagePattern({ cmd: FinCommanderPlanCommands.FIND_MANY })
  async findAllFinCommanderPlans(
    @Payload()
    payload?: FindManyOptions<FinCommanderPlanEntity> & FinanceScope
  ) {
    return await this.finCommanderPlanService.findAll(
      await this.resolveScope(payload as Record<string, unknown>),
      this.extractFindManyOptions(payload)
    );
  }

  @MessagePattern({ cmd: FinCommanderPlanCommands.FIND })
  async findOneFinCommanderPlan(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    return await this.finCommanderPlanService.findOne(
      payload.id,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinCommanderPlanCommands.UPDATE })
  async updateFinCommanderPlan(
    @Payload()
    payload: { id: string; data: UpdateFinCommanderPlanDto } & FinanceScope
  ) {
    return await this.finCommanderPlanService.update(
      payload.id,
      payload.data,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinCommanderPlanCommands.DELETE })
  async removeFinCommanderPlan(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    return await this.finCommanderPlanService.remove(
      payload.id,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinCommanderProjectionCommands.GET })
  async getFinCommanderCashFlowProjection(
    @Payload() payload: { planId: string } & FinanceScope
  ) {
    return await this.finCommanderProjectionService.getProjection(
      payload.planId,
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {}
    );
  }

  // Fin Commander goal endpoints
  @MessagePattern({ cmd: FinCommanderGoalCommands.CREATE })
  async createFinCommanderGoal(@Payload() data: CreateFinCommanderGoalDto) {
    const scopedData = await this.withResolvedTenant(data);
    await this.requireScopedFinCommanderPlan(scopedData.planId, scopedData);
    return await this.withFundingDirective(
      await this.finCommanderGoalService.create(scopedData),
      scopedData
    );
  }

  @MessagePattern({ cmd: FinCommanderGoalCommands.FIND_MANY })
  async findAllFinCommanderGoals(
    @Payload()
    payload?: FindManyOptions<FinCommanderGoalEntity> & FinanceScope
  ) {
    const scope =
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {};
    const goals = await this.finCommanderGoalService.findAll(
      scope,
      this.extractFindManyOptions(payload)
    );
    return await Promise.all(
      goals.map((goal) => this.withFundingDirective(goal, scope))
    );
  }

  @MessagePattern({ cmd: FinCommanderGoalCommands.FIND })
  async findOneFinCommanderGoal(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    const scope =
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {};
    const goal = await this.finCommanderGoalService.findOne(payload.id, scope);
    return goal ? await this.withFundingDirective(goal, scope) : null;
  }

  @MessagePattern({ cmd: FinCommanderGoalCommands.UPDATE })
  async updateFinCommanderGoal(
    @Payload()
    payload: { id: string; data: UpdateFinCommanderGoalDto } & FinanceScope
  ) {
    const scope =
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {};
    return await this.withFundingDirective(
      await this.finCommanderGoalService.update(
        payload.id,
        payload.data,
        scope
      ),
      scope
    );
  }

  @MessagePattern({ cmd: FinCommanderGoalCommands.DELETE })
  async removeFinCommanderGoal(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    return await this.finCommanderGoalService.remove(
      payload.id,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinCommanderGoalCommands.FUNDING_DIRECTIVE_PREVIEW })
  async previewFinCommanderFundingDirective(
    @Payload() payload: { goalId: string } & FinanceScope
  ) {
    return this.finCommanderFundingDirectiveService.preview(
      payload.goalId,
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {}
    );
  }

  @MessagePattern({ cmd: FinCommanderGoalCommands.FUNDING_DIRECTIVE_APPROVE })
  async approveFinCommanderFundingDirective(
    @Payload() payload: { goalId: string } & FinanceScope
  ) {
    return this.finCommanderFundingDirectiveService.approve(
      payload.goalId,
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {}
    );
  }

  @MessagePattern({ cmd: FinCommanderGoalCommands.FUNDING_DIRECTIVE_CANCEL })
  async cancelFinCommanderFundingDirective(
    @Payload() payload: { goalId: string } & FinanceScope
  ) {
    return this.finCommanderFundingDirectiveService.cancel(
      payload.goalId,
      (await this.resolveScope(payload as Record<string, unknown>)) ?? {}
    );
  }

  // Fin Commander scenario endpoints
  @MessagePattern({ cmd: FinCommanderScenarioCommands.CREATE })
  async createFinCommanderScenario(
    @Payload() data: CreateFinCommanderScenarioDto
  ) {
    const scopedData = await this.withResolvedTenant(data);
    await this.requireScopedFinCommanderPlan(scopedData.planId, scopedData);
    return await this.finCommanderScenarioService.create(scopedData);
  }

  @MessagePattern({ cmd: FinCommanderScenarioCommands.FIND_MANY })
  async findAllFinCommanderScenarios(
    @Payload()
    payload?: FindManyOptions<FinCommanderScenarioEntity> & FinanceScope
  ) {
    return await this.finCommanderScenarioService.findAll(
      await this.resolveScope(payload as Record<string, unknown>),
      this.extractFindManyOptions(payload)
    );
  }

  @MessagePattern({ cmd: FinCommanderScenarioCommands.FIND })
  async findOneFinCommanderScenario(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    return await this.finCommanderScenarioService.findOne(
      payload.id,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinCommanderScenarioCommands.UPDATE })
  async updateFinCommanderScenario(
    @Payload()
    payload: {
      id: string;
      data: UpdateFinCommanderScenarioDto;
    } & FinanceScope
  ) {
    return await this.finCommanderScenarioService.update(
      payload.id,
      payload.data,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern({ cmd: FinCommanderScenarioCommands.DELETE })
  async removeFinCommanderScenario(
    @Payload() payload: { id: string } & FinanceScope
  ) {
    return await this.finCommanderScenarioService.remove(
      payload.id,
      await this.resolveScope(payload as Record<string, unknown>)
    );
  }

  @MessagePattern(VAULT_VERIFY_ESCROW_OTP)
  async verifyEscrowWireOtp(
    @Payload() payload: WireVerificationRequestDto
  ): Promise<WireInstructionResponseDto> {
    if (!this.vaultEscrowService) {
      throw new Error('VaultEscrowService is not configured');
    }
    return await this.vaultEscrowService.verifyAndRevealWire(payload);
  }

  @MessagePattern(VAULT_ISSUE_TOKEN)
  async issueVaultToken(
    @Payload() payload: VaultTokenIssueInput
  ): Promise<VaultTokenIssueResult> {
    if (!this.vaultTokenService) {
      throw new Error('VaultTokenService is not configured');
    }
    const issuedBy =
      typeof (payload as { issuedBy?: unknown })?.issuedBy === 'string'
        ? (payload as { issuedBy: string }).issuedBy
        : undefined;
    const token = await this.vaultTokenService.issue({ ...payload, issuedBy });
    const claims = await this.vaultTokenService.validate({ token });
    return {
      token,
      jti: claims.jti,
      tenantId: claims.tenantId,
      documentId: claims.documentId,
      purpose: claims.purpose,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    };
  }

  @MessagePattern(VAULT_VALIDATE_TOKEN)
  async validateVaultToken(
    @Payload() payload: VaultTokenCheckInput
  ): Promise<VaultTokenClaims> {
    if (!this.vaultTokenService) {
      throw new Error('VaultTokenService is not configured');
    }
    return await this.vaultTokenService.validate(payload);
  }

  @MessagePattern(VAULT_CONSUME_TOKEN)
  async consumeVaultToken(
    @Payload() payload: VaultTokenCheckInput
  ): Promise<VaultTokenClaims> {
    if (!this.vaultTokenService) {
      throw new Error('VaultTokenService is not configured');
    }
    return await this.vaultTokenService.consume(payload);
  }

  @MessagePattern(VAULT_REVOKE_TOKEN)
  async revokeVaultToken(
    @Payload() payload: { token: string }
  ): Promise<VaultTokenClaims> {
    if (!this.vaultTokenService) {
      throw new Error('VaultTokenService is not configured');
    }
    return await this.vaultTokenService.revoke(payload?.token);
  }

  @MessagePattern(VAULT_REGISTER_ESCROW)
  async registerVaultEscrow(
    @Payload() payload: RegisterEscrowInput
  ): Promise<EscrowEnrollmentResult> {
    if (!this.vaultEscrowService) {
      throw new Error('VaultEscrowService is not configured');
    }
    const enrolled = await this.vaultEscrowService.registerEscrowRecord(
      (payload ?? {}) as RegisterEscrowInput
    );
    return {
      token: enrolled.token,
      enrollmentUri: enrolled.enrollmentUri,
      enrollmentExpiresAt: enrolled.enrollmentExpiresAt.toISOString(),
    };
  }

  @MessagePattern(VAULT_REQUEST_WIRE_SMS_OTP)
  async requestWireSmsOtp(
    @Payload() payload: WireSmsOtpRequest
  ): Promise<WireSmsOtpResult> {
    if (!this.vaultEscrowService) {
      throw new Error('VaultEscrowService is not configured');
    }
    const issued = await this.vaultEscrowService.requestWireSmsOtp(
      (payload ?? {}) as WireSmsOtpRequest
    );
    return {
      expiresAt: issued.expiresAt.toISOString(),
      messageId: issued.messageId,
    };
  }

  @MessagePattern(VAULT_VERIFY_TWILIO_PROVIDER)
  async verifyTwilioProvider(): Promise<TwilioProviderStatus> {
    if (!this.vaultEscrowService) {
      throw new Error('VaultEscrowService is not configured');
    }
    return await this.vaultEscrowService.verifyTwilioProvider();
  }
}
