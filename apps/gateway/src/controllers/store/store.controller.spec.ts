import { GUARDS_METADATA } from '@nestjs/common/constants';
import { of } from 'rxjs';
import { ProductCommands } from '@optimistic-tanuki/constants';
import { CatalogCommands } from '@optimistic-tanuki/constants';
import { AuthGuard } from '../../auth/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { WorkspaceContextGuard } from '../../guards/workspace-context.guard';
import { PERMISSIONS_KEY } from '../../decorators/permissions.decorator';
import { StoreController } from './store.controller';

describe('Gateway StoreController metadata', () => {
  it('protects appointment cancellation with an explicit permission', () => {
    const handler = StoreController.prototype
      .cancelAppointment as unknown as Function;
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) ?? [];
    const requirement = Reflect.getMetadata(PERMISSIONS_KEY, handler);

    expect(guards).toEqual(
      expect.arrayContaining([AuthGuard, PermissionsGuard])
    );
    expect(requirement).toEqual({
      permissions: ['store.appointment.cancel'],
    });
  });

  it('sends public product list requests with a catalog scope', async () => {
    const storeService = {
      send: jest.fn(() => of([])),
    } as any;
    const controller = new StoreController(storeService, {} as any);

    await controller.findAllProducts('catalog-1');

    expect(storeService.send).toHaveBeenCalledWith(
      { cmd: 'findAllProducts' },
      { catalogId: 'catalog-1', public: true }
    );
    expect(ProductCommands.FIND_ALL_PRODUCTS).toEqual({
      cmd: 'findAllProducts',
    });
  });

  it('passes an optional public catalog filter to the Store service', async () => {
    const storeService = { send: jest.fn(() => of([])) } as any;
    const controller = new StoreController(storeService, {} as any);

    await controller.findAllProducts('catalog-1');

    expect(storeService.send).toHaveBeenCalledWith(
      ProductCommands.FIND_ALL_PRODUCTS,
      { catalogId: 'catalog-1', public: true }
    );
  });

  it('rejects an unscoped public product list', async () => {
    const controller = new StoreController(
      {
        send: jest.fn(() => of([])),
      } as any,
      {} as any
    );

    await expect(controller.findAllProducts()).rejects.toThrow(
      'A catalog is required for public product reads'
    );
  });

  it('sends owner product lists with the resolved workspace owner', async () => {
    const storeService = { send: jest.fn(() => of([])) } as any;
    const controller = new StoreController(storeService, {} as any);
    const request = {
      workspaceContext: {
        workspace: {
          ownerProfileId: 'owner-profile',
          workspaceId: 'workspace-id',
          appScope: 'business-site',
        },
      },
    };

    await (controller as any).findOwnerProducts('forged-owner', request);

    expect(storeService.send).toHaveBeenCalledWith(
      ProductCommands.FIND_OWNER_PRODUCTS,
      expect.objectContaining({
        ownerId: 'owner-profile',
        workspaceId: 'workspace-id',
        appScope: 'business-site',
      })
    );
  });

  it('sends catalog list requests with resolved workspace identity', async () => {
    const storeService = { send: jest.fn(() => of([])) } as any;
    const controller = new StoreController(storeService, {} as any);
    const request = {
      workspaceContext: {
        workspace: {
          ownerProfileId: 'owner-profile',
          workspaceId: 'workspace-id',
          appScope: 'business-site',
        },
      },
    };

    await (controller as any).findMyCatalogs(request);

    expect(storeService.send).toHaveBeenCalledWith(
      CatalogCommands.FIND_STORE_CATALOGS,
      {
        ownerId: 'owner-profile',
        workspaceId: 'workspace-id',
        appScope: 'business-site',
      }
    );
  });

  it('creates catalogs with resolved workspace identity', async () => {
    const storeService = {
      send: jest.fn(() => of({ id: 'catalog-id' })),
    } as any;
    const controller = new StoreController(storeService, {} as any);
    const request = {
      workspaceContext: {
        workspace: {
          ownerProfileId: 'owner-profile',
          workspaceId: 'workspace-id',
          appScope: 'business-site',
        },
      },
    };

    await (controller as any).createCatalog({ name: 'Summer' }, request);

    expect(storeService.send).toHaveBeenCalledWith(
      CatalogCommands.CREATE_STORE_CATALOG,
      expect.objectContaining({
        createCatalogDto: { name: 'Summer' },
        scope: expect.objectContaining({ workspaceId: 'workspace-id' }),
      })
    );
  });

  it('rejects a product catalog that is outside the resolved workspace', async () => {
    const storeService = { send: jest.fn(() => of([])) } as any;
    const controller = new StoreController(storeService, {} as any);
    const request = {
      workspaceContext: {
        workspace: {
          ownerProfileId: 'owner-profile',
          workspaceId: 'workspace-id',
          appScope: 'business-site',
        },
      },
    };

    await expect(
      (controller as any).createProduct(
        { name: 'Guide', catalogId: 'foreign-catalog' },
        request
      )
    ).rejects.toThrow('does not belong to the resolved workspace');

    expect(storeService.send).toHaveBeenCalledWith(
      CatalogCommands.FIND_STORE_CATALOGS,
      expect.objectContaining({ workspaceId: 'workspace-id' })
    );
    expect(storeService.send).not.toHaveBeenCalledWith(
      ProductCommands.CREATE_PRODUCT,
      expect.anything()
    );
  });

  it('requires resolved workspace context when creating a catalog-bound product', () => {
    const handler = StoreController.prototype
      .createProduct as unknown as Function;
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) ?? [];

    expect(guards).toEqual(
      expect.arrayContaining([
        AuthGuard,
        WorkspaceContextGuard,
        PermissionsGuard,
      ])
    );
  });

  it('sends product mutations with resolved owner and workspace scope', async () => {
    const storeService = {
      send: jest.fn(() => of({ id: 'product-id' })),
    } as any;
    const controller = new StoreController(storeService, {} as any);
    const request = {
      workspaceContext: {
        workspace: {
          ownerProfileId: 'owner-profile',
          workspaceId: 'workspace-id',
          appScope: 'business-site',
        },
      },
    };

    await (controller as any).createProduct(
      { name: 'Guide', ownerId: 'forged-owner' },
      request
    );
    await (controller as any).updateProduct(
      'product-id',
      { name: 'Updated' },
      request
    );
    await (controller as any).removeProduct('product-id', request);

    expect(storeService.send).toHaveBeenNthCalledWith(
      1,
      ProductCommands.CREATE_PRODUCT,
      expect.objectContaining({
        createProductDto: { name: 'Guide', ownerId: 'forged-owner' },
        scope: expect.objectContaining({
          ownerId: 'owner-profile',
          workspaceId: 'workspace-id',
        }),
      })
    );
    expect(storeService.send).toHaveBeenNthCalledWith(
      2,
      ProductCommands.UPDATE_PRODUCT,
      expect.objectContaining({
        id: 'product-id',
        scope: expect.objectContaining({
          ownerId: 'owner-profile',
          workspaceId: 'workspace-id',
        }),
      })
    );
    expect(storeService.send).toHaveBeenNthCalledWith(
      3,
      ProductCommands.REMOVE_PRODUCT,
      expect.objectContaining({
        id: 'product-id',
        scope: expect.objectContaining({
          ownerId: 'owner-profile',
          workspaceId: 'workspace-id',
        }),
      })
    );
  });
});

