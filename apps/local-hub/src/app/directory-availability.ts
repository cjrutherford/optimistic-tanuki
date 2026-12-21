import { directoryCanary } from '@optimistic-tanuki/social-contracts/directory';
import { DOCUMENT } from '@angular/common';
import { inject, InjectionToken } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

export const DIRECTORY_CANARY = new InjectionToken<
  ReadonlyMap<string, string> | undefined
>('Directory canary', {
  providedIn: 'root',
  factory: () =>
    directoryCanary(
      inject(DOCUMENT).documentElement.getAttribute('data-directory-canary') ??
        undefined
    ),
});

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
  const slug = route.paramMap.get('slug');
  const towns = inject(DIRECTORY_CANARY);
  if (towns ? !slug || towns.has(slug) : inject(DIRECTORY_ENABLED)) return true;
  return inject(Router).createUrlTree(slug ? ['/city', slug] : ['/']);
};
