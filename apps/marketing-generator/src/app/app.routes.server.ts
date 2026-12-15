import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Project content and the rich text editor are available only in the browser.
  { path: 'offers/new', renderMode: RenderMode.Server },
  { path: 'offers/:offerId', renderMode: RenderMode.Client },
  {
    path: '**',
    renderMode: RenderMode.Server,
  },
];
