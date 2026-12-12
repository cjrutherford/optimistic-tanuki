import { inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';

/**
 * Reactive `siteSlug` route param. Angular's default RouteReuseStrategy
 * reuses a component instance across navigations that hit the same route
 * config, even when params differ (e.g. `/sites/site-a` -> `/sites/site-b`).
 * Reading `route.snapshot.paramMap.get('siteSlug')` once in a field
 * initializer captures the slug at construction time and goes stale on
 * that kind of navigation. This tracks `paramMap` so it stays current.
 */
export function injectSiteSlugSignal() {
  const route = inject(ActivatedRoute, { optional: true });
  // Portal pages are children of the route declaring :siteSlug.
  const source =
    [...(route?.pathFromRoot ?? [])]
      .reverse()
      .find(
        (ancestor) => ancestor.snapshot.paramMap.get('siteSlug') !== null
      ) ?? route;
  if (!source) return () => null;

  return toSignal(
    source.paramMap.pipe(map((params) => params.get('siteSlug'))),
    { initialValue: source.snapshot.paramMap.get('siteSlug') }
  );
}
