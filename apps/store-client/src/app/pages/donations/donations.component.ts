import { Component, inject } from '@angular/core';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { TextInputComponent } from '@optimistic-tanuki/form-ui';
import { CheckoutService } from '../../services/checkout.service';

@Component({
  selector: 'store-donations',
  standalone: true,
  imports: [ButtonComponent, StateMessageComponent, TextInputComponent],
  templateUrl: './donations.component.html',
  styleUrls: ['./donations.component.scss'],
})
export class DonationsComponent {
  readonly checkout = inject(CheckoutService);
  amount = '';
  get cents() {
    return /^\d{1,6}(\.\d{1,2})?$/.test(this.amount)
      ? Math.round(Number(this.amount) * 100)
      : 0;
  }
  review() {
    if (this.cents >= 50)
      this.checkout.review({ kind: 'donation', amountCents: this.cents });
  }
}
