import { CartService } from './cart.service';
import { Injectable, inject, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import type { StorePurchase } from '@optimistic-tanuki/store-contracts';

export interface Receipt {
  id: string;
  status: string;
  amountCents: number;
  kind: string;
  checkoutUrl?: string;
  lines: { name: string; quantity: number; unitPriceCents: number }[];
  entries: { kind: string; amountCents: number }[];
}
@Injectable({ providedIn: 'root' })
export class CheckoutService {
  private http = inject(HttpClient);
  private router = inject(Router);
  readonly enabled = signal(false);
  readonly endpoint = '/api/store/checkout';
  readonly headers = {
    'X-ot-appscope': 'store',
    'X-ot-app-id': 'store',
    'X-ot-session-mode': 'cookie',
  };
  constructor() {
    if (isPlatformBrowser(inject(PLATFORM_ID)))
      this.http
        .get<{ enabled: boolean }>(this.endpoint + '/available')
        .subscribe({
          next: (r) => this.enabled.set(r.enabled === true),
          error: () => this.enabled.set(false),
        });
  }
  review(purchase: StorePurchase) {
    if (!this.enabled()) return;
    const draft = crypto.randomUUID();
    sessionStorage.setItem('store-draft-' + draft, JSON.stringify(purchase));
    return this.router.navigate(['/checkout'], { queryParams: { draft } });
  }
  draft(key: string): StorePurchase | null {
    try {
      return JSON.parse(sessionStorage.getItem('store-draft-' + key) || 'null');
    } catch {
      return null;
    }
  }
  remember(purchase: StorePurchase, id: string, draftId: string | null) {
    sessionStorage.setItem('store-receipt-' + id, JSON.stringify(purchase));
    if (draftId) sessionStorage.removeItem('store-draft-' + draftId);
  }
  finish(r: Receipt, cart: CartService) {
    if (
      !['paid', 'fulfilled', 'expired', 'refunded', 'cancelled'].includes(
        r.status
      )
    )
      return;
    const key = 'store-receipt-' + r.id;
    const purchase: StorePurchase | null = JSON.parse(
      sessionStorage.getItem(key) || 'null'
    );
    if (!purchase) return;
    if (
      purchase.kind === 'product' &&
      ['paid', 'fulfilled'].includes(r.status) &&
      JSON.stringify(purchase.items) ===
        JSON.stringify(
          cart.items().map(({ productId, priceCents, quantity }) => ({
            productId,
            priceCents,
            quantity,
          }))
        )
    )
      cart.clear();
    sessionStorage.removeItem('store-pending-' + JSON.stringify(purchase));
    sessionStorage.removeItem(key);
  }
  start(purchase: StorePurchase) {
    const key = 'store-pending-' + JSON.stringify(purchase);
    const requestId = sessionStorage.getItem(key) || crypto.randomUUID();
    sessionStorage.setItem(key, requestId);
    return this.http.post<Receipt>(
      this.endpoint,
      { purchase, requestId },
      { headers: this.headers }
    );
  }
  update(id: string, action: 'refresh' | 'cancel') {
    return this.http.post<Receipt>(
      this.endpoint + '/' + encodeURIComponent(id) + '/' + action,
      {},
      { headers: this.headers }
    );
  }
  login(email: string, password: string) {
    return this.http.post(
      '/api/authentication/login',
      { email, password },
      { headers: this.headers }
    );
  }
}
