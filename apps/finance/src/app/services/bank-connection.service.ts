import { FinanceTenantService } from './finance-tenant.service';
import { openToken, sealToken, requireBank } from './bank-token';
import { currencyCode, sumMoney } from './exact-money';
import { RpcException } from '@nestjs/microservices';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Account, BankConnection, LinkedBankAccount } from '../../entities';
import { Repository } from 'typeorm';
import {
  BankConnectionCreateDto,
  BankConnectionExchangeDto,
  BankConnectionDto,
  BankConnectionLinkTokenDto,
  BankConnectionStatus,
  BankLinkTokenResponseDto,
  BankSyncResultDto,
  BankSyncSourceType,
  BankTransactionReviewStatus,
  CreateTransactionDto,
} from '@optimistic-tanuki/models';
import { AccountService } from './account.service';
import { TransactionService } from './transaction.service';
import { PlaidBankProviderService } from './plaid-bank-provider.service';
import {
  FinanceScope,
  withScopeWhere,
  withScopedFindManyOptions,
  withScopedFindOneOptions,
} from './finance-scope';

@Injectable()
export class BankConnectionService {
  constructor(
    @Inject(getRepositoryToken(BankConnection))
    private readonly connectionRepo: Repository<BankConnection>,
    private readonly tenants: FinanceTenantService,
    private readonly accountService: AccountService,
    private readonly transactionService: TransactionService,
    private readonly plaidProvider: PlaidBankProviderService
  ) {}

  // A TypeScript return annotation alone does not remove entity fields from RPC responses.
  private publicConnection(connection: BankConnection): BankConnectionDto {
    const {
      id,
      provider,
      status,
      institutionId,
      institutionName,
      lastSuccessfulSyncAt,
      lastAttemptedSyncAt,
      isActive,
    } = connection;
    return {
      id,
      provider,
      status,
      institutionId,
      institutionName,
      lastSuccessfulSyncAt,
      lastAttemptedSyncAt,
      isActive,
      ...(connection.lastError
        ? { lastError: 'Bank sync failed. Please retry.' }
        : {}),
      linkedAccounts: (connection.linkedAccounts ?? []).map(
        ({
          id,
          connectionId,
          financeAccountId,
          providerAccountId,
          name,
          mask,
          subtype,
          providerType,
          isActive,
        }) => ({
          id,
          connectionId,
          financeAccountId,
          providerAccountId,
          name,
          mask,
          subtype,
          providerType,
          isActive,
        })
      ),
    };
  }

  async createLinkToken(
    payload: BankConnectionLinkTokenDto & {
      userId: string;
      profileId: string;
    }
  ): Promise<BankLinkTokenResponseDto> {
    requireBank();
    if (payload.connectionId) {
      const connection = await this.findConnection(
        payload.connectionId,
        payload
      );
      if (!connection?.isActive) throw new NotFoundException();
      return this.plaidProvider.createLinkToken(
        payload,
        openToken(connection.accessToken, connection)
      );
    }
    return this.plaidProvider.createLinkToken(payload);
  }

  async exchangePublicToken(
    payload: BankConnectionExchangeDto & FinanceScope
  ): Promise<BankConnectionDto> {
    requireBank();
    const exchange = await this.plaidProvider.exchangePublicToken(payload);
    let linked: BankConnectionDto;
    try {
      linked = await this.createConnection({
        provider: payload.provider,
        publicToken: payload.publicToken,
        workspace: payload.workspace,
        status: BankConnectionStatus.HEALTHY,
        itemId: exchange.itemId,
        accessToken: exchange.accessToken,
        institutionId: exchange.institutionId,
        institutionName: exchange.institutionName,
        accounts: exchange.accounts,
        userId: payload.userId!,
        profileId: payload.profileId!,
        tenantId: payload.tenantId!,
        appScope: payload.appScope!,
      });
    } catch (error) {
      await this.plaidProvider.removeItem(exchange.accessToken);
      throw error;
    }
    // Keep a recoverable link if the provider is still preparing history.
    try {
      await this.syncConnection(linked.id, payload, []);
    } catch {
      return {
        ...linked,
        status: BankConnectionStatus.SYNC_ERROR,
        lastError: 'First sync failed. Please retry.',
      };
    }
    const updated = await this.findConnection(linked.id, payload);
    return updated ? this.publicConnection(updated) : linked;
  }

  async listConnections(scope: FinanceScope): Promise<BankConnectionDto[]> {
    const connections = await this.connectionRepo.find(
      withScopedFindManyOptions(scope, {
        relations: {
          linkedAccounts: true,
        },
      })
    );
    return connections.map((connection) => this.publicConnection(connection));
  }

