import { filter, map, take } from 'rxjs';
import { PermissionService } from './permission.service';
import { Route, ResolveFn } from '@angular/router';
import { inject } from '@angular/core';
import {
  emailAuthRoutes,
  OAuthCallbackComponent,
} from '@optimistic-tanuki/auth-ui';
import { AuthStateService } from './auth-state.service';

export const forumPermissions: ResolveFn<string[]> = () => {
  if (!inject(AuthStateService).getDecodedTokenValue()) return [];
  const roles = inject(PermissionService);
  return roles.permissionsLoaded$().pipe(
    filter(Boolean),
    take(1),
    map(() =>
      [
        'forum.topic.create',
        'forum.thread.create',
        'forum.post.create',
        'forum.moderate',
      ].filter((name) => roles.hasPermission(name))
    )
  );
};
const forumIsLoggedInResolver: ResolveFn<boolean> = () => {
  const authState = inject(AuthStateService);
  return !!authState.getDecodedTokenValue();
};

const forumUserIdResolver: ResolveFn<string> = () => {
  const authState = inject(AuthStateService);
  return authState.getDecodedTokenValue()?.profileId || '';
};

export const appRoutes: Route[] = [
  ...emailAuthRoutes('dh-client-authToken', true),
  {
    path: '',
    loadComponent: () =>
      import('./components/main-page/main-page.component').then(
        (m) => m.MainPageComponent
      ),
  },
  {
    path: 'forum',
    canMatch: [() => inject(AuthStateService).ready.then(() => true)],
    loadChildren: () =>
      import('@optimistic-tanuki/forum-ui').then((m) =>
        m
          .provideForumRoutes(
            forumPermissions,
            forumIsLoggedInResolver,
            forumUserIdResolver
          )
          .map((route) => ({
            ...route,
            data: { ...route.data, reporting: true },
          }))
      ),
    canActivate: [],
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./components/login-page/login-page.component').then(
        (m) => m.LoginPageComponent
      ),
  },
  {
    path: 'oauth/callback',
    component: OAuthCallbackComponent,
  },
  {
    path: 'oauth/callback/:provider',
    component: OAuthCallbackComponent,
  },
  {
    path: 'blog',
    loadComponent: () =>
      import('./components/blog-page/blog-page.component').then(
        (m) => m.BlogPageComponent
      ),
  },
  {
    path: 'blog/:id',
    loadComponent: () =>
      import('./components/blog-page/blog-page.component').then(
        (m) => m.BlogPageComponent
      ),
    data: { id: null },
  },
];
