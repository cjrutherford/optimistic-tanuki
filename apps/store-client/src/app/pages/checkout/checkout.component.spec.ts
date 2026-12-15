import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { appRoutes } from '../../app.routes';
import { CartService } from '../../services/cart.service';
import { CheckoutComponent } from './checkout.component';

describe('Store checkout entry', () => {
  it('reaches checkout from a real cart without offering a fake purchase', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(appRoutes),
      ],
    });
    TestBed.inject(CartService).add({
      id: 'actual',
      name: 'Selected product',
      priceCents: 1599,
      stock: 3,
      type: 'physical',
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/checkout', CheckoutComponent);
    const page = harness.routeNativeElement!;
    expect(page.textContent).toContain('Selected product');
    expect(page.textContent).toContain(
      'Online purchases are not available yet'
    );
    expect(page.textContent).toContain('No order has been placed');
    expect(
      page.querySelector('store-shopping-cart .checkout-action')
    ).toBeNull();
    expect(page.querySelector('[routerlink="/catalog"]')).toBeTruthy();
  });
});
