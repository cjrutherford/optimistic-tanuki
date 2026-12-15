import { TestBed } from '@angular/core/testing';
import { FinanceService } from '@optimistic-tanuki/finance-data-access';
import { AssetTrackerComponent } from './asset-tracker.component';

describe('asset denominations', () => {
  it('defaults new assets to USD and submits the selected currency unchanged', async () => {
    const api = {
      getInventoryItems: jest.fn().mockResolvedValue([]),
      createInventoryItem: jest.fn().mockResolvedValue({}),
    };
    await TestBed.configureTestingModule({
      imports: [AssetTrackerComponent],
      providers: [{ provide: FinanceService, useValue: api }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AssetTrackerComponent);
    expect(fixture.componentInstance.draft.currency).toBe('USD');
    fixture.componentInstance.draft = {
      name: 'Asset',
      category: 'equipment',
      quantity: 1,
      unitValue: 10,
      currency: 'EUR',
    };
    await fixture.componentInstance.saveAsset();
    expect(api.createInventoryItem).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'EUR', unitValue: 10 })
    );
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('lib-text-input[name="currency"]')
    ).not.toBeNull();
  });
});
