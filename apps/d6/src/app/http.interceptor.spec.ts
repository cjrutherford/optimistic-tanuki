import { HttpErrorResponse, HttpRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom, throwError } from 'rxjs';
import { AuthInterceptor } from './http.interceptor';
import { AuthStateService } from './services/auth-state.service';

describe('D6 signed-out authentication', () => {
  const logout = jest.fn();
  const navigate = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthStateService, useValue: { logout } },
        { provide: Router, useValue: { navigate } },
      ],
    });
  });

  it.each([
    ['/api/authentication/session', false],
    ['/api/authentication/login', false],
    ['/api/authentication/logout', false],
    ['/api/oauth/pending/example/link', false],
    ['https://d6.christopherrutherford.net/api/oauth/callback/redeem', false],
    ['/api/profile', true],
  ] as const)('handles a 401 at %s', async (path, expired) => {
    const error = new HttpErrorResponse({ status: 401 });
    const request = TestBed.runInInjectionContext(() =>
      AuthInterceptor(new HttpRequest('GET', path), () =>
        throwError(() => error)
      )
    );
    await expect(firstValueFrom(request)).rejects.toBe(error);
    expect(logout).toHaveBeenCalledTimes(expired ? 1 : 0);
    expect(navigate).toHaveBeenCalledTimes(expired ? 1 : 0);
  });
});
