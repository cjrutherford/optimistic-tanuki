import { TestBed } from '@angular/core/testing';
import { CheckoutService } from '../../services/checkout.service';
import { DonationsComponent } from './donations.component';
it('reviews whole cents only and never records a pledge', () => {
  const review = jest.fn();
  TestBed.configureTestingModule({
    providers: [{ provide: CheckoutService, useValue: { review } }],
  });
  const page = TestBed.runInInjectionContext(() => new DonationsComponent());
  for (const value of ['0.49', '-1', '5.645', '1e2']) {
    page.amount = value;
    page.review();
  }
  expect(review).not.toHaveBeenCalled();
  page.amount = '11.99';
  page.review();
  expect(review).toHaveBeenCalledWith({ kind: 'donation', amountCents: 1199 });
});
