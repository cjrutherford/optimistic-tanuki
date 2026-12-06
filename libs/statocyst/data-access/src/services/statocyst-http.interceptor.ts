import {
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { makeEnvironmentProviders } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';

/** Mirrors STATOCYST_APP_SCOPE; constants pulls node-only code into web bundles. */
const STATOCYST_APP_SCOPE = 'statocyst';

/** Gateway routes this app talks to: its own API and the login/session API. */
const GATEWAY_PREFIXES = ['/api/statocyst', '/api/authentication'];

/**
 * Pins every Statocyst gateway call to the statocyst app scope and the cookie
 * session: `x-ot-appscope`, `x-ot-app-id` and `X-ot-session-mode: cookie`
 * headers, plus `withCredentials` so the browser sends the session cookie.
 * Other URLs pass through untouched.
 */
export const statocystHttpInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
) => {
  // Admin routes belong to the owner console and use its own scope.
  if (
    req.url.startsWith('/api/statocyst/admin') ||
    !GATEWAY_PREFIXES.some((prefix) => req.url.startsWith(prefix))
  ) {
    return next(req);
  }
  return next(
    req.clone({
      setHeaders: {
        'x-ot-appscope': STATOCYST_APP_SCOPE,
        'x-ot-app-id': STATOCYST_APP_SCOPE,
        'X-ot-session-mode': 'cookie',
      },
      withCredentials: true,
    })
  );
};

/** Registers HttpClient with the Statocyst interceptor so it cannot be forgotten. */
export function provideStatocystDataAccess() {
  return makeEnvironmentProviders([
    provideHttpClient(withInterceptors([statocystHttpInterceptor])),
  ]);
}
