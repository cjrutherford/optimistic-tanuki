import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Resolve the browser's cookie session before routing protected deep links.
  // Server rendering has no operator session and redirects reloads to login.
  { path: 'dashboard/**', renderMode: RenderMode.Client },
  { path: 'no-access', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Server },
];
