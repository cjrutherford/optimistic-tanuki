import { DOCUMENT } from '@angular/common';
import { inject, InjectionToken } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

// Presentation only. The gateway independently enforces access to directory data.
export const DIRECTORY_ENABLED = new InjectionToken<boolean>(
  'Directory enabled',
  {
    providedIn: 'root',
    factory: () =>
      inject(DOCUMENT).documentElement.hasAttribute('data-local-directory'),
  }
);

export const directoryGuard: CanActivateFn = (route) => {
  if (inject(DIRECTORY_ENABLED)) return true;
  const slug = route.paramMap.get('slug');
  return inject(Router).createUrlTree(slug ? ['/city', slug] : ['/']);
};
