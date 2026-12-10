import { Route, ResolveFn } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import type { ForumPermissionResolution } from '@optimistic-tanuki/forum-ui';
import { AuthenticationGuard } from './authentication.guard';
import { ProfileGuard } from './profile.guard';
import { AlreadyAuthenticatedGuard } from './already-authenticated.guard';
import { inject } from '@angular/core';
import { UserPermissionsService } from './user-permissions.service';
import { AuthStateService } from './auth-state.service';
import {
  emailAuthRoutes,
  OAuthCallbackComponent,
} from '@optimistic-tanuki/auth-ui';
import { AccountDeletionStatusComponent } from '@optimistic-tanuki/profile-ui';

async function forumSession(authState: AuthStateService) {
  await authState.waitForInitialSessionRestore();
  if (!authState.getDecodedTokenValue()) {
    await authState.restoreSessionAfterInitialFailure();
  }
  return authState.getDecodedTokenValue();
}

const forumPermissionResolver: ResolveFn<
  string[] | ForumPermissionResolution
> = async () => {
  const authState = inject(AuthStateService);
  const permissionsService = inject(UserPermissionsService);
  if (!(await forumSession(authState))) return [];

  try {
    return await permissionsService.searchPermissions('forum.');
  } catch (error) {
    return error instanceof HttpErrorResponse && error.status === 403
      ? { permissions: [], denied: true }
      : { permissions: [], unavailable: true };
  }
};

const forumIsLoggedInResolver: ResolveFn<boolean> = async () =>
  !!(await forumSession(inject(AuthStateService)));

const forumUserIdResolver: ResolveFn<string> = async () =>
  (await forumSession(inject(AuthStateService)))?.userId || '';

export const appRoutes: Route[] = [
  ...emailAuthRoutes('fow-client-authToken', true),
  {
    path: '',
    loadComponent: () =>
      import('./pages/landing/landing.component').then(
        (m) => m.LandingComponent
      ),
    title: 'Forge of Will - Welcome',
  },
  {
    path: 'projects',
    loadComponent: () =>
      import('./pages/projects/projects.component').then(
        (m) => m.ProjectsComponent
      ),
    title: 'Projects',
    canActivate: [AuthenticationGuard, ProfileGuard],
  },
  {
    path: 'forum',
    loadChildren: () =>
      import('@optimistic-tanuki/forum-ui').then((m) =>
        m.provideForumRoutes(
          forumPermissionResolver,
          forumIsLoggedInResolver,
          forumUserIdResolver
        )
      ),
  },
  {
    path: 'profile',
    loadComponent: () =>
      import('./pages/profile/profile.component').then(
        (m) => m.ProfileComponent
      ),
    title: 'Profile',
    canActivate: [AuthenticationGuard, ProfileGuard],
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./pages/settings/settings.component').then(
        (m) => m.SettingsComponent
      ),
    title: 'Settings',
    canActivate: [AuthenticationGuard],
  },
  {
    path: 'account-deletion',
    component: AccountDeletionStatusComponent,
    data: { appId: 'forgeofwill' },
  },
  {
    path: 'invitations',
    loadComponent: () =>
      import('./pages/invitations/invitations.component').then(
        (m) => m.InvitationsComponent
      ),
    title: 'Invitations',
    canActivate: [AuthenticationGuard, ProfileGuard],
  },
  {
    // Where an emailed link lands. The token is not read here: the page asks
    // for whatever is waiting on the reader's own address, and an invitation
    // sent to somebody else is not among them however the link was come by.
    path: 'invitations/:token',
    loadComponent: () =>
      import('./pages/invitations/invitations.component').then(
        (m) => m.InvitationsComponent
      ),
    title: 'Invitations',
    canActivate: [AuthenticationGuard, ProfileGuard],
  },
  {
    path: 'messages',
    loadComponent: () =>
      import('./pages/messages/messages.component').then(
        (m) => m.MessagesComponent
      ),
    title: 'Messages',
    canActivate: [AuthenticationGuard, ProfileGuard],
  },
  {
    path: 'messages/new',
    loadComponent: () =>
      import('./pages/new-message/new-message.component').then(
        (m) => m.NewMessageComponent
      ),
    title: 'New Message',
    canActivate: [AuthenticationGuard, ProfileGuard],
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./pages/login/login.component').then((m) => m.LoginComponent),
    title: 'Login',
    canActivate: [AlreadyAuthenticatedGuard],
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./pages/register/register.component').then(
        (m) => m.RegisterComponent
      ),
    title: 'Register',
    canActivate: [AlreadyAuthenticatedGuard],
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
    path: '**',
    redirectTo: '',
  },
];
