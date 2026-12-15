import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { DepositComponent } from './deposit.component';
import { FieldFlowApiService } from '../../services/field-flow-api.service';
import { BrandConfigService } from '@optimistic-tanuki/whitebox-brand-config';

describe('DepositComponent', () => {
  let component: DepositComponent;
  let fixture: ComponentFixture<DepositComponent>;
  let apiService: FieldFlowApiService;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DepositComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        FieldFlowApiService,
        BrandConfigService,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DepositComponent);
    component = fixture.componentInstance;
    apiService = TestBed.inject(FieldFlowApiService);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('does not expose raw card fields', () => {
    expect(Object.prototype.hasOwnProperty.call(component, 'cardNumber')).toBe(
      false
    );
    expect(Object.prototype.hasOwnProperty.call(component, 'cvc')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(component, 'expiryDate')).toBe(
      false
    );
  });

  it('shows the hold without starting checkout', () => {
    expect(fixture.nativeElement.textContent).toContain(
      'Deposits are unavailable'
    );
    expect(fixture.nativeElement.querySelector('button,input')).toBeNull();
    httpMock.expectNone('/api/v1/flow/payments/deposit');
  });
  it('never uses slice or whitebox in client copy', () => {
    const text = fixture.nativeElement.textContent?.toLowerCase() || '';
    expect(text).not.toContain('slice');
    expect(text).not.toContain('whitebox');
  });
});
