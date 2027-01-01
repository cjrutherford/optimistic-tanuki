import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ServicesGridComponent } from './services-grid.component';

describe('ServicesGridComponent', () => {
  let component: ServicesGridComponent;
  let fixture: ComponentFixture<ServicesGridComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ServicesGridComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ServicesGridComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('explains availability and links to the independent business', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Work with me');
    expect(element.textContent).toContain(
      'full-time roles, contract work and consulting'
    );
    expect(element.textContent).toContain('South Georgia');
    expect(
      element.querySelector(
        'a[href="https://hopefulaspirationsindustries.com"]'
      )
    ).not.toBeNull();
    expect(element.querySelector('ul')?.textContent).toContain('coding agents');
  });

  it('closes with one clear next step', () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelectorAll('a[href="#contact"]')).toHaveLength(1);
  });
});
