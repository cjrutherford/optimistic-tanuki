import { HttpInterceptorFn } from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { AuthStateService } from './state/auth-state.service';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { isAccountRightsRequest } from '@optimistic-tanuki/common-ui';

export const AuthInterceptor: HttpInterceptorFn = (req, next) => {
  // Resolved lazily: AuthStateService's constructor sends the session request
  // through this interceptor, so injecting it eagerly is circular.
  const injector = inject(Injector);
  const router = inject(Router);
  // Determine app scope based on API route to align with
  // permissions configuration (social endpoints use the
  // "social" app scope, blogging uses "blogging", etc.).
  let appScope = 'client-interface';
  const url = req.url || '';

  if (url.includes('/api/social/guardian/')) {
    // Guardian content remains bound to the authenticated application even
    // though its routes share the Social API prefix.
    appScope = 'client-interface';
  } else if (
    url.includes('/api/social') ||
    url.includes('/api/workspaces/communities')
  ) {
    appScope = 'social';
  } else if (url.includes('/api/blog')) {
    appScope = 'blogging';
  } else if (url.includes('/api/project')) {
    appScope = 'project-planning';
  }

  const clonedRequest = req.clone({
    setHeaders: {
      'X-ot-appscope': appScope,
      'X-ot-session-mode': 'cookie',
    },
    withCredentials: true,
  });

  return next(clonedRequest).pipe(
    catchError((error) => {
      if (
        isAccountRightsRequest(req.url) ||
        /\/api\/oauth\/(pending\/|callback\/redeem(?:$|\?))/.test(req.url)
      )
        return throwError(() => error);
      // Only logout on 401 (Unauthorized - token expired/invalid)
      // Do NOT logout on 403 (Forbidden - permission denied)
      if (
        error.status === 401 &&
        !req.url.includes('/authentication/session') &&
        !url.split('?')[0].endsWith('/authentication/login')
      ) {
        injector.get(AuthStateService).logout();
        router.navigate(['/login']);
      }
      return throwError(error);
    })
  );
};
