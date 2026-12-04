import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { OrderManagementComponent } from './order-management.component';
import { StoreService } from '../services/store.service';

describe('OrderManagementComponent', () => {
  const storeService = {
    getOrders: jest.fn(),
    updateOrder: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    storeService.getOrders.mockReturnValue(
      of([
        {
          id: 'order-1',
          userId: 'user-1',
          status: 'pending',
          totalCents: 7500,
          currency: 'USD',
          items: [
            {
              id: 'item-1',
              orderId: 'order-1',
              productId: 'product-1',
              quantity: 2,
              unitPriceCents: 3750,
            },
          ],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
    );
    storeService.updateOrder.mockReturnValue(of({ id: 'order-1' }));

    await TestBed.configureTestingModule({
      imports: [OrderManagementComponent],
      providers: [
        provideRouter([]),
        { provide: StoreService, useValue: storeService },
      ],
    }).compileComponents();
  });

  it('renders the page header and narrows orders by search and status', () => {
    const fixture = TestBed.createComponent(OrderManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(
      fixture.nativeElement.querySelector('ot-owner-page-header h1')
        ?.textContent
    ).toContain('Orders');

    component.onSearch('nomatch');
    expect(component.filteredOrders).toHaveLength(0);
    component.onSearch('user-1');
    expect(component.filteredOrders).toHaveLength(1);
    component.filterStatus = 'completed';
    expect(component.filteredOrders).toHaveLength(0);
    component.clearFilters();
    expect(component.filteredOrders).toHaveLength(1);
  });

  it('shows a failed load as an error with Retry, not an empty list', () => {
    storeService.getOrders.mockReturnValueOnce(
      throwError(() => new Error('boom'))
    );
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(OrderManagementComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.loadError).toBe(
      'Failed to load orders: boom'
    );
    expect(el.querySelector('ot-owner-state[kind="error"]')).toBeTruthy();
    expect(el.querySelector('ot-owner-state[kind="empty"]')).toBeNull();
    expect(el.querySelector('otui-ag-grid')).toBeNull();

    (el.querySelector('.owner-state__button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.loadError).toBeNull();
    expect(el.querySelector('otui-ag-grid')).toBeTruthy();
  });

  it('updates an order status and reloads', () => {
    const fixture = TestBed.createComponent(OrderManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.updateOrderStatus(component.orders[0], 'completed');

    expect(storeService.updateOrder).toHaveBeenCalledWith('order-1', {
      status: 'completed',
    });
    expect(storeService.getOrders).toHaveBeenCalledTimes(2);
  });

  it('reports a failed status update without hiding the list', () => {
    storeService.updateOrder.mockReturnValueOnce(
      throwError(() => new Error('nope'))
    );
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(OrderManagementComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.updateOrderStatus(component.orders[0], 'completed');

    expect(component.error).toBe('Failed to update order status: nope');
    expect(component.loadError).toBeNull();
  });

  it('renders orders through the shared ag-grid table', () => {
    const fixture = TestBed.createComponent(OrderManagementComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('otui-ag-grid')).toBeTruthy();
  });

  it('renders an accessible, dismissible dialog for order details', () => {
    const fixture = TestBed.createComponent(OrderManagementComponent);
    fixture.detectChanges();
    fixture.componentInstance.viewOrder(fixture.componentInstance.orders[0]);
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute('aria-labelledby')).toBe('order-details-title');
    expect(
      fixture.nativeElement.querySelector(
        'button[aria-label="Close order details"]'
      )
    ).toBeTruthy();
  });
});
