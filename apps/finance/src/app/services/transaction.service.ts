import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Transaction } from '../../entities/transaction.entity';
import {
  EntityManager,
  In,
  Repository,
  FindOneOptions,
  FindManyOptions,
} from 'typeorm';
import {
  BankSyncResultDto,
  BankSyncSourceType,
  BankTransactionReviewStatus,
  CreateTransactionDto,
  ImportTransactionsDto,
  UpdateTransactionDto,
} from '@optimistic-tanuki/models';
import { AccountService } from './account.service';
import { currencyCode, sumMoney } from './exact-money';
import DOMPurify from 'isomorphic-dompurify';
import {
  FinanceScope,
  withScopeWhere,
  withScopedFindManyOptions,
  withScopedFindOneOptions,
} from './finance-scope';

@Injectable()
export class TransactionService {
  constructor(
    @Inject(getRepositoryToken(Transaction))
    private readonly transactionRepo: Repository<Transaction>,
    private readonly accountService: AccountService
  ) {}

  forManager(manager: EntityManager) {
    return new TransactionService(
      manager.getRepository(Transaction),
      this.accountService.forManager(manager)
    );
  }

  private write<T>(
    operation: (ledger: TransactionService) => Promise<T>
  ): Promise<T> {
    return this.transactionRepo.manager.transaction((manager) =>
      operation(this.forManager(manager))
    );
  }

  private sanitizeContent(content: string): string {
    return DOMPurify.sanitize(content, {
      ALLOWED_TAGS: [],
      ALLOWED_ATTR: [],
    });
  }

  private toScope(
    data:
      | Pick<
          CreateTransactionDto,
          'userId' | 'profileId' | 'appScope' | 'tenantId'
        >
      | FinanceScope
  ): FinanceScope {
    return {
      userId: data.userId,
      profileId: data.profileId,
      tenantId: data.tenantId,
      appScope: data.appScope,
    };
  }

  private signedAmount(amount: number, type: string): number {
    const exact = sumMoney([amount]);
    if (exact < 0 || (type !== 'credit' && type !== 'debit')) {
      throw new BadRequestException(
        'Use a nonnegative amount and a credit or debit direction.'
      );
    }
    return type === 'credit' ? exact : -exact;
  }

  async create(
    createTransactionDto: CreateTransactionDto
  ): Promise<Transaction> {
    return this.write((ledger) => ledger.insertEntry(createTransactionDto));
  }

  private async insertEntry(
    createTransactionDto: CreateTransactionDto,
    snapshot = false
  ): Promise<Transaction> {
    const amount = this.signedAmount(
      createTransactionDto.amount,
      createTransactionDto.type
    );
    const transaction = this.transactionRepo.create({
      ...this.toScope(createTransactionDto),
      accountId: createTransactionDto.accountId,
      amount: createTransactionDto.amount,
      type: createTransactionDto.type,
      workspace: createTransactionDto.workspace,
      transactionDate: createTransactionDto.transactionDate,
      isRecurring: createTransactionDto.isRecurring,
      reference: createTransactionDto.reference
        ? this.sanitizeContent(createTransactionDto.reference)
        : undefined,
      description: createTransactionDto.description
        ? this.sanitizeContent(createTransactionDto.description)
        : undefined,
      category: createTransactionDto.category
        ? this.sanitizeContent(createTransactionDto.category)
        : undefined,
      payeeOrVendor: createTransactionDto.payeeOrVendor
        ? this.sanitizeContent(createTransactionDto.payeeOrVendor)
        : undefined,
      transferType: createTransactionDto.transferType ?? undefined,
      sourceType: createTransactionDto.sourceType ?? BankSyncSourceType.MANUAL,
      sourceProvider: createTransactionDto.sourceProvider ?? undefined,
      externalTransactionId:
        createTransactionDto.externalTransactionId ?? undefined,
      pending: createTransactionDto.pending ?? false,
      reviewStatus:
        createTransactionDto.reviewStatus ??
        BankTransactionReviewStatus.NEEDS_REVIEW,
    });

    if (!snapshot)
      await this.accountService.updateBalance(
        createTransactionDto.accountId,
        amount,
        this.toScope(createTransactionDto)
      );

    return this.transactionRepo.save(transaction);
  }

