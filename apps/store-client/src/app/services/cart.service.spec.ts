import { TestBed } from '@angular/core/testing';
import { CartService } from './cart.service';

describe('Store cart', () => {
  const product = {
    id: 'real-product',
    name: 'Real product',
    priceCents: 1299,
    stock: 5,
    type: 'physical',
  };
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });
  const cart = () => TestBed.inject(CartService);
  it('starts empty without demo merchandise', () =>
    expect(cart().items()).toEqual([]));
  it('adds the selected product and combines repeated additions', () => {
    cart().add(product);
    cart().add(product);
    expect(cart().items()).toEqual([
      expect.objectContaining({
        productId: product.id,
        quantity: 2,
        priceCents: 1299,
      }),
    ]);
  });
  it('rejects invalid amounts and quantities', () => {
    cart().add({ ...product, priceCents: -1 });
    expect(cart().items()).toEqual([]);
    cart().add(product);
    for (const quantity of [0, -1, 1.5, NaN, Infinity])
      cart().updateQuantity(product.id, quantity);
    expect(cart().items()[0].quantity).toBe(1);
  });
  it('restores real selections on reload and persists removal', () => {
    cart().add(product);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    expect(cart().items()[0].productId).toBe(product.id);
    cart().remove(product.id);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    expect(cart().items()).toEqual([]);
  });
  it('recovers from corrupt browser storage', () => {
    localStorage.setItem('hai-store-cart-v1', '{broken');
    expect(cart().items()).toEqual([]);
  });
});
