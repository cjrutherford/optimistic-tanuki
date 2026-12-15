import { Component, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { LoginBlockComponent } from '@optimistic-tanuki/auth-ui';
import { ShoppingCartComponent } from '@optimistic-tanuki/store-ui';
import { CartService } from '../../services/cart.service';
import { CheckoutService, Receipt } from '../../services/checkout.service';
import type { StorePurchase } from '@optimistic-tanuki/store-contracts';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';

@Component({
  selector: 'store-checkout',
  standalone: true,
  imports: [
    RouterLink,
    ButtonComponent,
    StateMessageComponent,
    ShoppingCartComponent,
    LoginBlockComponent,
    CurrencyPipe,
  ],
  template: ` <main class="checkout-page">
    <h1>Checkout</h1>
    @if(!checkout.enabled()){
    <otui-state-message
      tone="info"
      headline="Online purchases are not available yet"
      body="Your selections remain in this cart. No order has been placed and no payment has been taken. Prices and availability must be confirmed when ordering becomes available."
    />
    }@else{
    <otui-state-message
      tone="info"
      headline="Stripe test mode"
      body="Use a test account and a test card. No real money changes hands."
    />
    @if(error()){<otui-state-message
      tone="danger"
      headline="Checkout needs attention"
      [body]="error()"
    />} @if(busy()){<otui-state-message
      tone="info"
      headline="Checking with the Store…"
    />} @if(loginRequired()){
    <lib-login-block
      appId="store"
      title="Sign in to continue"
      [showOAuth]="false"
      (submitEvent)="login($event.email, $event.password)"
    />
    }@else if(receipt();as r){
    <h2>Test {{ r.kind }} · {{ r.status }}</h2>
    <p>Receipt {{ r.id }}</p>
    @for(line of r.lines;track $index){
    <p>
      {{ line.quantity }} × {{ line.name }} ·
      {{ line.unitPriceCents / 100 | currency : 'USD' }} each
    </p>
    }
    <strong>Total {{ r.amountCents / 100 | currency : 'USD' }}</strong>
    @for(entry of r.entries;track entry.kind){
    <p>{{ entry.kind }} {{ entry.amountCents / 100 | currency : 'USD' }}</p>
    } @if(r.status==='open'){
    <otui-state-message
      tone="info"
      headline="Payment unconfirmed"
      body="Retry with a test card or cancel to release the reservation."
    />
    @if(r.checkoutUrl){<otui-button [disabled]="busy()" (action)="redirect(r)"
      >Resume Stripe test checkout</otui-button
    >}
    <otui-button [disabled]="busy()" (action)="submit('cancel')"
      >Cancel reservation</otui-button
    >
    }
    <otui-button [disabled]="busy()" (action)="submit()"
      >Refresh receipt</otui-button
    >
    }@else if(id){
    <otui-button [disabled]="busy()" (action)="submit()"
      >Check receipt</otui-button
    >
    }@else if(draftId&&!draft){
    <otui-state-message
      tone="info"
      headline="This selection has expired"
      body="Return to bookings or donations to start again."
    />
    }@else if(draft||cart.items().length){ @if(draft&&draft.kind!=='product'){
    <p>
      Test {{ draft.kind }} · {{ draft.amountCents / 100 | currency : 'USD' }}
    </p>
    @if(draft.kind==='booking'){
    <p>{{ draft.title }} · {{ draft.startTime }} – {{ draft.endTime }}</p>
    } }
    <otui-button [disabled]="busy()" (action)="submit()"
      >Continue to Stripe test checkout</otui-button
    >
    } } @if(!draftId&&!id){
    <store-shopping-cart
      [items]="cart.items()"
      [showCheckout]="false"
      (updateQuantity)="cart.updateQuantity($event.productId, $event.quantity)"
      (removeItem)="cart.remove($event)"
    />
    }
    <otui-button
      routerLink="/catalog"
      [queryParams]="catalog ? { catalogId: catalog } : {}"
      >Back to catalog</otui-button
    >
  </main>`,
  styles: [
    '.checkout-page {max-width:72rem;margin:0 auto;padding:clamp(1rem,4vw,2rem);display:grid;gap:1.5rem;overflow-wrap:anywhere;}',
  ],
})
export class CheckoutComponent {
  readonly cart = inject(CartService);
  readonly checkout = inject(CheckoutService);
  private router = inject(Router);
  private params = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly catalog = this.params.get('catalogId');
  readonly draftId = this.params.get('draft');
  readonly draft = this.draftId ? this.checkout.draft(this.draftId) : null;
  id = this.params.get('receipt');
  receipt = signal<Receipt | null>(null);
  error = signal('');
  busy = signal(false);
  loginRequired = signal(false);
  constructor() {
    if (this.id) this.submit();
  }
  login(email: string, password: string) {
    if (this.busy()) return;
    this.busy.set(true);
    this.checkout.login(email, password).subscribe({
      next: () => {
        this.busy.set(false);
        this.loginRequired.set(false);
        this.submit();
      },
      error: () => {
        this.busy.set(false);
        this.error.set('Sign-in failed. Check your account and try again.');
      },
    });
  }
  redirect(r: Receipt) {
    if (r.checkoutUrl?.startsWith('https://checkout.stripe.com/'))
      window.location.assign(r.checkoutUrl);
  }
  submit(action: 'refresh' | 'cancel' = 'refresh') {
    if (this.busy()) return;
    const purchase: StorePurchase = this.draft ?? {
      kind: 'product',
      catalogId: this.catalog ?? undefined,
      items: this.cart.items().map(({ productId, priceCents, quantity }) => ({
        productId,
        priceCents,
        quantity,
      })),
    };
    const starting = !this.id;
    this.error.set('');
    this.busy.set(true);
    try {
      const request = this.id
        ? this.checkout.update(this.id, action)
        : this.checkout.start(purchase);
      request.pipe(finalize(() => this.busy.set(false))).subscribe({
        next: (r) => {
          this.id = r.id;
          this.receipt.set(r);
          if (starting) {
            this.checkout.remember(purchase, r.id, this.draftId);
            void this.router.navigate(['/checkout'], {
              queryParams: { receipt: r.id },
              replaceUrl: true,
            });
            if (r.status === 'open') this.redirect(r);
          }
          this.checkout.finish(r, this.cart);
        },
        error: (e: HttpErrorResponse) => {
          if (e.status === 401 || e.status === 403)
            this.loginRequired.set(true);
          else
            this.error.set(
              e.status === 409
                ? e.error.message
                : 'Could not confirm checkout. Retry the same request.'
            );
        },
      });
    } catch {
      this.busy.set(false);
      this.error.set('Allow session storage to safely retry checkout.');
    }
  }
}