  async findConnection(
    id: string,
    scope: FinanceScope
  ): Promise<BankConnection | null> {
    return this.connectionRepo.findOne(
      withScopedFindOneOptions(id, scope, {
        relations: {
          linkedAccounts: true,
        },
      })
    );
  }

  async createConnection(
    payload: BankConnectionCreateDto
  ): Promise<BankConnectionDto> {
    requireBank();
    if (payload.provider !== 'plaid' || !payload.accounts?.length)
      throw new BadRequestException('Select a supported bank account.');
    return this.connectionRepo.manager.transaction(async (manager) => {
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [JSON.stringify(['bank-link', payload.tenantId, payload.profileId])]
      );
      const connections = manager.getRepository(BankConnection);
      const links = manager.getRepository(LinkedBankAccount);
      const accounts = this.accountService.forManager(manager);
      const connection = await connections.save(
        connections.create({
          provider: payload.provider,
          itemId: payload.itemId,
          accessToken: sealToken(payload.accessToken, payload),
          institutionId: payload.institutionId,
          institutionName: payload.institutionName,
          status: payload.status,
          userId: payload.userId,
          profileId: payload.profileId,
          tenantId: payload.tenantId,
          appScope: payload.appScope,
        })
      );

      const linkedAccounts: LinkedBankAccount[] = [];
      for (const providerAccount of payload.accounts) {
        let financeAccount = await manager.getRepository(Account).findOne({
          where: {
            providerAccountId: providerAccount.providerAccountId,
            userId: payload.userId,
            profileId: payload.profileId,
            appScope: payload.appScope,
            tenantId: payload.tenantId,
          },
        });

        if (financeAccount)
          throw new BadRequestException(
            'Account already linked. Use reconnect.'
          );
        financeAccount = await accounts.create({
          name: providerAccount.name,
          type: 'bank',
          balance: providerAccount.balance,
          currency: providerAccount.currency,
          workspace: payload.workspace,
          userId: payload.userId,
          profileId: payload.profileId,
          tenantId: payload.tenantId,
          appScope: payload.appScope,
          providerConnectionId: connection.id,
          providerAccountId: providerAccount.providerAccountId,
          institutionName: payload.institutionName,
        });

        linkedAccounts.push(
          links.create({
            connectionId: connection.id,
            financeAccountId: financeAccount.id,
            providerAccountId: providerAccount.providerAccountId,
            name: providerAccount.name,
            mask: providerAccount.mask ?? null,
            subtype: providerAccount.subtype ?? null,
            providerType: providerAccount.type ?? null,
          })
        );
      }

      if (linkedAccounts.length) {
        await links.save(linkedAccounts);
      }

      return this.publicConnection({ ...connection, linkedAccounts });
    });
  }

  async disconnectConnection(
    id: string,
    scope: FinanceScope
  ): Promise<BankConnectionDto> {
    const existing = await this.findConnection(id, scope);
    if (!existing) {
      throw new NotFoundException(`Bank connection with ID ${id} not found`);
    }

    if (!existing.isActive) return this.publicConnection(existing);
    await this.plaidProvider.removeItem(
      openToken(existing.accessToken, existing)
    );
    await this.connectionRepo.update(id, {
      status: BankConnectionStatus.DISCONNECTED,
      isActive: false,
      accessToken: '',
      lastCursor: null,
      lastError: null,
    });

    const updated = await this.findConnection(id, scope);
    if (!updated) {
      throw new NotFoundException(`Bank connection with ID ${id} not found`);
    }
    return this.publicConnection(updated);
  }

  async syncConnection(
    id: string,
    scope: FinanceScope,
    transactions: CreateTransactionDto[]
  ): Promise<BankSyncResultDto> {
    const connection = await this.findConnection(id, scope);
    if (
      !connection?.isActive ||
      connection.status === BankConnectionStatus.DISCONNECTED ||
      !connection.accessToken
    ) {
      throw new NotFoundException(`Bank connection with ID ${id} not found`);
    }

    if (transactions.length)
      throw new BadRequestException('Only provider sync is accepted.');
    const token = openToken(connection.accessToken, connection);
    await this.connectionRepo.update(id, { lastAttemptedSyncAt: new Date() });
    try {
      const feed = await this.plaidProvider.syncTransactions(
        token,
        connection.lastCursor
      );
      const snapshots = await this.plaidProvider.getAccounts(token);
      return await this.connectionRepo.manager.transaction(async (manager) => {
        const connections = manager.getRepository(BankConnection);
        const locked = await connections.findOne({
          where: withScopeWhere<BankConnection>({ id, isActive: true }, scope),
          lock: { mode: 'pessimistic_write' },
        });
        if (
          !locked ||
          locked.lastCursor !== connection.lastCursor ||
          locked.accessToken !== connection.accessToken
        )
          throw new Error('Stale bank sync.');
        const links = await manager.getRepository(LinkedBankAccount).find({
          where: { connectionId: id, isActive: true },
          order: { financeAccountId: 'ASC' },
        });
        if (!links.length) throw new Error('Missing linked accounts.');
        const accounts = manager.getRepository(Account);
        const mapped = new Map<string, Account>();
        for (const link of links) {
          const account = await accounts.findOne({
            where: withScopeWhere<Account>(
              {
                id: link.financeAccountId,
                providerConnectionId: id,
                isActive: true,
              },
              scope
            ),
            lock: { mode: 'pessimistic_write' },
          });
          const snapshot = snapshots.find(
            (s) => s.providerAccountId === link.providerAccountId
          );
          if (
            !account ||
            !snapshot ||
            !currencyCode(snapshot.currency) ||
            currencyCode(snapshot.currency) !== currencyCode(account.currency)
          )
            throw new Error('Account snapshot mismatch.');
          mapped.set(link.providerAccountId, account);
        }
        const entries = feed.transactions.map((t) => {
          const account = mapped.get(t.providerAccountId);
          if (!account || !t.externalTransactionId)
            throw new Error('Unknown provider transaction.');
          return {
            accountId: account.id,
            amount: Math.abs(t.amount),
            type: t.type,
            category: t.category,
            description: t.description,
            transactionDate: t.transactionDate,
            isRecurring: false,
            workspace: account.workspace,
            sourceProvider: 'plaid',
            sourceType: BankSyncSourceType.BANK_SYNC,
            externalTransactionId: t.externalTransactionId,
            pending: t.pending,
            reviewStatus: t.pending
              ? BankTransactionReviewStatus.NEEDS_REVIEW
              : BankTransactionReviewStatus.REVIEWED,
          };
        });
        const result = await this.transactionService
          .forManager(manager)
          .syncBankFeed(id, scope, entries, {
            accountIds: links.map((l) => l.financeAccountId),
            removedIds: feed.removedIds,
            useProviderBalances: true,
          });
        // The current snapshot already includes posted history, including later backfill pages.
        for (const [providerId, account] of mapped) {
          const snapshot = snapshots.find(
            (s) => s.providerAccountId === providerId
          )!;
          await accounts.update(account.id, {
            balance: sumMoney([snapshot.balance]),
          });
        }
        await connections.update(id, {
          lastSuccessfulSyncAt: new Date(),
          status: BankConnectionStatus.HEALTHY,
          lastError: null,
          lastCursor: feed.nextCursor,
          accessToken: sealToken(token, locked),
        });
        return result;
      });
    } catch {
      await this.connectionRepo.update(
        { id, isActive: true, accessToken: connection.accessToken },
        {
          status: BankConnectionStatus.SYNC_ERROR,
          lastError: 'Bank sync failed. Please retry.',
        }
      );
      throw new BadRequestException('Bank sync failed. Please retry.');
    }
  }

  async processWebhook(
    payload: Record<string, unknown>
  ): Promise<{ accepted: true }> {
    let event: Record<string, unknown>;
    try {
      if (
        typeof payload.raw !== 'string' ||
        typeof payload.signature !== 'string'
      )
        throw new Error();
      event = await this.plaidProvider.verifyWebhook(
        payload.raw,
        payload.signature
      );
    } catch {
      throw new RpcException({
        statusCode: 401,
        message: 'Invalid bank notification.',
      });
    }
    if (typeof event.item_id !== 'string' || !event.item_id)
      return { accepted: true };
    const connection = await this.connectionRepo.findOne({
      where: { itemId: event.item_id, isActive: true },
    });
    if (!connection) return { accepted: true };
    const { userId, profileId, tenantId, appScope } = connection;
    await this.tenants.assertTenantAccess(profileId, tenantId);
    if (
      event.webhook_type === 'TRANSACTIONS' &&
      event.webhook_code === 'SYNC_UPDATES_AVAILABLE'
    ) {
      await this.syncConnection(
        connection.id,
        { userId, profileId, tenantId, appScope },
        []
      );
    } else if (
      event.webhook_type === 'ITEM' &&
      typeof event.webhook_code === 'string' &&
      ['ERROR', 'LOGIN_REPAIRED', 'PENDING_EXPIRATION'].includes(
        event.webhook_code
      )
    ) {
      await this.connectionRepo.update(
        { id: connection.id, isActive: true },
        { status: this.plaidProvider.mapWebhookStatus(event.webhook_code) }
      );
    }
    return { accepted: true };
  }
}
