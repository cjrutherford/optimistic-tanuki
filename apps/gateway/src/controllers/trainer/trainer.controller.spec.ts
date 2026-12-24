import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import {
  BadRequestException,
  ForbiddenException,
  INestApplication,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { of, throwError } from 'rxjs';

import {
  AppointmentCommands,
  AvailabilityCommands,
  BlogCatalogCommands,
  CatalogCommands,
  LeadCommands,
  ProductCommands,
  ServiceTokens,
  TrainerConfigCommands,
} from '@optimistic-tanuki/constants';
import { LeadStatus } from '@optimistic-tanuki/models';

import { AuthGuard } from '../../auth/auth.guard';
import { PERMISSIONS_KEY } from '../../decorators/permissions.decorator';
import { WORKSPACE_CONTEXT_KEY } from '../../decorators/workspace-context.decorator';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { WorkspaceContextGuard } from '../../guards/workspace-context.guard';

import { TrainerController } from './trainer.controller';

function createJwt(payload: Record<string, unknown>): string {
  const encode = (value: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(value))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
}

function injectJsonPut(
  app: INestApplication,
  path: string,
  body: Record<string, unknown>,
  tokenPayload: Record<string, unknown>
): Promise<{ statusCode: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const expressApp = app.getHttpAdapter().getInstance() as {
      handle: (
        req: Record<string, unknown>,
        res: Record<string, unknown>,
        next?: (error?: unknown) => void
      ) => void;
    };

    const req = {
      method: 'PUT',
      url: path,
      originalUrl: path,
      path,
      body,
      headers: {
        authorization: `Bearer ${createJwt(tokenPayload)}`,
        'content-type': 'application/json',
      },
      _body: true,
      get(headerName: string) {
        return this.headers[
          headerName.toLowerCase() as keyof typeof this.headers
        ];
      },
    };

    const res = {
      statusCode: 200,
      headers: {} as Record<string, string>,
      body: null as unknown,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      setHeader(name: string, value: string) {
        this.headers[name.toLowerCase()] = value;
      },
      getHeader(name: string) {
        return this.headers[name.toLowerCase()];
      },
      json(payload: unknown) {
        this.body = payload;
        resolve({ statusCode: this.statusCode, body: payload });
        return this;
      },
      send(payload: unknown) {
        this.body = payload;
        resolve({ statusCode: this.statusCode, body: payload });
        return this;
      },
      end(payload?: unknown) {
        this.body = payload ?? this.body;
        resolve({ statusCode: this.statusCode, body: this.body });
        return this;
      },
    };

    try {
      expressApp.handle(req, res, (error?: unknown) => {
        if (error) {
          reject(error);
          return;
        }
        resolve({ statusCode: res.statusCode, body: res.body });
      });
    } catch (error) {
      reject(error);
    }
  });
}