describe('Gateway StoreController subscription dual-write (E7)', () => {
  const storeService = {
    send: jest.fn((pattern: any) => {
      if (pattern?.cmd === 'findOneSubscription') {
        return of({ id: 'ent-1', billingSubscriptionId: 'sub-1' });
      }
      return of({ id: 'ent-1' });
    }),
  } as any;
  const billingService = {
    send: jest.fn((pattern: any) => {
      if (pattern?.cmd === 'billing.subscriptionCreateFromProduct') {
        return of({ id: 'sub-1' });
      }
      return of({ id: 'sub-1', status: 'canceled' });
    }),
  } as any;
  let controller: StoreController;

  beforeEach(() => {
    storeService.send.mockClear();
    billingService.send.mockClear();
    controller = new StoreController(storeService, billingService);
  });

  it('creates the billing subscription first, then the mirror with the reference', async () => {
    await controller.createSubscription(
      { userId: 'user-1', productId: 'product-1', interval: 'monthly' } as any,
      { userId: 'user-1', profileId: 'profile-1' } as any,
      'store'
    );

    expect(billingService.send).toHaveBeenCalledWith(
      { cmd: 'billing.subscriptionCreateFromProduct' },
      {
        tenantId: 'user-1',
        appScope: 'store',
        accountId: 'user-1',
        productId: 'product-1',
        interval: 'monthly',
      }
    );
    expect(storeService.send).toHaveBeenCalledWith(
      expect.objectContaining({ cmd: 'createSubscription' }),
      expect.objectContaining({ billingSubscriptionId: 'sub-1' })
    );
    expect(billingService.send.mock.invocationCallOrder[0]).toBeLessThan(
      storeService.send.mock.invocationCallOrder[0]
    );
  });

  it('cancels billing first via the mirror reference, then mirrors the state', async () => {
    await controller.cancelSubscription('ent-1');

    expect(billingService.send).toHaveBeenCalledWith(
      { cmd: 'billing.subscriptionCancel' },
      { id: 'sub-1' }
    );
    expect(storeService.send).toHaveBeenCalledWith(
      expect.objectContaining({ cmd: 'cancelSubscription' }),
      'ent-1'
    );
  });

  it('skips the billing hop for legacy rows without a reference', async () => {
    storeService.send.mockImplementation((pattern: any) => {
      if (pattern?.cmd === 'findOneSubscription') {
        return of({ id: 'ent-legacy', billingSubscriptionId: null });
      }
      return of({ id: 'ent-legacy' });
    });

    await controller.cancelSubscription('ent-legacy');

    expect(billingService.send).not.toHaveBeenCalled();
    expect(storeService.send).toHaveBeenCalledWith(
      expect.objectContaining({ cmd: 'cancelSubscription' }),
      'ent-legacy'
    );
  });
});