  async findAll(
    scope?: FinanceScope,
    options?: FindManyOptions<Transaction>
  ): Promise<Transaction[]> {
    return await this.transactionRepo.find(
      withScopedFindManyOptions(scope, options)
    );
  }

  async findOne(
    id: string,
    scope?: FinanceScope,
    options?: FindOneOptions<Transaction>
  ): Promise<Transaction | null> {
    return await this.transactionRepo.findOne(
      withScopedFindOneOptions(id, scope, options)
    );
  }

  async update(
    id: string,
    updateTransactionDto: UpdateTransactionDto,
    scope?: FinanceScope
  ): Promise<Transaction> {
    return this.write((ledger) =>
      ledger.editEntry(id, updateTransactionDto, scope)
    );
  }

  private async editEntry(
    id: string,
    updateTransactionDto: UpdateTransactionDto,
    scope?: FinanceScope,
    mode: 'manual' | 'feed' | 'snapshot' = 'manual'
  ): Promise<Transaction> {
    const transaction = await this.findOne(id, scope, {
      lock: { mode: 'pessimistic_write' },
    });
    if (!transaction) {
      throw new NotFoundException(`Transaction with ID ${id} not found`);
    }

    if (
      mode === 'manual' &&
      transaction.sourceType === BankSyncSourceType.BANK_SYNC
    ) {
      const immutable = [
        'accountId',
        'type',
        'externalTransactionId',
        'sourceType',
        'sourceProvider',
        'workspace',
      ] as const;
      if (
        immutable.some(
          (key) =>
            updateTransactionDto[key] !== undefined &&
            updateTransactionDto[key] !== transaction[key]
        ) ||
        (updateTransactionDto.amount !== undefined &&
          Number(updateTransactionDto.amount) !== Number(transaction.amount))
      ) {
        throw new BadRequestException(
          'Provider transaction values are read-only.'
        );
      }
    }
    const updatedData: Partial<Transaction> = {};
    if (updateTransactionDto.amount !== undefined) {
      updatedData.amount = updateTransactionDto.amount;
    }
    if (updateTransactionDto.type) {
      updatedData.type = updateTransactionDto.type;
    }
    if (updateTransactionDto.accountId) {
      updatedData.accountId = updateTransactionDto.accountId;
    }
    if (updateTransactionDto.description !== undefined) {
      updatedData.description = updateTransactionDto.description
        ? this.sanitizeContent(updateTransactionDto.description)
        : null;
    }
    if (updateTransactionDto.category) {
      updatedData.category = this.sanitizeContent(
        updateTransactionDto.category
      );
    }
    if (updateTransactionDto.payeeOrVendor !== undefined) {
      updatedData.payeeOrVendor = updateTransactionDto.payeeOrVendor
        ? this.sanitizeContent(updateTransactionDto.payeeOrVendor)
        : null;
    }
    if (updateTransactionDto.transferType !== undefined) {
      updatedData.transferType = updateTransactionDto.transferType ?? null;
    }
    if (updateTransactionDto.sourceType !== undefined) {
      updatedData.sourceType = updateTransactionDto.sourceType;
    }
    if (updateTransactionDto.sourceProvider !== undefined) {
      updatedData.sourceProvider = updateTransactionDto.sourceProvider ?? null;
    }
    if (updateTransactionDto.externalTransactionId !== undefined) {
      updatedData.externalTransactionId =
        updateTransactionDto.externalTransactionId ?? null;
    }
    if (updateTransactionDto.pending !== undefined) {
      updatedData.pending = updateTransactionDto.pending;
    }
    if (updateTransactionDto.reviewStatus !== undefined) {
      updatedData.reviewStatus = updateTransactionDto.reviewStatus;
    }
    if (updateTransactionDto.transactionDate) {
      updatedData.transactionDate = updateTransactionDto.transactionDate;
    }
    if (updateTransactionDto.reference !== undefined) {
      updatedData.reference = updateTransactionDto.reference
        ? this.sanitizeContent(updateTransactionDto.reference)
        : null;
    }
    if (updateTransactionDto.isRecurring !== undefined) {
      updatedData.isRecurring = updateTransactionDto.isRecurring;
    }
    if (updateTransactionDto.workspace) {
      updatedData.workspace = updateTransactionDto.workspace;
    }

    const nextAccountId = updatedData.accountId ?? transaction.accountId;
    const nextType = updatedData.type ?? transaction.type;
    const nextAmount = Number(updatedData.amount ?? transaction.amount);
    const previousSignedAmount = this.signedAmount(
      Number(transaction.amount),
      transaction.type
    );
    const nextSignedAmount = this.signedAmount(nextAmount, nextType);

    if (mode !== 'snapshot' && transaction.accountId !== nextAccountId) {
      // Opposite moves must take account locks in the same order.
      const changes: [string, number][] = [
        [transaction.accountId, -previousSignedAmount],
        [nextAccountId, nextSignedAmount],
      ];
      for (const [accountId, delta] of changes.sort(([a], [b]) =>
        a.localeCompare(b)
      )) {
        await this.accountService.updateBalance(accountId, delta, scope);
      }
    } else if (
      mode !== 'snapshot' &&
      previousSignedAmount !== nextSignedAmount
    ) {
      await this.accountService.updateBalance(
        transaction.accountId,
        sumMoney([nextSignedAmount, -previousSignedAmount]),
        scope
      );
    }

    await this.transactionRepo.update(id, updatedData);
    return await this.findOne(id, scope);
  }

