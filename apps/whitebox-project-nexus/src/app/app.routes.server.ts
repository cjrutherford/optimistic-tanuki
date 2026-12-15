import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: '',
    renderMode: RenderMode.Client,
  },
  {
    path: 'projects/:id/milestones',
    renderMode: RenderMode.Client,
  },
  {
    path: 'projects/:id/drawings',
    renderMode: RenderMode.Client,
  },
  {
    path: 'projects/:id/photos',
    renderMode: RenderMode.Client,
  },
  {
    path: 'projects/:id/change-orders',
    renderMode: RenderMode.Client,
  },
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];