describe('Store checkout boundary', () => {
  const send = jest.fn(() => of({ status: 'open' }));
  const controller = new StoreController({ send } as any, {} as any);
  const user = { userId: 'session-user' } as any;
  it('binds the verified session and strips browser actions and settlement fields', async () => {
    const purchase = { kind: 'donation', amountCents: 500 };
    await controller.startCheckout(
      {
        action: 'refund',
        userId: 'someone',
        status: 'paid',
        requestId: 'key',
        purchase,
      } as any,
      user
    );
    expect(send).toHaveBeenCalledWith(
      { cmd: 'store.checkout.test' },
      { action: 'start', requestId: 'key', purchase, userId: 'session-user' }
    );
    expect(() => controller.checkoutOperation('id', 'refund', user)).toThrow();
    expect(() => controller.checkoutOperator('id', 'refund', user)).toThrow();
    expect(
      Reflect.getMetadata(
        GUARDS_METADATA,
        StoreController.prototype.checkoutOperator
      )
    ).toEqual([AuthGuard, PermissionsGuard]);
  });
  it('denies cross-account history and direct order writes', async () => {
    await expect(controller.findUserOrders('someone', user)).rejects.toThrow();
    await expect(
      controller.findUserAppointments('someone', user)
    ).rejects.toThrow();
    await expect(controller.createOrder({} as any)).rejects.toThrow();
    await controller.findUserAppointments('me', user);
    expect(send).toHaveBeenCalledWith(
      { cmd: 'findUserAppointments' },
      { userId: 'session-user' }
    );
  });
});