describe('TrainerController', () => {
  it('mounts only the canonical business prefix (trainer shim removed at O14)', () => {
    expect(Reflect.getMetadata(PATH_METADATA, TrainerController)).toEqual(
      'business'
    );
  });

  it('derives public business offers without trainer-facing copy', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              services: [
                {
                  id: 'service-1',
                  name: 'Athletic Reset',
                  description: 'Owner-managed performance assessment.',
                  price: 135,
                },
              ],
            },
          });
        }

        return of([]);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;

    const controller = new TrainerController(storeClient, leadClient);

    await expect(controller.getOffers()).resolves.toEqual([
      {
        id: 'service-1',
        label: 'Athletic Reset',
        description: 'Owner-managed performance assessment.',
        serviceType: 'Athletic Reset',
        startingRate: 135,
      },
    ]);
  });

  it('reports an accepted business client with the shared active lifecycle and scoped session refresh metadata', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              leadContext: {
                profileId: 'owner-profile-1',
                appScope: 'business-site',
              },
            },
          });
        }

        if (command === AppointmentCommands.FIND_USER_APPOINTMENTS) {
          return of([]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = {
      send: jest.fn(() =>
        of([
          {
            id: 'lead-1',
            userId: 'client-user-1',
            profileId: 'owner-profile-1',
            status: LeadStatus.WON,
          },
        ])
      ),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getClientBookingStatus({
        userId: 'client-user-1',
        email: 'client@example.com',
        exp: 0,
        iat: 0,
        name: 'Client Example',
        profileId: 'client-profile-1',
      })
    ).resolves.toEqual(
      expect.objectContaining({
        lifecycleState: 'active',
        sessionRefresh: {
          required: true,
          appScope: 'business-site',
        },
      })
    );
  });

  it('loads public offers from the slug-scoped hosted tenant config when a site slug is provided', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          expect(payload).toEqual({
            configKey: 'default',
            slug: 'steady-hand-contracting',
          });
          return of({
            config: {
              services: [
                {
                  id: 'service-1',
                  name: 'Repair visit',
                  description: 'Half-day repair support.',
                  price: 325,
                },
              ],
            },
          });
        }

        return of([]);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;

    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getOffers('steady-hand-contracting')
    ).resolves.toEqual([
      {
        id: 'service-1',
        label: 'Repair visit',
        description: 'Half-day repair support.',
        serviceType: 'Repair visit',
        startingRate: 325,
      },
    ]);
  });

  it('loads public availabilities for the owner linked to the selected hosted business slug', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          expect(payload).toEqual({
            configKey: 'default',
            slug: 'steady-hand-contracting',
          });

          return of({
            config: {
              site: {
                slug: 'steady-hand-contracting',
                ownerUserId: 'owner-user-handyman',
              },
            },
          });
        }

        if (command === AvailabilityCommands.FIND_OWNER_AVAILABILITIES) {
          expect(payload).toBe('owner-user-handyman');
          return of([
            {
              id: 'availability-1',
              ownerId: 'owner-user-handyman',
              serviceType: 'Repair visit',
            },
          ]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;

    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getAvailabilities('steady-hand-contracting')
    ).resolves.toEqual([
      {
        id: 'availability-1',
        ownerId: 'owner-user-handyman',
        serviceType: 'Repair visit',
      },
    ]);
  });

  it('creates a public booking scoped to the selected hosted business slug', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          expect(payload).toEqual({
            configKey: 'default',
            slug: 'steady-hand-contracting',
          });

          return of({
            config: {
              site: {
                slug: 'steady-hand-contracting',
                ownerUserId: 'owner-user-handyman',
              },
            },
          });
        }

        if (command === AppointmentCommands.CREATE_APPOINTMENT) {
          expect(payload).toEqual(
            expect.objectContaining({
              ownerId: 'owner-user-handyman',
              userId: 'accepted-client-user',
              title: 'Repair visit',
            })
          );

          return of({ id: 'booking-1', ...payload });
        }

        return of([]);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);
    jest
      .spyOn(controller as any, 'requireAcceptedClient')
      .mockResolvedValue({ id: 'lead-1', status: LeadStatus.WON });

    await expect(
      (
        controller.createBooking as unknown as (
          payload: Record<string, unknown>,
          user: Record<string, unknown>,
          slug: string
        ) => Promise<unknown>
      ).call(
        controller,
        {
          title: 'Repair visit',
          startTime: new Date('2026-06-20T14:00:00.000Z'),
          endTime: new Date('2026-06-20T15:00:00.000Z'),
        } as any,
        {
          userId: 'accepted-client-user',
          email: 'client@example.com',
          exp: 0,
          iat: 0,
          name: 'Accepted Client',
          profileId: 'accepted-client-profile',
        },
        'steady-hand-contracting'
      )
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'booking-1',
        ownerId: 'owner-user-handyman',
      })
    );
  });

  it('loads owner site config by authenticated profile when no slug is provided', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          expect(payload).toEqual({
            configKey: 'business-site:owner-profile-handyman',
            profileId: 'owner-profile-handyman',
            slug: undefined,
          });

          return of({
            configId: 'cfg-handyman',
            config: {
              site: { slug: 'steady-hand-contracting', status: 'published' },
              brand: { businessName: 'Steady Hand Contracting' },
            },
          });
        }

        return of(null);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;

    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getSiteConfig(undefined, {
        user: { profileId: 'owner-profile-handyman' },
      })
    ).resolves.toEqual({
      configId: 'cfg-handyman',
      config: {
        site: { slug: 'steady-hand-contracting', status: 'published' },
        brand: { businessName: 'Steady Hand Contracting' },
      },
    });
  });

  it('distinguishes a failed owner settings read from an unconfigured site', async () => {
    const controller = new TrainerController(
      { send: () => throwError(() => new Error('offline')) } as any,
      {} as any
    );
    await expect(
      controller.getSiteConfig(undefined, { user: { profileId: 'owner' } })
    ).rejects.toMatchObject({ status: 503 });
  });
  it('forwards an undefined profileId for anonymous/forged site-config requests without a slug', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          expect(payload).toEqual({
            configKey: 'default',
            profileId: undefined,
            slug: undefined,
          });

          return of({ configId: null, config: null });
        }

        return of(null);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;

    const controller = new TrainerController(storeClient, leadClient);

    await expect(controller.getSiteConfig(undefined, {})).resolves.toEqual({
      configId: null,
      config: null,
    });
  });

  it('loads client bookings scoped to the selected hosted business slug', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          expect(payload).toEqual({
            configKey: 'default',
            slug: 'steady-hand-contracting',
          });

          return of({
            config: {
              site: {
                slug: 'steady-hand-contracting',
                ownerUserId: 'owner-user-handyman',
              },
            },
          });
        }

        if (command === AppointmentCommands.FIND_USER_APPOINTMENTS) {
          expect(payload).toEqual({
            userId: 'accepted-client-user',
            ownerId: 'owner-user-handyman',
          });
          return of([{ id: 'booking-1' }]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      (
        controller.getClientBookings as unknown as (
          user: Record<string, unknown>,
          slug: string
        ) => Promise<unknown>
      ).call(
        controller,
        {
          userId: 'accepted-client-user',
          email: 'client@example.com',
          exp: 0,
          iat: 0,
          name: 'Accepted Client',
          profileId: 'accepted-client-profile',
        },
        'steady-hand-contracting'
      )
    ).resolves.toEqual([{ id: 'booking-1' }]);
  });

  it('loads client booking status scoped to the selected hosted business slug', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          expect(payload).toEqual({
            configKey: 'default',
            slug: 'steady-hand-contracting',
          });

          return of({
            config: {
              site: { ownerUserId: 'owner-user-handyman' },
              leadContext: {
                profileId: 'owner-profile-handyman',
                appScope: 'business-site',
              },
            },
          });
        }

        return of([]);
      }),
    } as any;
    const leadClient = {
      send: jest.fn(() =>
        of([
          {
            id: 'lead-1',
            userId: 'accepted-client-user',
            status: LeadStatus.WON,
          },
        ])
      ),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      (
        controller.getClientBookingStatus as unknown as (
          user: Record<string, unknown>,
          slug: string
        ) => Promise<unknown>
      ).call(
        controller,
        {
          userId: 'accepted-client-user',
          email: 'client@example.com',
          exp: 0,
          iat: 0,
          name: 'Accepted Client',
          profileId: 'accepted-client-profile',
        },
        'steady-hand-contracting'
      )
    ).resolves.toEqual(
      expect.objectContaining({
        accepted: true,
        leadId: 'lead-1',
        leadStatus: LeadStatus.WON,
        hasAccount: true,
        stage: 'accepted_client',
        nextAction: 'Choose a published time to request your next session.',
        primaryAction: 'book_session',
        lifecycleState: 'active',
        sessionRefresh: {
          required: true,
          appScope: 'business-site',
        },
      })
    );
  });

  it('maps active store service products into public business offers when no site services are configured', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({ config: {} });
        }

        if (command?.cmd === ProductCommands.FIND_ALL_PRODUCTS.cmd) {
          return of([
            {
              id: 'product-1',
              name: 'Fractional Advisory Sprint',
              description:
                'Structured advisory engagement for business operators.',
              priceCents: 25000,
              type: 'service',
              active: true,
            },
            {
              id: 'product-2',
              name: 'Physical Workbook',
              description: 'Printed workbook',
              priceCents: 4000,
              type: 'physical',
              active: true,
            },
          ]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;

    const controller = new TrainerController(storeClient, leadClient);

    await expect(controller.getOffers()).resolves.toEqual([
      {
        id: 'product-1',
        label: 'Fractional Advisory Sprint',
        description: 'Structured advisory engagement for business operators.',
        serviceType: 'service',
        startingRate: 250,
        allowOnlineBooking: true,
      },
    ]);
  });

  it('uses store-backed offers when the site config explicitly selects the store catalog', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              serviceCatalog: { source: 'store' },
              services: [
                {
                  id: 'service-1',
                  name: 'Legacy Manual Offer',
                  description:
                    'Manual copy that should be ignored in store mode.',
                  price: 90,
                },
              ],
            },
          });
        }

        if (command?.cmd === ProductCommands.FIND_ALL_PRODUCTS.cmd) {
          return of([
            {
              id: 'product-1',
              name: 'Store Strategy Sprint',
              description: 'Store-managed service offer.',
              priceCents: 21000,
              type: 'service',
              active: true,
            },
          ]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;

    const controller = new TrainerController(storeClient, leadClient);

    await expect(controller.getOffers()).resolves.toEqual([
      {
        id: 'product-1',
        label: 'Store Strategy Sprint',
        description: 'Store-managed service offer.',
        serviceType: 'service',
        startingRate: 210,
        allowOnlineBooking: true,
      },
    ]);
  });

  it('uses owner-scoped store products for hosted store-backed business offers', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          expect(payload).toEqual({
            configKey: 'default',
            slug: 'steady-hand-contracting',
          });
          return of({
            config: {
              site: {
                ownerUserId: 'owner-user-handyman',
              },
              serviceCatalog: { source: 'store' },
            },
          });
        }

        if (command?.cmd === ProductCommands.FIND_OWNER_PRODUCTS.cmd) {
          expect(payload).toEqual({ ownerId: 'owner-user-handyman' });
          return of([
            {
              id: 'product-1',
              name: 'On-site Repair Visit',
              description: 'Owner-scoped repair service.',
              priceCents: 32500,
              type: 'service',
              active: true,
              ownerId: 'owner-user-handyman',
            },
            {
              id: 'product-2',
              name: 'Shared Physical Item',
              description: 'Should be ignored for offers.',
              priceCents: 2500,
              type: 'physical',
              active: true,
              ownerId: null,
            },
          ]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getOffers('steady-hand-contracting')
    ).resolves.toEqual([
      {
        id: 'product-1',
        label: 'On-site Repair Visit',
        description: 'Owner-scoped repair service.',
        serviceType: 'service',
        startingRate: 325,
        allowOnlineBooking: true,
      },
    ]);
  });

  it('falls back to availability-derived offers when neither site services nor service products exist', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({ config: {} });
        }

        if (command?.cmd === ProductCommands.FIND_OWNER_PRODUCTS.cmd) {
          return of([
            {
              id: 'product-2',
              name: 'Physical Workbook',
              description: 'Printed workbook',
              priceCents: 4000,
              type: 'physical',
              active: true,
            },
          ]);
        }

        if (command === AvailabilityCommands.FIND_ALL_AVAILABILITIES) {
          return of([
            {
              id: 'availability-1',
              serviceType: 'Strategy Session',
              hourlyRate: 180,
              isActive: true,
            },
          ]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;

    const controller = new TrainerController(storeClient, leadClient);

    await expect(controller.getOffers()).resolves.toEqual([
      {
        id: 'availability-1',
        label: 'Strategy Session',
        description: 'Bookable service derived from active availability.',
        serviceType: 'Strategy Session',
        startingRate: 180,
      },
    ]);
  });

  it('keeps a named business with no owner out of the shared calendar', async () => {
    const store = {
      send: jest.fn(() => of({ config: { site: { ownerUserId: '' } } })),
    };
    const controller = new TrainerController(store as any, {} as any);
    for (const read of [
      controller.getAvailabilities,
      controller.getAvailabilityOverrides,
      controller.getBusyWindows,
    ]) {
      await expect(read.call(controller, 'unlinked')).rejects.toMatchObject({
        status: 404,
      });
    }
    expect(store.send).toHaveBeenCalledTimes(3);
  });

  it('overrides scheduling identities supplied by an editor', async () => {
    const store = { send: jest.fn(() => of({ id: 'cfg' })) };
    const controller = new TrainerController(store as any, {} as any);
    await controller.updateSiteConfig(
      {
        configId: 'cfg',
        config: {
          site: { slug: 'tenant', ownerUserId: 'other', ownerProfileId: '' },
        },
      },
      { userId: 'actual', profileId: 'creator' } as any
    );
    expect(store.send).toHaveBeenCalledWith(
      TrainerConfigCommands.UPDATE_CONFIG,
      expect.objectContaining({
        config: expect.objectContaining({
          site: {
            slug: 'tenant',
            ownerUserId: 'actual',
            ownerProfileId: 'creator',
          },
        }),
      })
    );
  });

  it('stores business lead context when site config is updated', async () => {
    const storeClient = {
      send: jest.fn(() => of({ id: 'cfg-1' })),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await controller.updateSiteConfig(
      {
        configId: 'cfg-1',
        config: { brand: { businessName: 'North Star Coaching' } },
      },
      {
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      }
    );

    expect(storeClient.send).toHaveBeenCalledWith(
      TrainerConfigCommands.UPDATE_CONFIG,
      {
        id: 'cfg-1',
        config: {
          brand: { businessName: 'North Star Coaching' },
          leadContext: {
            profileId: 'owner-profile-1',
            appScope: 'business-site',
          },
        },
        requesterProfileId: 'owner-profile-1',
      }
    );
  });

  it('accepts Store and Blog catalog references only from the resolved business workspace', async () => {
    const storeClient = {
      send: jest.fn((command: unknown) => {
        if (command === CatalogCommands.FIND_STORE_CATALOGS) {
          return of([{ id: 'store-catalog-1' }]);
        }
        return of({ id: 'cfg-1' });
      }),
    } as any;
    const blogClient = {
      send: jest.fn(() => of([{ id: 'blog-catalog-1' }])),
    } as any;
    const controller = new TrainerController(
      storeClient,
      { send: jest.fn() } as any,
      blogClient
    );

    await controller.updateSiteConfig(
      {
        configId: 'cfg-1',
        config: {
          serviceCatalog: { source: 'store', catalogId: 'store-catalog-1' },
          plugins: {
            capabilities: {
              'blogging.posts': {
                enabled: true,
                placement: 'public-content',
                resourceRef: { type: 'blog-catalog', id: 'blog-catalog-1' },
              },
            },
          },
        },
      },
      {
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      },
      'north-star',
      {
        workspaceContext: {
          workspace: {
            ownerProfileId: 'owner-profile-1',
            workspaceId: 'workspace-1',
            appScope: 'business-site',
          },
        },
      }
    );

    expect(storeClient.send).toHaveBeenCalledWith(
      CatalogCommands.FIND_STORE_CATALOGS,
      {
        ownerId: 'owner-profile-1',
        workspaceId: 'workspace-1',
        appScope: 'business-site',
      }
    );
    expect(blogClient.send).toHaveBeenCalledWith(
      { cmd: BlogCatalogCommands.FIND_ALL },
      {
        ownerId: 'owner-profile-1',
        workspaceId: 'workspace-1',
        appScope: 'business-site',
      }
    );
  });

  it('rejects a catalog reference outside the resolved business workspace', async () => {
    const storeClient = {
      send: jest.fn((command: unknown) =>
        command === CatalogCommands.FIND_STORE_CATALOGS
          ? of([])
          : of({ id: 'cfg-1' })
      ),
    } as any;
    const controller = new TrainerController(storeClient, {
      send: jest.fn(),
    } as any);

    await expect(
      controller.updateSiteConfig(
        {
          configId: 'cfg-1',
          config: {
            serviceCatalog: {
              source: 'store',
              catalogId: 'other-workspace-catalog',
            },
          },
        },
        {
          userId: 'owner-user-1',
          email: 'owner@example.com',
          exp: 0,
          iat: 0,
          name: 'Owner Example',
          profileId: 'owner-profile-1',
        },
        'north-star',
        {
          workspaceContext: {
            workspace: {
              ownerProfileId: 'owner-profile-1',
              workspaceId: 'workspace-1',
              appScope: 'business-site',
            },
          },
        }
      )
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('creates slug-scoped site config when a hosted tenant slug is provided', async () => {
    const storeClient = {
      send: jest.fn(() => of({ id: 'cfg-slug' })),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await controller.updateSiteConfig(
      {
        configId: null,
        config: { brand: { businessName: 'Steady Hand Contracting' } },
      },
      {
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      },
      'steady-hand-contracting'
    );

    expect(storeClient.send).toHaveBeenCalledWith(
      TrainerConfigCommands.CREATE_CONFIG,
      {
        configKey: 'business-site:steady-hand-contracting',
        site: {
          ownerUserId: 'owner-user-1',
          ownerProfileId: 'owner-profile-1',
        },
        brand: { businessName: 'Steady Hand Contracting' },
        leadContext: {
          profileId: 'owner-profile-1',
          appScope: 'business-site',
        },
      }
    );
  });

  it('creates a first-time owner site config with an owner-scoped config key', async () => {
    const storeClient = {
      send: jest.fn(() => of({ id: 'cfg-new' })),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await controller.updateSiteConfig(
      {
        configId: null,
        config: { brand: { businessName: 'Harbor Light Studio' } },
      },
      {
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      }
    );

    expect(storeClient.send).toHaveBeenCalledWith(
      TrainerConfigCommands.CREATE_CONFIG,
      {
        configKey: 'business-site:owner-profile-1',
        site: {
          ownerUserId: 'owner-user-1',
          ownerProfileId: 'owner-profile-1',
        },
        brand: { businessName: 'Harbor Light Studio' },
        leadContext: {
          profileId: 'owner-profile-1',
          appScope: 'business-site',
        },
      }
    );
  });

  it('updates catalog source through a dedicated permission-scoped business-site endpoint', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            configId: 'cfg-1',
            config: {
              brand: { businessName: 'North Star Coaching' },
              serviceCatalog: { source: 'manual' },
            },
          });
        }

        if (command?.cmd === ProductCommands.FIND_OWNER_PRODUCTS.cmd) {
          return of([
            {
              id: 'product-1',
              name: 'Store Strategy Sprint',
              description: 'Store-managed service offer.',
              priceCents: 21000,
              type: 'service',
              active: true,
            },
          ]);
        }

        return of({ id: 'cfg-1' });
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await controller.updateCatalogSource(
      {
        configId: 'cfg-1',
        source: 'store',
      },
      {
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      }
    );

    expect(storeClient.send).toHaveBeenCalledWith(
      TrainerConfigCommands.UPDATE_CONFIG,
      {
        id: 'cfg-1',
        config: {
          brand: { businessName: 'North Star Coaching' },
          features: {
            store: {
              enabled: false,
            },
          },
          leadContext: {
            profileId: 'owner-profile-1',
            appScope: 'business-site',
          },
          serviceCatalog: {
            source: 'store',
            catalogId: null,
          },
        },
        requesterProfileId: 'owner-profile-1',
      }
    );
  });

  it('creates slug-scoped catalog config when a hosted tenant slug is provided', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            configId: null,
            config: {
              serviceCatalog: { source: 'manual' },
            },
          });
        }

        if (command?.cmd === ProductCommands.FIND_OWNER_PRODUCTS.cmd) {
          return of([
            {
              id: 'product-1',
              name: 'Store Strategy Sprint',
              description: 'Store-managed service offer.',
              priceCents: 21000,
              type: 'service',
              active: true,
            },
          ]);
        }

        return of({ id: 'cfg-slug' });
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await controller.updateCatalogSource(
      {
        configId: null,
        source: 'store',
      },
      {
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      },
      'steady-hand-contracting'
    );

    expect(storeClient.send).toHaveBeenCalledWith(
      TrainerConfigCommands.CREATE_CONFIG,
      {
        configKey: 'business-site:steady-hand-contracting',
        features: {
          store: {
            enabled: false,
          },
        },
        serviceCatalog: { source: 'store', catalogId: null },
        leadContext: {
          profileId: 'owner-profile-1',
          appScope: 'business-site',
        },
      }
    );
  });

  it('creates a first-time owner catalog config with an owner-scoped config key', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            configId: null,
            config: null,
          });
        }

        return of({ id: 'cfg-new' });
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await controller.updateCatalogSource(
      {
        configId: null,
        source: 'manual',
      },
      {
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      }
    );

    expect(storeClient.send).toHaveBeenCalledWith(
      TrainerConfigCommands.CREATE_CONFIG,
      {
        configKey: 'business-site:owner-profile-1',
        features: {
          store: {
            enabled: false,
          },
        },
        leadContext: {
          profileId: 'owner-profile-1',
          appScope: 'business-site',
        },
        serviceCatalog: {
          source: 'manual',
          catalogId: null,
        },
      }
    );
  });

  describe('catalog source request contract', () => {
    let app: INestApplication;
    let storeClient: { send: jest.Mock };

    const operatorTokenPayload = {
      userId: 'owner-user-1',
      email: 'owner@example.com',
      exp: 0,
      iat: 0,
      name: 'Owner Example',
      profileId: 'owner-profile-1',
    };

    beforeEach(async () => {
      storeClient = {
        send: jest.fn(),
      };

      const moduleRef = Test.createTestingModule({
        controllers: [TrainerController],
        providers: [
          {
            provide: ServiceTokens.STORE_SERVICE,
            useValue: storeClient,
          },
          {
            provide: ServiceTokens.LEAD_SERVICE,
            useValue: { send: jest.fn() },
          },
        ],
      })
        .overrideGuard(AuthGuard)
        .useValue({
          canActivate: (context: {
            switchToHttp: () => { getRequest: () => Record<string, unknown> };
          }) => {
            context.switchToHttp().getRequest().user = operatorTokenPayload;
            return true;
          },
        })
        .overrideGuard(WorkspaceContextGuard)
        .useValue({ canActivate: () => true })
        .overrideGuard(PermissionsGuard)
        .useValue({ canActivate: () => true });

      const module: TestingModule = await moduleRef.compile();
      app = module.createNestApplication();
      await app.init();
    });

    afterEach(async () => {
      await app?.close();
    });

    it('accepts catalog-source updates through the business route with guard-authenticated identity', async () => {
      storeClient.send.mockImplementation((command: any) => {
        if (command?.cmd === ProductCommands.FIND_OWNER_PRODUCTS.cmd) {
          return of([
            {
              id: 'product-1',
              name: 'Store Strategy Sprint',
              description: 'Store-managed service offer.',
              priceCents: 21000,
              type: 'service',
              active: true,
            },
          ]);
        }

        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              brand: { businessName: 'North Star Coaching' },
              serviceCatalog: { source: 'manual' },
            },
          });
        }

        if (command === TrainerConfigCommands.UPDATE_CONFIG) {
          return of({ id: 'cfg-1' });
        }

        return of(null);
      });

      const response = await injectJsonPut(
        app,
        '/business/site-config/catalog-source',
        { configId: 'cfg-1', source: 'store' },
        operatorTokenPayload
      );

      expect(response).toEqual({
        statusCode: 200,
        body: { id: 'cfg-1' },
      });
      expect(storeClient.send).toHaveBeenCalledWith(
        TrainerConfigCommands.UPDATE_CONFIG,
        {
          id: 'cfg-1',
          config: {
            brand: { businessName: 'North Star Coaching' },
            features: {
              store: {
                enabled: false,
              },
            },
            leadContext: {
              profileId: 'owner-profile-1',
              appScope: 'business-site',
            },
            serviceCatalog: {
              source: 'store',
              catalogId: null,
            },
          },
          requesterProfileId: 'owner-profile-1',
        }
      );
    });
  });

  it('rejects store mode when no active store service products exist', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              brand: { businessName: 'North Star Coaching' },
              serviceCatalog: { source: 'manual' },
            },
          });
        }

        if (command?.cmd === ProductCommands.FIND_OWNER_PRODUCTS.cmd) {
          return of([]);
        }

        return of({ id: 'cfg-1' });
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.updateCatalogSource(
        {
          configId: 'cfg-1',
          source: 'store',
        },
        {
          userId: 'owner-user-1',
          email: 'owner@example.com',
          exp: 0,
          iat: 0,
          name: 'Owner Example',
          profileId: 'owner-profile-1',
        }
      )
    ).rejects.toThrow('At least one active store service product is required');
  });

  it('rejects store mode when the current owner has no owner-scoped products', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              brand: { businessName: 'North Star Coaching' },
              serviceCatalog: { source: 'manual' },
            },
          });
        }

        if (command?.cmd === ProductCommands.FIND_OWNER_PRODUCTS.cmd) {
          expect(payload).toEqual({ ownerId: 'owner-user-1' });
          return of([]);
        }

        if (command?.cmd === ProductCommands.FIND_ALL_PRODUCTS.cmd) {
          return of([
            {
              id: 'global-product-1',
              name: 'Someone Else Service',
              description: 'Global service product.',
              priceCents: 12000,
              type: 'service',
              active: true,
            },
          ]);
        }

        return of({ id: 'cfg-1' });
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.updateCatalogSource(
        {
          configId: 'cfg-1',
          source: 'store',
        },
        {
          userId: 'owner-user-1',
          email: 'owner@example.com',
          exp: 0,
          iat: 0,
          name: 'Owner Example',
          profileId: 'owner-profile-1',
        }
      )
    ).rejects.toThrow('At least one active store service product is required');
  });

  it('rejects store mode when active store service products are not publish-ready', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              brand: { businessName: 'North Star Coaching' },
              serviceCatalog: { source: 'manual' },
            },
          });
        }

        if (command?.cmd === ProductCommands.FIND_OWNER_PRODUCTS.cmd) {
          return of([
            {
              id: 'product-1',
              name: 'Strategy Sprint',
              description: '',
              priceCents: 0,
              type: 'service',
              active: true,
            },
          ]);
        }

        return of({ id: 'cfg-1' });
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.updateCatalogSource(
        {
          configId: 'cfg-1',
          source: 'store',
        },
        {
          userId: 'owner-user-1',
          email: 'owner@example.com',
          exp: 0,
          iat: 0,
          name: 'Owner Example',
          profileId: 'owner-profile-1',
        }
      )
    ).rejects.toThrow('publish-ready');
  });

  it('bridges public business intake into the leads domain with anonymous context', async () => {
    const storeClient = {
      send: jest.fn((command: string) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            configId: 'cfg-1',
            config: {
              leadContext: {
                profileId: 'owner-profile-1',
                appScope: 'business-site',
              },
            },
          });
        }

        return of(null);
      }),
    } as any;
    const leadClient = {
      send: jest.fn(() => of({ id: 'lead-1' })),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await controller.createLeadIntake({
      name: 'Jordan Prospect',
      userId: 'unverified',
      profileId: 'unverified',
      email: 'jordan@example.com',
      phone: '(555) 100-2000',
      goal: 'Build a consistent routine',
      context: 'Needs a sustainable weekly plan.',
      preferredStart: '2026-05-10T10:00',
      preferredEnd: '2026-05-10T11:00',
    });

    expect(leadClient.send).toHaveBeenCalledWith(
      { cmd: LeadCommands.CREATE },
      {
        dto: expect.objectContaining({
          name: 'Jordan Prospect',
          email: 'jordan@example.com',
          phone: '(555) 100-2000',
          searchKeywords: expect.arrayContaining(['business-site-intake']),
        }),
        context: {
          userId: 'anonymous-business-site',
          profileId: 'owner-profile-1',
          appScope: 'business-site',
        },
      }
    );
  });

  it('falls back to a non-empty lead name when public business intake omits it', async () => {
    const storeClient = {
      send: jest.fn((command: string) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            configId: 'cfg-1',
            config: {
              leadContext: {
                profileId: 'owner-profile-1',
                appScope: 'business-site',
              },
            },
          });
        }

        return of(null);
      }),
    } as any;
    const leadClient = {
      send: jest.fn(() => of({ id: 'lead-1' })),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await controller.createLeadIntake({
      name: '   ',
      email: 'jordan@example.com',
      goal: 'Build a consistent routine',
    });

    expect(leadClient.send).toHaveBeenCalledWith(
      { cmd: LeadCommands.CREATE },
      {
        dto: expect.objectContaining({
          name: 'jordan@example.com',
        }),
        context: {
          userId: 'anonymous-business-site',
          profileId: 'owner-profile-1',
          appScope: 'business-site',
        },
      }
    );
  });

  it('attributes a business lead to the guard-verified identity when the payload omits one', async () => {
    const storeClient = {
      send: jest.fn((command: string) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            configId: 'cfg-1',
            config: {
              leadContext: {
                profileId: 'owner-profile-1',
                appScope: 'business-site',
              },
            },
          });
        }

        return of(null);
      }),
    } as any;
    const leadClient = {
      send: jest.fn(() => of({ id: 'lead-1' })),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await controller.createLeadIntake(
      {
        name: 'Jordan Prospect',
        email: 'jordan@example.com',
        goal: 'Build a consistent routine',
      },
      { user: { userId: 'verified-user-1', profileId: 'verified-profile-1' } }
    );

    expect(leadClient.send).toHaveBeenCalledWith(
      { cmd: LeadCommands.CREATE },
      expect.objectContaining({
        context: expect.objectContaining({
          userId: 'verified-user-1',
        }),
      })
    );
  });

  it('reads client bookings for the authenticated user only', async () => {
    const storeClient = {
      send: jest.fn(() => of([{ id: 'booking-1' }])),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getClientBookings({
        userId: 'client-user-1',
        email: 'client@example.com',
        exp: 0,
        iat: 0,
        name: 'Client Example',
        profileId: 'client-profile-1',
      })
    ).resolves.toEqual([{ id: 'booking-1' }]);

    expect(storeClient.send).toHaveBeenCalledWith(
      AppointmentCommands.FIND_USER_APPOINTMENTS,
      {
        userId: 'client-user-1',
        ownerId: undefined,
      }
    );
  });

  it('returns richer lifecycle status for authenticated clients who are still under review', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              leadContext: {
                profileId: 'owner-profile-1',
                appScope: 'business-site',
              },
            },
          });
        }

        if (command === AppointmentCommands.FIND_USER_APPOINTMENTS) {
          return of([]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = {
      send: jest.fn(() =>
        of([
          {
            id: 'lead-1',
            userId: 'client-user-1',
            status: LeadStatus.CONTACTED,
          },
        ])
      ),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getClientBookingStatus({
        userId: 'client-user-1',
        email: 'client@example.com',
        exp: 0,
        iat: 0,
        name: 'Client Example',
        profileId: 'client-profile-1',
      })
    ).resolves.toEqual(
      expect.objectContaining({
        accepted: false,
        leadId: 'lead-1',
        leadStatus: LeadStatus.CONTACTED,
        hasAccount: true,
        stage: 'lead_under_review',
        nextAction:
          'Your request is under review. The business will follow up before booking opens.',
        primaryAction: 'await_review',
        lifecycleState: 'pending',
        sessionRefresh: {
          required: false,
          appScope: 'business-site',
        },
      })
    );
  });

  it('only creates real bookings for accepted clients', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              leadContext: {
                profileId: 'owner-profile-1',
                appScope: 'business-site',
              },
            },
          });
        }

        if (command?.cmd === AppointmentCommands.CREATE_APPOINTMENT.cmd) {
          return of({ id: 'booking-1' });
        }

        return of([]);
      }),
    } as any;
    const leadClient = {
      send: jest.fn(() =>
        of([
          {
            id: 'lead-1',
            userId: 'client-user-1',
            status: LeadStatus.WON,
          },
        ])
      ),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.createBooking(
        {
          title: 'Consultation',
          description: 'Need help with planning.',
          startTime: new Date('2026-05-10T14:00:00.000Z'),
          endTime: new Date('2026-05-10T15:00:00.000Z'),
        } as any,
        {
          userId: 'client-user-1',
          email: 'client@example.com',
          exp: 0,
          iat: 0,
          name: 'Client Example',
          profileId: 'client-profile-1',
        }
      )
    ).resolves.toEqual({ id: 'booking-1' });

    expect(storeClient.send).toHaveBeenCalledWith(
      AppointmentCommands.CREATE_APPOINTMENT,
      expect.objectContaining({
        userId: 'client-user-1',
        title: 'Consultation',
      })
    );
  });

  it('rejects client routine completion when the feature is disabled', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              features: {
                clientTasks: {
                  enabled: true,
                  allowClientCompletion: false,
                },
              },
            },
          });
        }

        return of(null);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.completeClientRoutine('routine-1', {
        userId: 'client-user-1',
        email: 'client@example.com',
        exp: 0,
        iat: 0,
        name: 'Client Example',
        profileId: 'client-profile-1',
      })
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects invoice payment when online payment is disabled', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              features: {
                booking: {
                  enabled: true,
                  allowOnlinePayment: false,
                },
              },
            },
          });
        }

        return of(null);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.payClientInvoice('invoice-1', {
        userId: 'client-user-1',
        email: 'client@example.com',
        exp: 0,
        iat: 0,
        name: 'Client Example',
        profileId: 'client-profile-1',
      })
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects real bookings for signed-in clients who are not accepted yet', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              leadContext: {
                profileId: 'owner-profile-1',
                appScope: 'business-site',
              },
            },
          });
        }

        return of([]);
      }),
    } as any;
    const leadClient = {
      send: jest.fn(() =>
        of([{ id: 'lead-1', userId: 'client-user-1', status: LeadStatus.NEW }])
      ),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.createBooking(
        {
          title: 'Consultation',
          startTime: new Date('2026-05-10T14:00:00.000Z'),
          endTime: new Date('2026-05-10T15:00:00.000Z'),
        } as any,
        {
          userId: 'client-user-1',
          email: 'client@example.com',
          exp: 0,
          iat: 0,
          name: 'Client Example',
          profileId: 'client-profile-1',
        }
      )
    ).rejects.toThrow(BadRequestException);
  });

  it('approves linked prospects into accepted clients', async () => {
    const storeClient = { send: jest.fn() } as any;
    const leadClient = {
      send: jest.fn((pattern: any) =>
        pattern?.cmd === LeadCommands.FIND_ALL
          ? of([
              {
                id: 'lead-1',
                profileId: 'owner-profile-1',
                status: LeadStatus.CONTACTED,
              },
            ])
          : of({
              id: 'lead-1',
              profileId: 'owner-profile-1',
              status: LeadStatus.WON,
            })
      ),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.approveOwnerProspect('lead-1', {
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      })
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'lead-1',
        status: LeadStatus.WON,
        lifecycleState: 'active',
        sessionRefresh: {
          required: false,
          appScope: 'business-site',
        },
        moderationDecision: expect.objectContaining({ outcome: 'approve' }),
      })
    );

    expect(leadClient.send).toHaveBeenCalledWith(
      { cmd: LeadCommands.FIND_ALL },
      { profileId: 'owner-profile-1', appScope: 'business-site' }
    );
  });

  it('rejects a business client approval before mutation when the lead is outside the owner profile', async () => {
    const storeClient = { send: jest.fn() } as any;
    const leadClient = {
      send: jest.fn((pattern: any) =>
        pattern?.cmd === LeadCommands.FIND_ALL
          ? of([])
          : of({ id: 'foreign-lead', status: LeadStatus.WON })
      ),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.approveOwnerProspect('foreign-lead', {
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      })
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(leadClient.send).toHaveBeenCalledTimes(1);
    expect(leadClient.send).not.toHaveBeenCalledWith(
      { cmd: LeadCommands.UPDATE },
      expect.anything()
    );
  });

  it('rejects a scoped prospect with shared rejection metadata', async () => {
    const storeClient = { send: jest.fn() } as any;
    const leadClient = {
      send: jest.fn((pattern: any) =>
        pattern?.cmd === LeadCommands.FIND_ALL
          ? of([{ id: 'lead-1', profileId: 'owner-profile-1' }])
          : of({
              id: 'lead-1',
              profileId: 'owner-profile-1',
              status: LeadStatus.LOST,
            })
      ),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.rejectOwnerProspect('lead-1', {
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      })
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'lead-1',
        status: LeadStatus.LOST,
        lifecycleState: 'revoked',
        moderationDecision: expect.objectContaining({ outcome: 'reject' }),
        sessionRefresh: { required: true, appScope: 'business-site' },
      })
    );
    expect(leadClient.send).toHaveBeenCalledWith(
      { cmd: LeadCommands.UPDATE },
      {
        id: 'lead-1',
        profileId: 'owner-profile-1',
        dto: { status: LeadStatus.LOST },
      }
    );
  });

  it('scopes owner booking operations to the authenticated owner', async () => {
    const storeClient = {
      send: jest.fn(() => of([{ id: 'booking-1' }])),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getOwnerBookings({
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      })
    ).resolves.toEqual([{ id: 'booking-1' }]);

    expect(storeClient.send).toHaveBeenCalledWith(
      AppointmentCommands.FIND_ALL_APPOINTMENTS,
      {
        ownerId: 'owner-user-1',
      }
    );
  });

  it('derives owner workflow cards from leads and bookings', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              leadContext: {
                profileId: 'owner-profile-1',
                appScope: 'business-site',
              },
            },
          });
        }

        if (command === AppointmentCommands.FIND_ALL_APPOINTMENTS) {
          expect(payload).toEqual({ ownerId: 'owner-user-1' });
          return of([
            {
              id: 'booking-1',
              userId: 'accepted-client-user',
              title: 'Strategy session',
              status: 'pending',
              startTime: '2026-05-10T14:00:00.000Z',
              endTime: '2026-05-10T15:00:00.000Z',
            },
            {
              id: 'booking-2',
              userId: 'accepted-client-user',
              title: 'Completed audit',
              status: 'completed',
              startTime: '2026-05-11T14:00:00.000Z',
              endTime: '2026-05-11T15:00:00.000Z',
            },
          ]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = {
      send: jest.fn(() =>
        of([
          {
            id: 'lead-1',
            name: 'Jordan Prospect',
            email: 'jordan@example.com',
            phone: '(555) 100-2000',
            status: LeadStatus.NEW,
            source: 'other',
            notes: 'Goal: Build consistency',
          },
          {
            id: 'lead-2',
            userId: 'accepted-client-user',
            name: 'Avery Client',
            email: 'avery@example.com',
            phone: '(555) 222-3333',
            status: LeadStatus.WON,
            source: 'other',
            notes: 'Accepted',
          },
        ])
      ),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getOwnerWorkflow({
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      })
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'lead:lead-1',
          bucket: 'needs_response',
          stage: 'new_lead',
          title: 'Jordan Prospect',
          primaryAction: 'accept_client',
        }),
        expect.objectContaining({
          id: 'booking:booking-1',
          bucket: 'ready_to_schedule',
          stage: 'booking_requested',
          title: 'Strategy session',
          primaryAction: 'approve_booking',
        }),
        expect.objectContaining({
          id: 'booking:booking-2',
          bucket: 'needs_invoicing',
          stage: 'session_completed',
          title: 'Completed audit',
          primaryAction: 'generate_invoice',
        }),
      ])
    );
  });

  it('loads owner workflow from the hosted tenant slug when the caller owns it', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          expect(payload).toEqual({
            configKey: 'default',
            slug: 'steady-hand-contracting',
          });
          return of({
            config: {
              site: {
                slug: 'steady-hand-contracting',
                ownerUserId: 'owner-user-handyman',
              },
              leadContext: {
                profileId: 'handyman-profile',
                appScope: 'business-site',
              },
            },
          });
        }

        if (command === AppointmentCommands.FIND_ALL_APPOINTMENTS) {
          expect(payload).toEqual({ ownerId: 'owner-user-handyman' });
          return of([]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = {
      send: jest.fn((command: any, payload: any) => {
        expect(payload).toEqual({
          profileId: 'handyman-profile',
          appScope: 'business-site',
        });
        return of([]);
      }),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getOwnerWorkflow(
        {
          userId: 'owner-user-handyman',
          email: 'owner@example.com',
          exp: 0,
          iat: 0,
          name: 'Owner Example',
          profileId: 'handyman-profile',
        },
        'steady-hand-contracting'
      )
    ).resolves.toEqual([]);
  });

  it('rejects owner workflow requests for a slug the caller does not own', async () => {
    const storeClient = {
      send: jest.fn((command: any, payload: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          expect(payload).toEqual({
            configKey: 'default',
            slug: 'steady-hand-contracting',
          });
          return of({
            config: {
              site: {
                slug: 'steady-hand-contracting',
                ownerUserId: 'owner-user-handyman',
              },
              leadContext: {
                profileId: 'handyman-profile',
                appScope: 'business-site',
              },
            },
          });
        }

        return of([]);
      }),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getOwnerWorkflow(
        {
          userId: 'owner-user-1',
          email: 'owner@example.com',
          exp: 0,
          iat: 0,
          name: 'Owner Example',
          profileId: 'owner-profile-1',
        },
        'steady-hand-contracting'
      )
    ).rejects.toThrow('You do not have access to this business site.');

    expect(leadClient.send).not.toHaveBeenCalled();
    expect(storeClient.send).not.toHaveBeenCalledWith(
      AppointmentCommands.FIND_ALL_APPOINTMENTS,
      expect.anything()
    );
  });

  it('treats completed free consultations as active clients instead of invoice work', async () => {
    const storeClient = {
      send: jest.fn((command: any) => {
        if (command === TrainerConfigCommands.GET_CONFIG) {
          return of({
            config: {
              leadContext: {
                profileId: 'owner-profile-1',
                appScope: 'business-site',
              },
            },
          });
        }

        if (command === AppointmentCommands.FIND_ALL_APPOINTMENTS) {
          return of([
            {
              id: 'booking-free',
              userId: 'accepted-client-user',
              title: 'Complimentary session',
              status: 'completed',
              isFreeConsultation: true,
              totalCost: '0.00',
              startTime: '2026-05-11T14:00:00.000Z',
              endTime: '2026-05-11T15:00:00.000Z',
            },
          ]);
        }

        return of([]);
      }),
    } as any;
    const leadClient = {
      send: jest.fn(() =>
        of([
          {
            id: 'lead-2',
            userId: 'accepted-client-user',
            name: 'Avery Client',
            email: 'avery@example.com',
            status: LeadStatus.WON,
          },
        ])
      ),
    } as any;
    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getOwnerWorkflow({
        userId: 'owner-user-1',
        email: 'owner@example.com',
        exp: 0,
        iat: 0,
        name: 'Owner Example',
        profileId: 'owner-profile-1',
      })
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'booking:booking-free',
          bucket: 'active_clients',
          stage: 'session_completed',
          title: 'Complimentary session',
          primaryAction: 'none',
        }),
      ])
    );
  });

  it('protects owner prospect listing with business auth', () => {
    const getOwnerProspects = TrainerController.prototype.getOwnerProspects;

    expect(Reflect.getMetadata(GUARDS_METADATA, getOwnerProspects)).toEqual([
      AuthGuard,
      PermissionsGuard,
    ]);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, getOwnerProspects)).toEqual({
      permissions: ['app-config.update'],
    });
  });

  it('protects client bookings with business auth', () => {
    const getClientBookings = TrainerController.prototype.getClientBookings;

    expect(Reflect.getMetadata(GUARDS_METADATA, getClientBookings)).toEqual([
      AuthGuard,
    ]);
  });

  it('protects owner booking operations with owner permissions', () => {
    for (const method of [
      TrainerController.prototype.getOwnerBookings,
      TrainerController.prototype.approveBooking,
      TrainerController.prototype.completeBooking,
      TrainerController.prototype.generateInvoice,
      TrainerController.prototype.getOwnerProspects,
      TrainerController.prototype.markOwnerProspectContacted,
      TrainerController.prototype.approveOwnerProspect,
      TrainerController.prototype.rejectOwnerProspect,
      TrainerController.prototype.getAcceptedClients,
      TrainerController.prototype.getOwnerAvailabilities,
      TrainerController.prototype.createOwnerAvailability,
      TrainerController.prototype.updateOwnerAvailability,
      TrainerController.prototype.removeOwnerAvailability,
      TrainerController.prototype.getOwnerAvailabilityOverrides,
      TrainerController.prototype.createOwnerAvailabilityOverride,
      TrainerController.prototype.updateOwnerAvailabilityOverride,
      TrainerController.prototype.removeOwnerAvailabilityOverride,
      TrainerController.prototype.getOwnerRoutines,
      TrainerController.prototype.assignRoutine,
    ]) {
      expect(Reflect.getMetadata(GUARDS_METADATA, method)).toEqual([
        AuthGuard,
        PermissionsGuard,
      ]);
      expect(Reflect.getMetadata(PERMISSIONS_KEY, method)).toEqual({
        permissions: ['app-config.update'],
      });
    }
  });

  it('scopes booking approve/complete/invoice operations to the authenticated owner', async () => {
    const storeClient = { send: jest.fn(() => of({ id: 'booking-1' })) } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);
    const owner = {
      userId: 'owner-user-1',
      email: 'owner@example.com',
      exp: 0,
      iat: 0,
      name: 'Owner Example',
      profileId: 'owner-profile-1',
    };

    await controller.approveBooking('booking-1', { notes: 'ok' } as any, owner);
    expect(storeClient.send).toHaveBeenCalledWith(
      AppointmentCommands.APPROVE_APPOINTMENT,
      {
        id: 'booking-1',
        approveAppointmentDto: { notes: 'ok' },
        requesterOwnerId: 'owner-user-1',
      }
    );

    await controller.completeBooking('booking-1', owner);
    expect(storeClient.send).toHaveBeenCalledWith(
      AppointmentCommands.COMPLETE_APPOINTMENT,
      { id: 'booking-1', requesterOwnerId: 'owner-user-1' }
    );

    await controller.generateInvoice('booking-1', owner);
    expect(storeClient.send).toHaveBeenCalledWith(
      AppointmentCommands.GENERATE_INVOICE,
      { id: 'booking-1', requesterOwnerId: 'owner-user-1' }
    );
  });

  it('scopes availability and availability-override mutations to the authenticated owner', async () => {
    const storeClient = {
      send: jest.fn(() => of({ id: 'availability-1' })),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);
    const owner = {
      userId: 'owner-user-1',
      email: 'owner@example.com',
      exp: 0,
      iat: 0,
      name: 'Owner Example',
      profileId: 'owner-profile-1',
    };

    await controller.createOwnerAvailabilityOverride(
      { ownerId: 'foreign' } as any,
      owner
    );
    expect(storeClient.send).toHaveBeenCalledWith(
      AvailabilityCommands.CREATE_AVAILABILITY_OVERRIDE,
      { ownerId: owner.userId }
    );
    await controller.updateOwnerAvailability(
      'availability-1',
      { hourlyRate: 200 } as any,
      owner
    );
    expect(storeClient.send).toHaveBeenCalledWith(
      AvailabilityCommands.UPDATE_AVAILABILITY,
      {
        id: 'availability-1',
        updateAvailabilityDto: { hourlyRate: 200, ownerId: 'owner-user-1' },
        requesterOwnerId: 'owner-user-1',
      }
    );

    await controller.removeOwnerAvailability('availability-1', owner);
    expect(storeClient.send).toHaveBeenCalledWith(
      AvailabilityCommands.REMOVE_AVAILABILITY,
      { id: 'availability-1', requesterOwnerId: 'owner-user-1' }
    );

    await controller.updateOwnerAvailabilityOverride(
      'override-1',
      { hourlyRate: 200 } as any,
      owner
    );
    expect(storeClient.send).toHaveBeenCalledWith(
      AvailabilityCommands.UPDATE_AVAILABILITY_OVERRIDE,
      {
        id: 'override-1',
        updateAvailabilityOverrideDto: {
          hourlyRate: 200,
          ownerId: 'owner-user-1',
        },
        requesterOwnerId: 'owner-user-1',
      }
    );

    await controller.removeOwnerAvailabilityOverride('override-1', owner);
    expect(storeClient.send).toHaveBeenCalledWith(
      AvailabilityCommands.REMOVE_AVAILABILITY_OVERRIDE,
      { id: 'override-1', requesterOwnerId: 'owner-user-1' }
    );
  });

  it('protects site-config updates with owner permissions', () => {
    const updateSiteConfig = TrainerController.prototype.updateSiteConfig;

    expect(Reflect.getMetadata(GUARDS_METADATA, updateSiteConfig)).toEqual([
      AuthGuard,
      WorkspaceContextGuard,
      PermissionsGuard,
    ]);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, updateSiteConfig)).toEqual({
      permissions: ['app-config.update'],
    });
    expect(
      Reflect.getMetadata(WORKSPACE_CONTEXT_KEY, updateSiteConfig)
    ).toEqual({
      kind: 'business-site',
      ownerConsoleScope: 'business-site',
      source: 'query',
      path: 'slug',
      strict: true,
      optional: true,
    });
  });

  it('protects catalog source updates with a dedicated business-site catalog permission', () => {
    const updateCatalogSource = TrainerController.prototype.updateCatalogSource;

    expect(Reflect.getMetadata(GUARDS_METADATA, updateCatalogSource)).toEqual([
      AuthGuard,
      WorkspaceContextGuard,
      PermissionsGuard,
    ]);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, updateCatalogSource)).toEqual({
      permissions: ['business-site.catalog.update'],
    });
    expect(
      Reflect.getMetadata(WORKSPACE_CONTEXT_KEY, updateCatalogSource)
    ).toEqual({
      kind: 'business-site',
      ownerConsoleScope: 'business-site',
      source: 'query',
      path: 'slug',
      strict: true,
      optional: true,
    });
  });

  it('protects real booking creation with client auth', () => {
    const createBooking = TrainerController.prototype.createBooking;

    expect(Reflect.getMetadata(GUARDS_METADATA, createBooking)).toEqual([
      AuthGuard,
    ]);
  });

  it('passes tenant slug lookups through to the store-backed site config query', async () => {
    const storeClient = {
      send: jest.fn(() =>
        of({
          configId: 'cfg-1',
          config: {
            site: { slug: 'north-star-advisory' },
            brand: { businessName: 'North Star Advisory' },
          },
        })
      ),
    } as any;
    const leadClient = { send: jest.fn() } as any;

    const controller = new TrainerController(storeClient, leadClient);

    await expect(
      controller.getSiteConfig('north-star-advisory')
    ).resolves.toEqual({
      configId: 'cfg-1',
      config: {
        site: { slug: 'north-star-advisory' },
        brand: { businessName: 'North Star Advisory' },
      },
    });

    expect(storeClient.send).toHaveBeenCalledWith(
      TrainerConfigCommands.GET_CONFIG,
      {
        configKey: 'default',
        slug: 'north-star-advisory',
      }
    );
  });

  it('does not expose draft-only slug config to public visitors', async () => {
    const storeClient = {
      send: jest.fn(() =>
        of({
          configId: 'cfg-draft',
          config: {
            site: {
              slug: 'emberline-studio',
              status: 'draft',
              ownerProfileId: 'emberline-owner',
            },
            brand: { businessName: 'Draft Emberline' },
          },
        })
      ),
    } as any;
    const controller = new TrainerController(storeClient, {
      send: jest.fn(),
    } as any);

    await expect(controller.getSiteConfig('emberline-studio')).resolves.toEqual(
      {
        configId: null,
        config: null,
      }
    );
  });

  it('allows the owning profile to load its draft slug config in the editor', async () => {
    const draftResult = {
      configId: 'cfg-draft',
      config: {
        site: {
          slug: 'emberline-studio',
          status: 'draft',
          ownerProfileId: 'emberline-owner',
        },
        brand: { businessName: 'Draft Emberline' },
      },
    };
    const storeClient = {
      send: jest.fn(() => of(draftResult)),
    } as any;
    const controller = new TrainerController(storeClient, {
      send: jest.fn(),
    } as any);

    await expect(
      controller.getSiteConfig('emberline-studio', {
        user: { profileId: 'emberline-owner' },
      })
    ).resolves.toEqual(draftResult);
  });

  it('does not expose draft-only manual offers through the public slug endpoint', async () => {
    const storeClient = {
      send: jest.fn((command: any) =>
        command === TrainerConfigCommands.GET_CONFIG
          ? of({
              config: {
                site: { slug: 'emberline-studio', status: 'draft' },
                services: [
                  {
                    id: 'draft-offer',
                    name: 'Draft offer',
                    description: 'Not public yet.',
                    price: 900,
                  },
                ],
              },
            })
          : of([])
      ),
    } as any;
    const controller = new TrainerController(storeClient, {
      send: jest.fn(),
    } as any);

    await expect(controller.getOffers('emberline-studio')).resolves.toEqual([]);
  });

  it('scopes owner routine and check-in calls to the authenticated owner', async () => {
    const storeClient = {
      send: jest.fn(() => of([])),
    } as any;
    const leadClient = { send: jest.fn() } as any;
    const controller = new TrainerController(storeClient, leadClient);
    const owner = {
      userId: 'owner-user-handyman',
      profileId: 'profile-1',
      email: 'owner@localbusiness.test',
      name: 'Owner User',
    } as any;

    await controller.getOwnerRoutines(owner);
    await controller.getOwnerCheckIns(owner);
    await controller.assignRoutine(
      {
        clientId: 'client-1',
        clientName: 'Client One',
        title: 'Strength reset',
        summary: 'Three weekly sessions.',
        focusAreas: ['Strength'],
      },
      owner
    );

    expect(storeClient.send).toHaveBeenNthCalledWith(
      1,
      'trainer.owner.routines.findAll',
      {
        ownerId: 'owner-user-handyman',
      }
    );
    expect(storeClient.send).toHaveBeenNthCalledWith(
      2,
      'trainer.owner.checkins.findAll',
      {
        ownerId: 'owner-user-handyman',
      }
    );
    expect(storeClient.send).toHaveBeenNthCalledWith(
      3,
      'trainer.owner.routines.assign',
      expect.objectContaining({
        ownerId: 'owner-user-handyman',
        clientId: 'client-1',
      })
    );
  });
});
