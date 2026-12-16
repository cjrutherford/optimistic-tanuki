import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { LoginBlockComponent } from '@optimistic-tanuki/auth-ui';
import { AuthStateService } from '../../services/auth-state.service';
import { LoginComponent } from './login.component';

describe('Towne Square shared-account login', () => {
  it('keeps the birth date and requests guardian email on the second challenge', async () => {
    const login = jest
      .fn()
      .mockRejectedValueOnce({
        status: 422,
        error: { code: 'AGE_CHECK_REQUIRED' },
      })
      .mockRejectedValueOnce({
        status: 422,
        error: { code: 'GUARDIAN_EMAIL_REQUIRED' },
      })
      .mockResolvedValueOnce('pending');
    TestBed.configureTestingModule({
      imports: [LoginComponent, HttpClientTestingModule],
      providers: [
        provideRouter([]),
        { provide: AuthStateService, useValue: { login } },
      ],
    });
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const block: LoginBlockComponent = fixture.debugElement.query(
      By.directive(LoginBlockComponent)
    ).componentInstance;
    block.loginForm.patchValue({
      email: 'test@example.invalid',
      password: 'test-password',
    });
    block.onSubmit();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('#login-date-of-birth')
    ).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('#login-guardian-email')
    ).toBeNull();
    block.loginForm.patchValue({ dateOfBirth: '2011-01-01' });
    block.onSubmit();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('#login-guardian-email')
    ).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('[role=alert]')).toHaveLength(
      1
    );
    block.loginForm.patchValue({ guardianEmail: 'guardian@example.invalid' });
    block.onSubmit();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(login).toHaveBeenLastCalledWith(
      expect.objectContaining({
        dateOfBirth: '2011-01-01',
        guardianEmail: 'guardian@example.invalid',
      })
    );
    expect(fixture.nativeElement.textContent).toContain(
      'permission request was sent'
    );
  });
});
