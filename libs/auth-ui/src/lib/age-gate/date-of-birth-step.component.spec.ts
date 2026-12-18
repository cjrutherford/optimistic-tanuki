import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ageFromDateOfBirth } from './age';
import {
  DateOfBirthStepComponent,
  DateOfBirthStepResult,
} from './date-of-birth-step.component';

describe('ageFromDateOfBirth', () => {
  const now = new Date('2026-06-15T00:00:00Z');
  it('counts whole years and rejects invalid dates', () => {
    expect(ageFromDateOfBirth('2000-06-15', now)).toBe(26);
    expect(ageFromDateOfBirth('2000-06-16', now)).toBe(25);
    expect(ageFromDateOfBirth('2000-02-31', now)).toBeNull();
    expect(ageFromDateOfBirth('', now)).toBeNull();
  });
});

describe('DateOfBirthStepComponent', () => {
  let component: DateOfBirthStepComponent;
  let fixture: ComponentFixture<DateOfBirthStepComponent>;
  let emitted: DateOfBirthStepResult[];

  beforeEach(() => {
    fixture = TestBed.createComponent(DateOfBirthStepComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.submitted.subscribe((r) => emitted.push(r));
  });

  it('keeps labelled native date and guardian controls inside the themed form', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const date = root.querySelector<HTMLInputElement>(
      'lib-text-input #dob-step-date'
    )!;
    expect(date.type).toBe('date');
    expect(date.required).toBe(true);
    expect(date.labels?.[0].textContent).toBe('Date of birth');
    const button = root.querySelector<HTMLButtonElement>('otui-button button')!;
    expect(button.disabled).toBe(true);
    date.value = `${new Date().getUTCFullYear() - 15}-01-01`;
    date.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    const email = root.querySelector<HTMLInputElement>(
      'lib-text-input #dob-step-guardian'
    )!;
    expect(email.type).toBe('email');
    expect(email.required).toBe(true);
    expect(button.textContent).toContain('Request permission');
    email.value = 'parent@example.com';
    email.dispatchEvent(new Event('input'));
    button.click();
    expect(emitted).toEqual([
      { dateOfBirth: date.value, guardianEmail: email.value },
    ]);
  });

  it('emits the date for an adult', () => {
    component.dateOfBirth = '1990-01-01';
    component.submit();
    expect(emitted).toEqual([{ dateOfBirth: '1990-01-01' }]);
  });

  it('requires a guardian email for a teen', () => {
    const year = new Date().getUTCFullYear() - 15;
    component.dateOfBirth = `${year}-01-01`;
    component.submit();
    expect(emitted).toEqual([]);
    component.guardianEmail = 'parent@example.com';
    component.submit();
    expect(emitted[0].guardianEmail).toBe('parent@example.com');
  });

  it('blocks under 13', () => {
    const year = new Date().getUTCFullYear() - 10;
    component.dateOfBirth = `${year}-01-01`;
    component.submit();
    expect(emitted).toEqual([]);
  });
});
