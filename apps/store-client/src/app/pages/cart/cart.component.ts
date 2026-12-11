import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ShoppingCartComponent } from '@optimistic-tanuki/store-ui';
import { CartService } from '../../services/cart.service';
import { Router } from '@angular/router';

@Component({
  selector: 'store-cart',
  standalone: true,
  imports: [CommonModule, ShoppingCartComponent],
  templateUrl: './cart.component.html',
  styleUrls: ['./cart.component.scss'],
})
export class CartComponent {
  private readonly cart = inject(CartService);
  get items() {
    return this.cart.items();
  }

  constructor(private router: Router) {}

  onUpdateQuantity(event: { productId: string; quantity: number }): void {
    this.cart.updateQuantity(event.productId, event.quantity);
  }

  onRemoveItem(productId: string): void {
    this.cart.remove(productId);
  }

  onCheckout(): void {
    this.router.navigate(['/checkout'], { queryParamsHandling: 'preserve' });
  }
}
