import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  convertToParamMap,
} from '@angular/router';
import { directoryGuard } from './directory-availability';

describe('directory bookmarks', () => {
  afterEach(() =>
    document.documentElement.removeAttribute('data-local-directory')
  );

  function check(slug?: string) {
    return TestBed.runInInjectionContext(() =>
      directoryGuard(
        {
          paramMap: convertToParamMap(slug ? { slug } : {}),
        } as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot
      )
    );
  }

  it('returns visitors to the town or home when disabled', () => {
    const router = TestBed.inject(Router);
    expect(router.serializeUrl(check('tifton-ga') as UrlTree)).toBe(
      '/city/tifton-ga'
    );
    expect(router.serializeUrl(check() as UrlTree)).toBe('/');
  });

  it('preserves local evaluation routes when explicitly enabled', () => {
    document.documentElement.setAttribute('data-local-directory', '');
    expect(check('tifton-ga')).toBe(true);
  });
});
