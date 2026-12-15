import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { of, throwError } from 'rxjs';

import { ProductManagementComponent } from './product-management.component';
import { Product, StoreService } from '../services/store.service';
import { OwnerConfirmService } from '@optimistic-tanuki/owner-page-ui';
import {
  OwnerConfirmStub,
  createOwnerConfirmStub,
} from './owner-confirm.testing';

describe('ProductManagementComponent', () => {
  const storeService = {
    getWorkspaceProducts: jest.fn(),
    getMyCatalogs: jest.fn(),
    createProduct: jest.fn(),
    updateProduct: jest.fn(),
    deleteProduct: jest.fn(),
  };

  let confirmStub: OwnerConfirmStub;

  beforeEach(async () => {
    jest.clearAllMocks();
    confirmStub = createOwnerConfirmStub();
    storeService.getWorkspaceProducts.mockReturnValue(
      of([
        {
          id: 'product-1',
          name: 'Service Sprint',
          description: 'Store-backed service',
          priceCents: 12000,
          type: 'service',
          stock: 0,
          active: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'product-2',
          name: 'Workbook',
          description: 'Physical workbook',
          priceCents: 3500,
          type: 'physical',
          stock: 10,
          active: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'product-3',
          name: 'Inactive Audit',
          description: 'Inactive service',
          priceCents: 20000,
          type: 'service',
          stock: 0,
          active: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
    );
    storeService.getMyCatalogs.mockReturnValue(
      of([
        {
          id: 'catalog-north',
          name: 'North storefront',
          ownerId: 'profile-1',
          workspaceId: 'workspace-1',
          appScope: 'business-site',
        },
      ])
    );

    await TestBed.configureTestingModule({
      imports: [ProductManagementComponent],
      providers: [
        provideRouter([]),
        { provide: StoreService, useValue: storeService },
        { provide: OwnerConfirmService, useValue: confirmStub },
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

  it('filters products by service type for store-backed business offers', () => {
    const fixture = TestBed.createComponent(ProductManagementComponent);
    const component = fixture.componentInstance;

    fixture.detectChanges();

    component.setFilter('service');

    expect(component.serviceProductCount).toBe(2);
    expect(component.filteredProducts.map((product) => product.id)).toEqual([
      'product-1',
      'product-3',
    ]);
  });

  it('counts active service products separately from the overall catalog', () => {
    const fixture = TestBed.createComponent(ProductManagementComponent);
    const component = fixture.componentInstance;

    fixture.detectChanges();

    expect(component.products.length).toBe(3);
    expect(component.serviceProductCount).toBe(2);
    expect(component.activeServiceProductCount).toBe(1);
  });

  const create = () => {
    const fixture = TestBed.createComponent(ProductManagementComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  it('narrows the catalog for the active-service and inactive filters', () => {
    const component = create();

    component.setFilter('active-service');
    expect(component.filteredProducts.map((p) => p.id)).toEqual(['product-1']);

    component.setFilter('inactive');
    expect(component.filteredProducts.map((p) => p.id)).toEqual(['product-3']);

    component.setFilter('all');
    expect(component.filteredProducts).toHaveLength(3);
  });

  it('surfaces a load error instead of stale products', () => {
    storeService.getWorkspaceProducts.mockReturnValue(
      throwError(() => new Error('boom'))
    );
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const fixture = TestBed.createComponent(ProductManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.loadError).toBe('Failed to load products: boom');
    expect(component.loading).toBe(false);
    expect(component.products).toEqual([]);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('ot-owner-state[kind="error"]')).toBeTruthy();
    expect(el.querySelector('table')).toBeNull();
    expect(el.textContent).not.toContain('Total products');
  });

  it('retries the load from the error state', () => {
    storeService.getWorkspaceProducts.mockReturnValueOnce(
      throwError(() => new Error('boom'))
    );
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ProductManagementComponent);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector(
        '.owner-state__button'
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(fixture.componentInstance.loadError).toBeNull();
    expect(fixture.componentInstance.products).toHaveLength(3);
  });

  it('renders the page header and narrows the list by search text', () => {
    const fixture = TestBed.createComponent(ProductManagementComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('ot-owner-page-header h1')?.textContent).toContain(
      'Products'
    );

    fixture.componentInstance.onSearch('work');
    fixture.detectChanges();
    expect(fixture.componentInstance.filteredProducts.map((p) => p.id)).toEqual(
      ['product-2']
    );

    fixture.componentInstance.clearFilters();
    expect(fixture.componentInstance.filteredProducts).toHaveLength(3);
  });

  it('formats prices from cents, accepting numeric strings', () => {
    const component = create();

    expect(component.formatPrice(12000)).toBe('120.00');
    expect(component.formatPrice('3500')).toBe('35.00');
  });

  it('opens a blank create form', () => {
    const component = create();

    component.startEdit(component.products[0]);
    component.startCreate();

    expect(component.isCreating).toBe(true);
    expect(component.isEditing).toBe(false);
    expect(component.selectedProduct).toBeNull();
    expect(component.productForm).toEqual({
      name: '',
      description: '',
      price: 0,
      type: 'physical',
      imageUrl: '',
      stock: 0,
      active: true,
      catalogId: null,
    });
  });

  it('seeds the edit form with the product converted back to dollars', () => {
    const component = create();

    component.startEdit(component.products[0]);

    expect(component.isEditing).toBe(true);
    expect(component.isCreating).toBe(false);
    expect(component.productForm.id).toBe('product-1');
    expect(component.productForm.price).toBe(120);
  });

  it('clears the form on cancel', () => {
    const component = create();

    component.startEdit(component.products[0]);
    component.cancelEdit();

    expect(component.isEditing).toBe(false);
    expect(component.selectedProduct).toBeNull();
    expect(component.productForm.name).toBe('');
  });

  it('converts the dollar price to cents when creating', () => {
    storeService.createProduct.mockReturnValue(of({ id: 'product-4' }));
    const component = create();

    component.startCreate();
    component.productForm.name = 'Retainer';
    component.productForm.price = 99.99;
    component.saveProduct();

    expect(storeService.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Retainer', priceCents: 9999 }),
      'north-site'
    );
    expect(component.isCreating).toBe(false);
  });

  it('reports a create failure without closing the form', () => {
    storeService.createProduct.mockReturnValue(
      throwError(() => new Error('nope'))
    );
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const component = create();

    component.startCreate();
    component.saveProduct();

    expect(component.error).toBe('Failed to create product: nope');
    expect(component.isCreating).toBe(true);
  });

  it('updates the selected product when editing', () => {
    storeService.updateProduct.mockReturnValue(of({ id: 'product-1' }));
    const component = create();

    component.startEdit(component.products[0]);
    component.productForm.name = 'Service Sprint v2';
    component.saveProduct();

    expect(storeService.updateProduct).toHaveBeenCalledWith(
      'product-1',
      expect.objectContaining({ name: 'Service Sprint v2', priceCents: 12000 }),
      'north-site'
    );
    expect(component.isEditing).toBe(false);
  });

  it('reports an update failure', () => {
    storeService.updateProduct.mockReturnValue(
      throwError(() => new Error('nope'))
    );
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const component = create();

    component.startEdit(component.products[0]);
    component.saveProduct();

    expect(component.error).toBe('Failed to update product: nope');
  });

  it('does nothing on save when neither creating nor editing', () => {
    const component = create();

    component.saveProduct();

    expect(storeService.createProduct).not.toHaveBeenCalled();
    expect(storeService.updateProduct).not.toHaveBeenCalled();
  });

  it('skips the update request when no product is selected', () => {
    const component = create();

    component.isEditing = true;
    component.selectedProduct = null;
    component.updateProduct();

    expect(storeService.updateProduct).not.toHaveBeenCalled();
  });

  it('assigns a new product to a catalog resolved for the current workspace', () => {
    storeService.createProduct.mockReturnValue(of({ id: 'product-4' }));
    const component = create();

    component.startCreate();
    component.productForm.name = 'North field guide';
    component.productForm.catalogId = 'catalog-north';
    component.createProduct();

    expect(storeService.getMyCatalogs).toHaveBeenCalledWith('north-site');
    expect(storeService.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({ catalogId: 'catalog-north' }),
      'north-site'
    );
  });

  it('asks for a destructive confirmation before deleting and aborts when declined', async () => {
    confirmStub.confirm.mockResolvedValue({ confirmed: false });
    const component = create();

    await component.deleteProduct(component.products[0]);

    expect(confirmStub.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'plain', destructive: true })
    );
    expect(storeService.deleteProduct).not.toHaveBeenCalled();
  });

  it('deletes and reloads once the operator confirms', async () => {
    storeService.deleteProduct.mockReturnValue(of(undefined));
    const component = create();
    const target = component.products[0] as Product;

    await component.deleteProduct(target);

    expect(storeService.deleteProduct).toHaveBeenCalledWith(
      'product-1',
      'north-site'
    );
    expect(storeService.getWorkspaceProducts).toHaveBeenCalledTimes(2);
  });

  it('reports a delete failure', async () => {
    storeService.deleteProduct.mockReturnValue(
      throwError(() => new Error('nope'))
    );
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const component = create();

    await component.deleteProduct(component.products[0]);

    expect(component.error).toBe('Failed to delete product: nope');
  });
});