  async remove(id: string, scope?: FinanceScope): Promise<void> {
    return this.write((ledger) => ledger.deleteEntry(id, scope));
  }

  private async deleteEntry(
    id: string,
    scope?: FinanceScope,
    snapshot = false
  ): Promise<void> {
    const transaction = await this.findOne(id, scope, {
      lock: { mode: 'pessimistic_write' },
    });
    if (!transaction) {
      throw new NotFoundException(`Transaction with ID ${id} not found`);
    }

    const amount = -this.signedAmount(
      Number(transaction.amount),
      transaction.type
    );
    if (!snapshot)
      await this.accountService.updateBalance(
        transaction.accountId,
        amount,
        scope
      );

    await this.transactionRepo.delete(id);
  }

  async importTransactions(
    batch: ImportTransactionsDto,
    scope: FinanceScope
  ): Promise<BankSyncResultDto> {
    const rows = batch.transactions;
    if (
      !scope.profileId ||
      !scope.userId ||
      !scope.tenantId ||
      !rows?.length ||
      rows.length > 500 ||
      !rows[0].accountId
    ) {
      throw new BadRequestException(
        'Select one account and import between 1 and 500 transactions.'
      );
    }
    return this.write(async (ledger) => {
      // Lock before checking fingerprints so simultaneous retries cannot both insert.
      const account = await ledger.accountService.findOne(
        rows[0].accountId,
        scope,
        { lock: { mode: 'pessimistic_write' } }
      );
      if (!account?.isActive) throw new NotFoundException();
      if (
        !currencyCode(account.currency) ||
        currencyCode(account.currency) !== batch.currency
      ) {
        throw new BadRequestException(
          'The selected account currency has changed. Review the statement again.'
        );
      }
      const entries = rows.map((row) => {
        const date = new Date(row.transactionDate);
        if (
          row.accountId !== account.id ||
          row.workspace !== account.workspace ||
          !Number.isFinite(date.getTime()) ||
          !Number.isFinite(row.amount) ||
          row.amount < 0 ||
          !['credit', 'debit'].includes(row.type) ||
          !row.description?.trim()
        ) {
          throw new BadRequestException(
            'Invalid statement row or account. Review the statement again.'
          );
        }
        return {
          accountId: account.id,
          workspace: account.workspace,
          amount: sumMoney([row.amount]),
          type: row.type,
          category: row.category,
          description: row.description.trim(),
          payeeOrVendor: row.payeeOrVendor,
          transactionDate: date,
          isRecurring: false,
        };
      });
      // Include the row position so identical purchases within one statement survive.
      const digest = createHash('sha256')
        .update(JSON.stringify(entries))
        .digest('hex');
      const ids = entries.map((_, i) => 'csv:' + digest + ':' + i);
      const existing = await ledger.transactionRepo.find({
        select: { externalTransactionId: true },
        where: withScopeWhere<Transaction>(
          {
            accountId: account.id,
            sourceType: BankSyncSourceType.IMPORT,
            externalTransactionId: In(ids),
          },
          scope
        ),
      });
      const seen = new Set(existing.map((row) => row.externalTransactionId));
      let added = 0;
      for (const [index, entry] of entries.entries()) {
        if (seen.has(ids[index])) continue;
        await ledger.insertEntry({
          ...entry,
          ...ledger.toScope(scope),
          sourceType: BankSyncSourceType.IMPORT,
          sourceProvider: 'csv',
          externalTransactionId: ids[index],
        });
        added++;
      }
      return { added, modified: 0, removed: 0 };
    });
  }

