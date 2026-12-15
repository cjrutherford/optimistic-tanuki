import { FinanceTenantService } from './finance-tenant.service';
import { sealToken } from './bank-token';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Account, BankConnection, LinkedBankAccount } from '../../entities';
import { BankConnectionService } from './bank-connection.service';
import { AccountService } from './account.service';
import { PlaidBankProviderService } from './plaid-bank-provider.service';
import { TransactionService } from './transaction.service';

jest.mock('isomorphic-dompurify', () => ({
  __esModule: true,
  default: {
    sanitize: jest.fn((value: string) => value),
  },
}));

describe('BankConnectionService', () => {
  let service: BankConnectionService;
  let connectionRepo: jest.Mocked<Repository<BankConnection>>;
  let linkedAccountRepo: jest.Mocked<Repository<LinkedBankAccount>>;
  let accountRepo: jest.Mocked<Repository<Account>>;
  let accountService: { create: jest.Mock };
  let transactionService: { syncBankFeed: jest.Mock };
  let plaidProvider: {
    createLinkToken: jest.Mock;
    exchangePublicToken: jest.Mock;
    syncTransactions: jest.Mock;
    removeItem: jest.Mock;
    mapWebhookStatus: jest.Mock;
  };

  const mockRepoFactory = () => ({
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
  });

  const originalEnv = process.env;
  afterEach(() => {
    process.env = originalEnv;
  });
  const owner = {
    userId: 'user-1',
    profileId: 'profile-1',
    tenantId: 'tenant-1',
    appScope: 'finance',
    itemId: 'item-1',
  };
  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      PLAID_ENV: 'sandbox',
      PLAID_CLIENT_ID: 'fixture',
      PLAID_SECRET: 'fixture',
      FINANCE_BANKING_MODE: 'sandbox',
      FINANCE_BANK_ACTIVE_KEY: 'A',
      FINANCE_BANK_KEY_A: 'ab'.repeat(32),
    };
    accountService = {
      create: jest.fn(),
    };
    transactionService = {
      syncBankFeed: jest.fn(),
    };
    plaidProvider = {
      createLinkToken: jest.fn(),
      exchangePublicToken: jest.fn(),
      syncTransactions: jest.fn(),
      removeItem: jest.fn(),
      mapWebhookStatus: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BankConnectionService,
        {
          provide: FinanceTenantService,
          useValue: { assertTenantAccess: jest.fn() },
        },
        {
          provide: getRepositoryToken(BankConnection),
          useFactory: mockRepoFactory,
        },
        {
          provide: getRepositoryToken(LinkedBankAccount),
          useFactory: mockRepoFactory,
        },
        {
          provide: getRepositoryToken(Account),
          useFactory: mockRepoFactory,
        },
        {
          provide: AccountService,
          useValue: accountService,
        },
        {
          provide: TransactionService,
          useValue: transactionService,
        },
        {
          provide: PlaidBankProviderService,
          useValue: plaidProvider,
        },
      ],
    }).compile();

    service = module.get(BankConnectionService);
    connectionRepo = module.get(getRepositoryToken(BankConnection));
    linkedAccountRepo = module.get(getRepositoryToken(LinkedBankAccount));
    accountRepo = module.get(getRepositoryToken(Account));
    Object.assign(accountService, { forManager: () => accountService });
    Object.assign(connectionRepo, {
      manager: {
        transaction: (work: Function) =>
          work({
            query: jest.fn(),
            getRepository: (entity: unknown) =>
              entity === Account
                ? accountRepo
                : entity === BankConnection
                ? connectionRepo
                : linkedAccountRepo,
          }),
      },
    });
  });

  it('creates a scoped connection, linked accounts, and missing finance accounts from provider metadata', async () => {
    const savedConnection = {
      id: 'connection-1',
      provider: 'plaid',
      itemId: 'item-1',
      accessToken: 'access-1',
      institutionName: 'Bank of Tests',
      institutionId: 'ins_1',
      status: 'healthy',
      userId: 'user-1',
      profileId: 'profile-1',
      tenantId: 'tenant-1',
      appScope: 'finance',
    } as BankConnection;

    connectionRepo.create.mockReturnValue(savedConnection);
    connectionRepo.save.mockResolvedValue(savedConnection);
    accountRepo.findOne.mockResolvedValue(null);
    accountService.create.mockResolvedValue({
      id: 'finance-account-1',
    });
    linkedAccountRepo.create.mockImplementation((value) => value as any);
    linkedAccountRepo.save.mockResolvedValue([] as any);
    transactionService.syncBankFeed.mockResolvedValue({
      added: 2,
      modified: 0,
      removed: 0,
    });

    const result = await service.createConnection({
      provider: 'plaid',
      status: 'healthy',
      institutionId: 'ins_1',
      institutionName: 'Bank of Tests',
      itemId: 'item-1',
      accessToken: 'access-1',
      userId: 'user-1',
      profileId: 'profile-1',
      tenantId: 'tenant-1',
      appScope: 'finance',
      workspace: 'personal',
      accounts: [
        {
          providerAccountId: 'provider-account-1',
          name: 'Plaid Checking',
          mask: '1234',
          subtype: 'checking',
          type: 'depository',
          balance: 1400.25,
          currency: 'USD',
        },
      ],
    } as any);

    expect(connectionRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'plaid',
        institutionName: 'Bank of Tests',
        itemId: 'item-1',
        userId: 'user-1',
        tenantId: 'tenant-1',
      })
    );
    expect(accountService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Plaid Checking',
        type: 'bank',
        balance: 1400.25,
        workspace: 'personal',
        tenantId: 'tenant-1',
      })
    );
    expect(linkedAccountRepo.save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          providerAccountId: 'provider-account-1',
          financeAccountId: 'finance-account-1',
        }),
      ])
    );
    expect(connectionRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: expect.stringMatching(/^v1\./) })
    );
    expect(result).toMatchObject({ id: savedConnection.id, provider: 'plaid' });
    expect(result).not.toHaveProperty('accessToken');
  });

  it('marks a connection disconnected within scope', async () => {
    const existing = {
      id: 'connection-1',
      status: 'healthy',
      ...owner,
      isActive: true,
      accessToken: sealToken('fixture', owner),
    } as BankConnection;
    connectionRepo.findOne.mockResolvedValue(existing);
    connectionRepo.update.mockResolvedValue({
      affected: 1,
      generatedMaps: [],
      raw: [],
    });
    connectionRepo.findOne
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce({
        ...existing,
        status: 'disconnected',
        isActive: false,
      } as BankConnection);

    const result = await service.disconnectConnection('connection-1', {
      userId: 'user-1',
      profileId: 'profile-1',
      tenantId: 'tenant-1',
      appScope: 'finance',
    });

    expect(connectionRepo.update).toHaveBeenCalledWith('connection-1', {
      status: 'disconnected',
      isActive: false,
      accessToken: '',
      lastCursor: null,
      lastError: null,
    });
    expect(plaidProvider.removeItem).toHaveBeenCalledWith('fixture');
    expect(result?.status).toBe('disconnected');
  });

  describe('provider hand-off and scoped reads', () => {
    const scope = {
      userId: 'user-1',
      profileId: 'profile-1',
      tenantId: 'tenant-1',
      appScope: 'finance',
    };

    it('delegates link token creation straight to the provider', async () => {
      const token = { linkToken: 'link-sandbox-1', expiration: '2027-01-01' };
      plaidProvider.createLinkToken.mockResolvedValue(token);

      await expect(
        service.createLinkToken({ provider: 'plaid', ...scope } as never)
      ).resolves.toBe(token);
      expect(plaidProvider.createLinkToken).toHaveBeenCalledWith(
        expect.objectContaining({ provider: 'plaid', userId: 'user-1' })
      );
    });

    it('turns an exchanged public token into a stored connection', async () => {
      plaidProvider.exchangePublicToken.mockResolvedValue({
        itemId: 'item-1',
        accessToken: 'access-1',
        institutionId: 'ins-1',
        institutionName: 'Test Bank',
        accounts: [
          {
            providerAccountId: 'account',
            name: 'Checking',
            currency: 'USD',
            balance: 1,
          },
        ],
      });
      jest
        .spyOn(service, 'syncConnection')
        .mockResolvedValue({ added: 0, modified: 0, removed: 0 });
      accountService.create.mockResolvedValue({ id: 'local' });
      linkedAccountRepo.create.mockImplementation(
        (value) => value as LinkedBankAccount
      );
      const saved = { id: 'connection-1' } as BankConnection;
      connectionRepo.create.mockReturnValue(saved);
      connectionRepo.save.mockResolvedValue(saved);

      await expect(
        service.exchangePublicToken({
          provider: 'plaid',
          publicToken: 'public-1',
          workspace: 'personal',
          ...scope,
        } as never)
      ).resolves.toMatchObject({ id: saved.id });

      // The provider's item and access token are what get persisted, not the
      // short-lived public token the client handed over.
      expect(connectionRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: 'item-1',
          accessToken: expect.stringMatching(/^v1\./),
          institutionName: 'Test Bank',
          status: 'healthy',
        })
      );
    });

    it('strips credentials, provider errors and nested relations from public results', async () => {
      const record = {
        id: 'c',
        accessToken: 'sensitive',
        lastCursor: 'sensitive',
        lastError: 'sensitive',
        itemId: 'sensitive',
        linkedAccounts: [
          { name: 'Checking', connection: { accessToken: 'sensitive' } },
        ],
      } as unknown as BankConnection;
      connectionRepo.find.mockResolvedValue([record]);
      const result = await service.listConnections(scope);
      expect(JSON.stringify(result)).not.toContain('sensitive');
      expect(result[0].linkedAccounts[0].name).toBe('Checking');
    });

    it('refuses a disconnected sync before provider access', async () => {
      connectionRepo.findOne.mockResolvedValue({
        isActive: false,
        accessToken: 'old',
      } as BankConnection);
      await expect(service.syncConnection('c', scope, [])).rejects.toThrow(
        /not found/
      );
      expect(plaidProvider.syncTransactions).not.toHaveBeenCalled();
    });

    it('records a sanitized failure without advancing the provider cursor', async () => {
      connectionRepo.findOne.mockResolvedValue({
        isActive: true,
        ...owner,
        accessToken: sealToken('fixture', owner),
      } as BankConnection);
      linkedAccountRepo.find.mockResolvedValue([]);
      plaidProvider.syncTransactions.mockRejectedValue(new Error('sensitive'));
      await expect(service.syncConnection('c', scope, [])).rejects.toThrow(
        'Bank sync failed. Please retry.'
      );
      expect(connectionRepo.update).toHaveBeenLastCalledWith(
        { id: 'c', isActive: true, accessToken: expect.any(String) },
        { status: 'sync-error', lastError: 'Bank sync failed. Please retry.' }
      );
      expect(JSON.stringify(connectionRepo.update.mock.calls)).not.toMatch(
        /sensitive|lastCursor/
      );
    });

    it('lists connections within the scope, with their linked accounts', async () => {
      connectionRepo.find.mockResolvedValue([]);

      await service.listConnections(scope);

      expect(connectionRepo.find).toHaveBeenCalledWith({
        relations: { linkedAccounts: true },
        where: scope,
      });
    });

    it('constrains a single connection lookup by id and scope', async () => {
      connectionRepo.findOne.mockResolvedValue(null);

      await expect(
        service.findConnection('connection-1', scope)
      ).resolves.toBeNull();

      expect(connectionRepo.findOne).toHaveBeenCalledWith({
        relations: { linkedAccounts: true },
        where: { id: 'connection-1', ...scope },
      });
    });
  });
});
