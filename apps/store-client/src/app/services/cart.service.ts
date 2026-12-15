import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import type { CartItem, Product } from '@optimistic-tanuki/store-ui';

const STORAGE_KEY = 'hai-store-cart-v1';
const validQuantity = (value: number) =>
  Number.isSafeInteger(value) && value > 0 && value <= 999;
const validPrice = (value: number) =>
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= Math.floor(Number.MAX_SAFE_INTEGER / (999 * 100));

/** Selections only. Prices and stock must be revalidated by the checkout API. */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly state = signal<CartItem[]>([]);
  readonly items = this.state.asReadonly();

  constructor() {
    if (!this.browser) return;
    try {
      const saved: unknown = JSON.parse(
        localStorage.getItem(STORAGE_KEY) ?? '[]'
      );
      if (
        Array.isArray(saved) &&
        saved.length <= 100 &&
        saved.every(
          (item) =>
            item &&
            typeof item.productId === 'string' &&
            typeof item.name === 'string' &&
            validPrice(item.priceCents) &&
            validQuantity(item.quantity) &&
            (item.imageUrl === undefined || typeof item.imageUrl === 'string')
        )
      )
        this.state.set(saved);
    } catch {
      /* Blocked or corrupt storage must not prevent shopping. */
    }
  }

  add(product: Product): void {
    if (
      !product.id ||
      !validPrice(product.priceCents) ||
      !Number.isFinite(product.stock) ||
      product.stock <= 0
    )
      return;
    const existing = this.state().find((item) => item.productId === product.id);
    if (existing) {
      this.updateQuantity(product.id, existing.quantity + 1);
    } else if (this.state().length < 100) {
      this.commit([
        ...this.state(),
        {
          productId: product.id,
          name: product.name,
          priceCents: product.priceCents,
          quantity: 1,
          imageUrl: product.imageUrl,
        },
      ]);
    }
  }

  updateQuantity(productId: string, quantity: number): void {
    if (!validQuantity(quantity)) return;
    this.commit(
      this.state().map((item) =>
        item.productId === productId ? { ...item, quantity } : item
      )
    );
  }

  remove(productId: string): void {
    this.commit(this.state().filter((item) => item.productId !== productId));
  }

  clear() {
    this.commit([]);
  }
  private commit(items: CartItem[]): void {
    this.state.set(items);
    if (!this.browser) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* Current-tab selections remain usable when storage is unavailable. */
    }
  }
}
