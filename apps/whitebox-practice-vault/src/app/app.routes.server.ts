import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: 'drop',
    renderMode: RenderMode.Client,
  },
  {
    path: 'drop/:token',
    renderMode: RenderMode.Client,
  },
  {
    path: 'escrow-verify',
    renderMode: RenderMode.Client,
  },
  {
    path: 'escrow-verify/:token',
    renderMode: RenderMode.Client,
  },
  {
    path: 'admin/compliance',
    renderMode: RenderMode.Client,
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
