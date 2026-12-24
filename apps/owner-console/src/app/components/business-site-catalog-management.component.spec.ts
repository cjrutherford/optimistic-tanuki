import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';

import { BusinessSiteCatalogManagementComponent } from './business-site-catalog-management.component';
import { AuthService } from '../services/auth.service';
import { BusinessSiteAdminService } from '../services/business-site-admin.service';
import { OperatorQueueService } from '../services/operator-queue.service';
import { RolesService } from '../services/roles.service';
import { StoreService } from '../services/store.service';

describe('BusinessSiteCatalogManagementComponent', () => {
  const businessSiteAdminService = {
    getSiteConfig: jest.fn(),
    updateCommerceSettings: jest.fn(),
  };

  const storeService = {
    getProducts: jest.fn(),
    getMyCatalogs: jest.fn(),
  };

  const authService = {
    getSessionUser: jest.fn(),
  };

  const rolesService = {
    getUserRoles: jest.fn(),
  };
  const operatorQueueService = {
    getQueueByDomain: jest.fn(),
  };

  function createComponent() {
    const fixture = TestBed.createComponent(
      BusinessSiteCatalogManagementComponent
    );
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(async () => {
    jest.clearAllMocks();
    authService.getSessionUser.mockReturnValue({ profileId: 'profile-1' });
    rolesService.getUserRoles.mockReturnValue(
      of([
        {
          id: 'assignment-1',
          profileId: 'profile-1',
          roleId: 'role-1',
          appScopeId: 'scope-1',
          appScope: {
            id: 'scope-1',
            name: 'business-site',
            description: '',
            active: true,
          },
          role: {
            id: 'role-1',
            name: 'Catalog manager',
            description: '',
            permissions: [
              {
                id: 'perm-1',
                name: 'business-site.catalog.update',
                description: '',
              },
            ],
          },
        },
      ])
    );
    businessSiteAdminService.getSiteConfig.mockReturnValue(
      of({
        configId: 'cfg-1',
        config: {
          features: { store: { enabled: false } },
          serviceCatalog: { source: 'manual', catalogId: 'catalog-north' },
          services: [],
        },
      })
    );
    businessSiteAdminService.updateCommerceSettings.mockReturnValue(
      of({ id: 'cfg-1' })
    );
    storeService.getProducts.mockReturnValue(
      of([
        {
          id: 'product-1',
          name: 'Service Sprint',
          description: 'Publish-ready service',
          priceCents: 12000,
          type: 'service',
          stock: 0,
          active: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'product-2',
          name: 'Broken Service',
          description: '',
          priceCents: 0,
          type: 'service',
          stock: 0,
          active: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
    );
    storeService.getMyCatalogs.mockReturnValue(
      of([
        {
          id: 'catalog-north',
          name: 'North catalog',
          ownerId: 'profile-1',
          workspaceId: 'workspace-1',
          appScope: 'business-site',
        },
      ])
    );
    operatorQueueService.getQueueByDomain.mockReturnValue(
      of([
        {
          id: 'experience-business-site-readiness',
          domain: 'Experience',
          kind: 'catalog-readiness',
          severity: 'high',
          title: 'Business-site catalog readiness',
          detail: '2 readiness issues need attention.',
          route: '/dashboard/store/business-site',
          status: 'attention',
          sourceTimestamp: null,
          tags: ['experience'],
        },
      ])
    );

    await TestBed.configureTestingModule({
      imports: [BusinessSiteCatalogManagementComponent, RouterTestingModule],
      providers: [
        { provide: AuthService, useValue: authService },
        {
          provide: BusinessSiteAdminService,
          useValue: businessSiteAdminService,
        },
        { provide: OperatorQueueService, useValue: operatorQueueService },
        { provide: RolesService, useValue: rolesService },
        { provide: StoreService, useValue: storeService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({ slug: 'north-site' }),
            },
          },
        },
      ],
    }).compileComponents();
  });

  it('derives readiness issues from active store service products', () => {
    const fixture = createComponent();
    const component = fixture.componentInstance;

    expect(component.catalogMode()).toBe('manual');
    expect(component.serviceProducts().length).toBe(2);
    expect(component.readinessIssues()).toEqual([
      'Every store service product should have a public-facing description.',
      'Every store service product should have a price greater than zero.',
    ]);
  });

  it('persists a catalog source change when store products are publish-ready', () => {
    storeService.getProducts.mockReturnValue(
      of([
        {
          id: 'product-1',
          name: 'Service Sprint',
          description: 'Publish-ready service',
          priceCents: 12000,
          type: 'service',
          stock: 0,
          active: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
    );

    const fixture = createComponent();
    const component = fixture.componentInstance;
    component.setCatalogMode('store');
    component.setStoreCatalog('catalog-north');
    component.save();

    expect(
      businessSiteAdminService.updateCommerceSettings
    ).toHaveBeenCalledWith(
      'cfg-1',
      {
        source: 'store',
        storeEnabled: false,
        catalogId: 'catalog-north',
      },
      'north-site'
    );
    expect(component.successMessage()).toBe(
      'Business-site catalog mode updated.'
    );
  });

  it('blocks store mode when readiness issues remain', () => {
    const fixture = createComponent();
    const component = fixture.componentInstance;
    component.setCatalogMode('store');
    component.setStoreCatalog('catalog-north');
    component.save();

    expect(
      businessSiteAdminService.updateCommerceSettings
    ).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain(
      'Resolve store service-product readiness issues'
    );
  });

  it('surfaces permission-denied errors from the catalog governance endpoint', () => {
    storeService.getProducts.mockReturnValue(
      of([
        {
          id: 'product-1',
          name: 'Service Sprint',
          description: 'Publish-ready service',
          priceCents: 12000,
          type: 'service',
          stock: 0,
          active: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
    );
    businessSiteAdminService.updateCommerceSettings.mockReturnValue(
      throwError(() => ({
        error: {
          message:
            'Permission denied: business-site.catalog.update in app scope business-site',
        },
      }))
    );

    const fixture = createComponent();
    const component = fixture.componentInstance;
    component.setCatalogMode('store');
    component.setStoreCatalog('catalog-north');
    component.save();

    expect(component.successMessage()).toBe('');
    expect(component.errorMessage()).toContain(
      'Permission denied: business-site.catalog.update in app scope business-site'
    );
  });

  it('renders the governance screen as read-only when the operator lacks catalog permission', () => {
    authService.getSessionUser.mockReturnValue({ profileId: 'profile-2' });
    rolesService.getUserRoles.mockReturnValue(
      of([
        {
          id: 'assignment-2',
          profileId: 'profile-2',
          roleId: 'role-2',
          appScopeId: 'scope-2',
          appScope: {
            id: 'scope-2',
            name: 'business-site',
            description: '',
            active: true,
          },
          role: {
            id: 'role-2',
            name: 'Viewer',
            description: '',
            permissions: [
              { id: 'perm-2', name: 'app-config.read', description: '' },
            ],
          },
        },
      ])
    );

    const fixture = createComponent();
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.canManageCatalog()).toBe(false);
    expect(component.accessMessage()).toContain('read-only');

    const saveButton: HTMLButtonElement =
      fixture.nativeElement.querySelector('.btn-primary');
    expect(saveButton.disabled).toBe(true);

    component.setCatalogMode('store');
    component.save();

    expect(
      businessSiteAdminService.updateCommerceSettings
    ).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('read-only');
  });

  it('persists the storefront feature flag alongside catalog governance settings', () => {
    storeService.getProducts.mockReturnValue(
      of([
        {
          id: 'product-1',
          name: 'Service Sprint',
          description: 'Publish-ready service',
          priceCents: 12000,
          type: 'service',
          stock: 0,
          active: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
    );

    const fixture = createComponent();
    const component = fixture.componentInstance;

    component.businessSiteConfig.update((config) => ({
      ...config,
      features: {
        ...config.features,
        store: { enabled: true },
      },
      serviceCatalog: {
        ...config.serviceCatalog,
        source: 'store',
        catalogId: 'catalog-north',
      },
    }));
    component.save();

    expect(
      businessSiteAdminService.updateCommerceSettings
    ).toHaveBeenCalledWith(
      'cfg-1',
      {
        source: 'store',
        storeEnabled: true,
        catalogId: 'catalog-north',
      },
      'north-site'
    );
  });

  it('uses the session profile for catalog governance access', () => {
    authService.getSessionUser.mockReturnValue({ profileId: 'profile-1' });

    const fixture = createComponent();
    const component = fixture.componentInstance;

    expect(component.canManageCatalog()).toBe(true);
    expect(component.accessMessage()).toBe('');
  });

  it('falls back to the session user id for catalog governance access', () => {
    authService.getSessionUser.mockReturnValue({ userId: 'user-42' });

    const fixture = createComponent();
    const component = fixture.componentInstance;

    expect(rolesService.getUserRoles).toHaveBeenCalledWith('user-42');
    expect(component.canManageCatalog()).toBe(true);
    expect(component.accessMessage()).toBe('');
  });

  it('renders the shared experience queue item on the catalog workspace', () => {
    const fixture = createComponent();

    expect(fixture.nativeElement.textContent).toContain('Catalog work queue');
    expect(fixture.nativeElement.textContent).toContain(
      'Business-site catalog readiness'
    );
  });

  it('shows operators where to manage store service products for catalog readiness', () => {
    const fixture = createComponent();

    expect(fixture.nativeElement.textContent).toContain(
      'Manage Store Service Products'
    );
  });

  it('shows the Catalog header and the catalog mode panel', () => {
    const fixture = createComponent();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('h1')?.textContent).toContain('Catalog');
    expect(el.textContent).toContain('Catalog mode');
    expect(el.querySelector('ot-owner-state')).toBeNull();
  });

  it('waits for an explicit selection before loading products for a new site', () => {
    businessSiteAdminService.getSiteConfig.mockReturnValue(
      of({ config: null, configId: null })
    );
    const component = createComponent().componentInstance;
    expect(storeService.getProducts).not.toHaveBeenCalled();
    component.setStoreCatalog('catalog-north');
    expect(storeService.getProducts).toHaveBeenCalledWith('catalog-north');
  });

  it('shows an error with Retry, not an empty catalog, when settings fail to load', () => {
    businessSiteAdminService.getSiteConfig.mockReturnValue(
      throwError(() => ({ error: { message: 'Gateway down' } }))
    );
    const fixture = createComponent();
    const el = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;

    expect(component.loadError()).toBe('Gateway down');
    expect(component.errorMessage()).toBe('');
    expect(el.querySelector('ot-owner-state[kind="error"]')).toBeTruthy();
    expect(el.textContent).not.toContain('Catalog mode');

    businessSiteAdminService.getSiteConfig.mockReturnValue(
      of({ configId: 'cfg-1', config: undefined })
    );
    storeService.getProducts.mockReturnValue(of([]));
    (
      el.querySelector(
        'ot-owner-state[kind="error"] .owner-state__button'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(component.loadError()).toBe('');
    expect(el.textContent).toContain('Catalog mode');
  });

  it('shows a load error when the service products fail to load', () => {
    storeService.getProducts.mockReturnValue(
      throwError(() => new Error('products down'))
    );
    const fixture = createComponent();

    expect(fixture.componentInstance.loadError()).toBe('products down');
  });
});
