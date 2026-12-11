import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CatalogComponent } from './catalog.component';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { StoreService, Product } from '../../services/store.service';
import { of, throwError } from 'rxjs';
import { CartService } from '../../services/cart.service';

describe('CatalogComponent', () => {
  let component: CatalogComponent;
  let fixture: ComponentFixture<CatalogComponent>;
  let router: Router;
  let storeService: jest.Mocked<StoreService>;

  const mockProducts: Product[] = [
    {
      id: '1',
      name: 'Test Product',
      description: 'Test Description',
      priceCents: 9999,
      type: 'physical',
      stock: 10,
      active: true,
    },
  ];

  beforeEach(async () => {
    localStorage.clear();
    const storeServiceSpy = {
      getProducts: jest.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [CatalogComponent],
      providers: [
        {
          provide: Router,
          useValue: { navigate: jest.fn() },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
        {
          provide: StoreService,
          useValue: storeServiceSpy,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogComponent);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    storeService = TestBed.inject(StoreService) as jest.Mocked<StoreService>;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load products on init', () => {
    storeService.getProducts.mockReturnValue(of(mockProducts));

    fixture.detectChanges();

    expect(storeService.getProducts).toHaveBeenCalled();
    expect(component.products).toEqual(mockProducts);
    expect(component.loading).toBe(false);
  });

  it('should handle error when loading products fails', () => {
    storeService.getProducts.mockReturnValue(
      throwError(() => new Error('Test error'))
    );

    fixture.detectChanges();

    expect(component.error).toBe(
      'Failed to load products. Please try again later.'
    );
    expect(component.loading).toBe(false);
  });

  it('should navigate to cart when product is added', () => {
    storeService.getProducts.mockReturnValue(of(mockProducts));
    fixture.detectChanges();

    const product = mockProducts[0];
    component.onAddToCart(product);
    expect(TestBed.inject(CartService).items()).toEqual([
      expect.objectContaining({ productId: product.id, quantity: 1 }),
    ]);
    expect(router.navigate).toHaveBeenCalledWith(['/cart'], undefined);
  });
});
