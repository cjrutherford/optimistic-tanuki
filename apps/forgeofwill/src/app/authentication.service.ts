import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  LoginRequest,
  RegisterRequest,
  UserDto,
} from '@optimistic-tanuki/ui-models';
import { BehaviorSubject, firstValueFrom } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class AuthenticationService {
  isAuthenticated: BehaviorSubject<boolean> = new BehaviorSubject<boolean>(
    false
  );
  userData: BehaviorSubject<UserDto | null> =
    new BehaviorSubject<UserDto | null>(null);

  constructor(private readonly http: HttpClient) {}

  isAuthenticated$() {
    return this.isAuthenticated.asObservable();
  }

  register(data: RegisterRequest) {
    return this.http.post<{ data?: { verificationPending?: boolean } }>(
      '/api/authentication/register',
      data
    );
  }

  login(data: LoginRequest) {
    return firstValueFrom(
      this.http.post<{ data: Record<string, never> }>(
        '/api/authentication/login',
        data,
        {
          headers: { 'X-ot-session-mode': 'cookie' },
          withCredentials: true,
        }
      )
    );
  }

  currentSession() {
    return firstValueFrom(
      this.http.get<{ data: UserDto }>('/api/authentication/session', {
        withCredentials: true,
      })
    );
  }

  setToken(token: string) {
    const payload = JSON.parse(atob(token.split('.')[1]));
    this.userData.next(payload);
    this.isAuthenticated.next(true);

    const expiresAt = payload.exp * 1000;
    const timeout = expiresAt - Date.now();

    setTimeout(() => {
      this.isAuthenticated.next(false);
      this.userData.next(null);
    }, timeout);
  }
}
