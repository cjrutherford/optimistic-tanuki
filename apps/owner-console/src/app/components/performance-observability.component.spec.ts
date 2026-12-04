import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { PerformanceObservabilityComponent } from './performance-observability.component';
import { PerformanceObservabilityService } from '../services/performance-observability.service';

interface ServiceStub {
  summary: jest.Mock;
  alerts: jest.Mock;
  runtime: jest.Mock;
  acknowledge: jest.Mock;
}

describe('PerformanceObservabilityComponent', () => {
  let service: ServiceStub;

  function create() {
    TestBed.configureTestingModule({
      imports: [PerformanceObservabilityComponent],
      providers: [
        { provide: PerformanceObservabilityService, useValue: service },
      ],
    });
    const fixture = TestBed.createComponent(PerformanceObservabilityComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    service = {
      summary: jest.fn(() => of([])),
      alerts: jest.fn(() => of([])),
      runtime: jest.fn(() => of([])),
      acknowledge: jest.fn(),
    };
  });

  it('titles the page and shows empty states when nothing has been reported', () => {
    const text = create().nativeElement.textContent;
    expect(text).toContain('Performance');
    expect(text).toContain('No performance samples have arrived yet.');
    expect(text).toContain('No alerts recorded.');
  });

  it('shows an error with Retry, not zero counts, when the load fails', () => {
    service.summary.mockReturnValue(throwError(() => new Error('down')));
    const fixture = create();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('temporarily unavailable');
    expect(text).toContain('Retry');
    expect(text).not.toContain('Apps reporting');

    service.summary.mockReturnValue(of([]));
    fixture.componentInstance.reload();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Apps reporting');
  });
});
