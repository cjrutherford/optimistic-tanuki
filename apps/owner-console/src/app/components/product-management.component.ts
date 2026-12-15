import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { StoreCatalog, StoreService, Product } from '../services/store.service';
import {
  CreateProductDto,
  UpdateProductDto,
} from '@optimistic-tanuki/ui-models';
import { CommerceWorkspaceNavComponent } from './commerce-workspace-nav.component';
import { describeHttpError } from '../services/describe-http-error';
import {
  OwnerConfirmService,
  OwnerFilterBarComponent,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';

// The form binds to a dollar-denominated `price` field for a friendlier
// input UX; it is converted to `priceCents` when building the DTO.
interface ProductFormModel {
  id?: string;
  name: string;
  description?: string;
  price: number;
  type: string;
  imageUrl?: string;
  stock?: number;
  active?: boolean;
  catalogId?: string | null;
}

type ProductFilter = 'all' | 'service' | 'active-service' | 'inactive';

@Component({
  selector: 'app-product-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    CommerceWorkspaceNavComponent,
    OwnerFilterBarComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  templateUrl: './product-management.component.html',
  styleUrls: ['./product-management.component.scss'],
})
export class ProductManagementComponent implements OnInit {
  readonly filters = ['all', 'service', 'active-service', 'inactive'] as const;
  filter: ProductFilter = 'all';
  products: Product[] = [];
  selectedProduct: Product | null = null;
  isEditing = false;
  isCreating = false;
  loading = false;
  /** A failed list load. Shown as an error with Retry, never as an empty list. */
  loadError: string | null = null;
  /** A failed save or delete. */
  error: string | null = null;
  searchText = '';
  private readonly confirm = inject(OwnerConfirmService);
  storeCatalogs: StoreCatalog[] = [];
  readonly workspaceSlug: string | null;

  productForm: ProductFormModel = this.getEmptyForm();

  constructor(private storeService: StoreService, route: ActivatedRoute) {
    this.workspaceSlug =
      route.snapshot.queryParamMap.get('slug')?.trim() || null;
  }

  ngOnInit(): void {
    this.loadProducts();
    if (this.workspaceSlug) {
      this.storeService.getMyCatalogs(this.workspaceSlug).subscribe({
        next: (catalogs) => (this.storeCatalogs = catalogs),
        error: () => (this.storeCatalogs = []),
      });
    }
  }

  loadProducts(): void {
    if (!this.workspaceSlug) return;
    this.loading = true;
    this.error = null;
    this.loadError = null;
    this.storeService.getWorkspaceProducts(this.workspaceSlug).subscribe({
      next: (products) => {
        this.products = products;
        this.loading = false;
      },
      error: (err) => {
        this.loadError = describeHttpError(err, 'Failed to load products');
        this.loading = false;
      },
    });
  }

  get filteredProducts(): Product[] {
    let matches: Product[];
    switch (this.filter) {
      case 'service':
        matches = this.products.filter((product) => product.type === 'service');
        break;
      case 'active-service':
        matches = this.products.filter(
          (product) => product.type === 'service' && product.active
        );
        break;
      case 'inactive':
        matches = this.products.filter((product) => !product.active);
        break;
      default:
        matches = this.products;
    }
    const query = this.searchText.toLowerCase();
    return query
      ? matches.filter((product) => product.name.toLowerCase().includes(query))
      : matches;
  }

  onSearch(text: string): void {
    this.searchText = text.trim();
  }

  clearFilters(): void {
    this.searchText = '';
    this.filter = 'all';
  }

  get serviceProductCount(): number {
    return this.products.filter((product) => product.type === 'service').length;
  }

  get activeServiceProductCount(): number {
    return this.products.filter(
      (product) => product.type === 'service' && product.active
    ).length;
  }

  readonly filterOptions: { value: ProductFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'service', label: 'Service' },
    { value: 'active-service', label: 'Active services' },
    { value: 'inactive', label: 'Inactive' },
  ];

  setFilter(filter: ProductFilter): void {
    this.filter = filter;
  }

  formatPrice(priceCents: number | string): string {
    const centsNumber =
      typeof priceCents === 'string' ? parseFloat(priceCents) : priceCents;
    return (centsNumber / 100).toFixed(2);
  }

  getEmptyForm(): ProductFormModel {
    return {
      name: '',
      description: '',
      price: 0,
      type: 'physical',
      imageUrl: '',
      stock: 0,
      active: true,
      catalogId: null,
    };
  }

  startCreate(): void {
    this.isCreating = true;
    this.isEditing = false;
    this.selectedProduct = null;
    this.productForm = this.getEmptyForm();
  }

  startEdit(product: Product): void {
    this.isEditing = true;
    this.isCreating = false;
    this.selectedProduct = product;
    this.productForm = {
      id: product.id,
      name: product.name,
      description: product.description,
      price: product.priceCents / 100,
      type: product.type,
      imageUrl: product.imageUrl,
      stock: product.stock,
      active: product.active,
      catalogId: product.catalogId ?? null,
    };
  }

  cancelEdit(): void {
    this.isEditing = false;
    this.isCreating = false;
    this.selectedProduct = null;
    this.productForm = this.getEmptyForm();
  }

  saveProduct(): void {
    if (this.isCreating) {
      this.createProduct();
    } else if (this.isEditing && this.selectedProduct) {
      this.updateProduct();
    }
  }

  createProduct(): void {
    this.loading = true;
    this.error = null;
    const dto: CreateProductDto = {
      name: this.productForm.name,
      description: this.productForm.description,
      priceCents: Math.round(this.productForm.price * 100),
      type: this.productForm.type,
      imageUrl: this.productForm.imageUrl,
      stock: this.productForm.stock,
      active: this.productForm.active,
      catalogId: this.productForm.catalogId || null,
    };
    this.storeService.createProduct(dto, this.workspaceSlug).subscribe({
      next: () => {
        this.loadProducts();
        this.cancelEdit();
        this.loading = false;
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to create product');
        this.loading = false;
      },
    });
  }

  updateProduct(): void {
    if (!this.selectedProduct) return;

    this.loading = true;
    this.error = null;
    const dto: UpdateProductDto = {
      name: this.productForm.name,
      description: this.productForm.description,
      priceCents: Math.round(this.productForm.price * 100),
      type: this.productForm.type,
      imageUrl: this.productForm.imageUrl,
      stock: this.productForm.stock,
      active: this.productForm.active,
      catalogId: this.productForm.catalogId || null,
    };
    this.storeService
      .updateProduct(this.selectedProduct.id, dto, this.workspaceSlug)
      .subscribe({
        next: () => {
          this.loadProducts();
          this.cancelEdit();
          this.loading = false;
        },
        error: (err) => {
          this.error = describeHttpError(err, 'Failed to update product');
          this.loading = false;
        },
      });
  }

  async deleteProduct(product: Product): Promise<void> {
    if (!this.workspaceSlug || this.loading) return;
    const { confirmed } = await this.confirm.confirm({
      level: 'plain',
      title: 'Delete product',
      body: `Delete "${product.name}"? Customers will no longer be able to buy it. This cannot be undone.`,
      confirmLabel: 'Delete product',
      destructive: true,
    });
    if (!confirmed) return;

    this.loading = true;
    this.error = null;
    this.storeService.deleteProduct(product.id, this.workspaceSlug).subscribe({
      next: () => {
        this.loadProducts();
        this.loading = false;
      },
      error: (err) => {
        this.error = describeHttpError(err, 'Failed to delete product');
        this.loading = false;
      },
    });
  }
}