  async syncBankFeed(
    _connectionId: string,
    scope: FinanceScope,
    transactions: CreateTransactionDto[],
    changes?: {
      accountIds: string[];
      removedIds: string[];
      useProviderBalances?: boolean;
    }
  ): Promise<BankSyncResultDto> {
    if (!transactions.length && !changes?.removedIds.length)
      return { added: 0, modified: 0, removed: 0 };
    return this.write(async (ledger) => {
      // Existing rows have no unique external-ID constraint. Serialize feed
      // replays for this ledger, including the first insert of an unseen ID.
      const key = JSON.stringify([
        scope.tenantId,
        scope.appScope ?? 'finance',
        scope.userId,
        scope.profileId,
      ]);
      await ledger.transactionRepo.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [key]
      );
      let added = 0;
      let modified = 0;
      let removed = 0;
      const feedScope = withScopeWhere<Transaction>(
        {
          sourceType: BankSyncSourceType.BANK_SYNC,
          ...(changes ? { accountId: In(changes.accountIds) } : {}),
        },
        { ...scope, appScope: scope.appScope ?? 'finance' }
      );
      for (const input of transactions) {
        const entry = {
          ...input,
          ...this.toScope(scope),
          sourceType: BankSyncSourceType.BANK_SYNC,
        };
        const existing =
          input.externalTransactionId &&
          (await ledger.transactionRepo.findOne({
            where: {
              ...feedScope,
              externalTransactionId: input.externalTransactionId,
            },
            lock: { mode: 'pessimistic_write' },
          }));
        if (existing) {
          await ledger.editEntry(
            existing.id,
            entry,
            scope,
            changes?.useProviderBalances ? 'snapshot' : 'feed'
          );
          modified++;
        } else {
          await ledger.insertEntry(entry, changes?.useProviderBalances);
          added++;
        }
      }
      for (const externalTransactionId of changes?.removedIds ?? []) {
        if (!externalTransactionId)
          throw new BadRequestException('Missing removed transaction ID.');
        const existing = await ledger.transactionRepo.findOne({
          where: { ...feedScope, externalTransactionId },
          lock: { mode: 'pessimistic_write' },
        });
        if (existing) {
          await ledger.deleteEntry(
            existing.id,
            scope,
            changes?.useProviderBalances
          );
          removed++;
        }
      }
      return { added, modified, removed };
    });
  }
}
