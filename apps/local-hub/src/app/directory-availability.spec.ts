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

it('limits direct directory links to canary towns and retains receipt lookup', () => {
  const html = document.documentElement;
  html.setAttribute(
    'data-directory-canary',
    'tifton-ga=c5767a86-c836-42c0-9f52-ddb054baf63b'
  );
  try {
    const guard = (slug?: string) =>
      TestBed.runInInjectionContext(() =>
        directoryGuard(
          {
            paramMap: convertToParamMap(slug ? { slug } : {}),
          } as ActivatedRouteSnapshot,
          {} as RouterStateSnapshot
        )
      );
    expect(guard('tifton-ga')).toBe(true);
    expect(guard()).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(guard('other') as UrlTree)).toBe(
      '/city/other'
    );
  } finally {
    html.removeAttribute('data-directory-canary');
  }
});
