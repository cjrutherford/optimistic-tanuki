import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { ShoppingCartComponent } from '@optimistic-tanuki/store-ui';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'store-checkout',
  standalone: true,
  imports: [
    RouterLink,
    ButtonComponent,
    StateMessageComponent,
    ShoppingCartComponent,
  ],
  template: `
    <main class="checkout-page">
      <h1>Checkout</h1>
      <otui-state-message
        tone="info"
        headline="Online purchases are not available yet"
        body="Your selections remain in this cart. No order has been placed and no payment has been taken. Prices and availability must be confirmed when ordering becomes available."
      />
      <store-shopping-cart
        [items]="cart.items()"
        [showCheckout]="false"
        (updateQuantity)="
          cart.updateQuantity($event.productId, $event.quantity)
        "
        (removeItem)="cart.remove($event)"
      />
      <otui-button routerLink="/catalog" queryParamsHandling="preserve"
        >Back to catalog</otui-button
      >
    </main>
  `,
  styles: [
    '.checkout-page { max-width: 72rem; margin: 0 auto; padding: clamp(1rem, 4vw, 2rem); display: grid; gap: 1.5rem; }',
  ],
})
export class CheckoutComponent {
  readonly cart = inject(CartService);
}
