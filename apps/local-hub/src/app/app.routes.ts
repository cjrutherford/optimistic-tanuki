import {
  AccountDeletionStatusComponent,
  ReleaseInformationComponent,
} from '@optimistic-tanuki/profile-ui';
import { directoryGuard } from './directory-availability';
import { Route } from '@angular/router';
import {
  emailAuthRoutes,
  guardianConsentRoutes,
  OAuthCallbackComponent,
} from '@optimistic-tanuki/auth-ui';
import { AuthGuard } from './guards/auth.guard';
import { MemberGuard } from './guards/member.guard';
import { mergedLocalityRedirectGuard } from './guards/merged-locality.guard';
import { PublicContactPageComponent } from '@optimistic-tanuki/common-ui';

export const appRoutes: Route[] = [
  {
    path: 'help',
    component: ReleaseInformationComponent,
    data: { appId: 'local-hub', view: 'guide' },
  },
  {
    path: 'privacy',
    component: ReleaseInformationComponent,
    data: { appId: 'local-hub', view: 'policy' },
  },
  {
    path: 'account-deletion',
    component: AccountDeletionStatusComponent,
    data: { appId: 'local-hub' },
  },
  ...emailAuthRoutes('ot-local-hub-authToken', true),
  ...guardianConsentRoutes(),
  {
    path: 'contact',
    component: PublicContactPageComponent,
  },
  {
    path: '',
    loadComponent: () =>
      import('./pages/landing/landing.component').then(
        (m) => m.LandingComponent
      ),
  },
  {
    path: 'cities',
    loadComponent: () =>
      import('./pages/cities/cities.component').then((m) => m.CitiesComponent),
  },
  {
    path: 'city/:slug/businesses',
    canActivate: [directoryGuard, mergedLocalityRedirectGuard],
    loadComponent: () =>
      import('./pages/business-directory/business-directory.component').then(
        (m) => m.BusinessDirectoryComponent
      ),
  },
  {
    path: 'city/:slug/businesses/:reference',
    canActivate: [directoryGuard, mergedLocalityRedirectGuard],
    loadComponent: () =>
      import('./pages/business-detail/business-detail.component').then(
        (m) => m.BusinessDetailComponent
      ),
  },
  {
    path: 'city/:slug/businesses/:reference/report',
    canActivate: [directoryGuard, mergedLocalityRedirectGuard],
    loadComponent: () =>
      import('./pages/business-report/business-report.component').then(
        (m) => m.BusinessReportComponent
      ),
  },
  {
    path: 'directory/reports/status',
    canActivate: [directoryGuard],
    loadComponent: () =>
      import('./pages/reports-status/report-status.component').then(
        (m) => m.ReportStatusComponent
      ),
  },
  {
    path: 'city/:slug',
    canActivate: [mergedLocalityRedirectGuard],
    loadComponent: () =>
      import('./pages/city/city.component').then((m) => m.CityComponent),
  },
  {
    path: 'city/:slug/briefing',
    canActivate: [mergedLocalityRedirectGuard],
    loadComponent: () =>
      import('./pages/city-briefing/city-briefing-page.component').then(
        (m) => m.CityBriefingPageComponent
      ),
  },
  {
    path: 'city/:slug/briefing/:date',
    canActivate: [mergedLocalityRedirectGuard],
    loadComponent: () =>
      import('./pages/city-briefing/city-briefing-page.component').then(
        (m) => m.CityBriefingPageComponent
      ),
  },
  {
    path: 'city/:slug/report',
    loadComponent: () =>
      import('./pages/daylight/report/daylight-report.page').then(
        (m) => m.DaylightReportPage
      ),
    canActivate: [mergedLocalityRedirectGuard, AuthGuard],
  },
  {
    path: 'city/:slug/watch',
    canActivate: [mergedLocalityRedirectGuard],
    loadComponent: () =>
      import('./pages/daylight/watch/daylight-watch.page').then(
        (m) => m.DaylightWatchPage
      ),
  },
  {
    path: 'contributors/:id',
    loadComponent: () =>
      import('./pages/daylight/contributor/daylight-contributor.page').then(
        (m) => m.DaylightContributorPage
      ),
  },
  {
    path: 'operations',
    loadComponent: () =>
      import('./pages/daylight/operations/daylight-operations.page').then(
        (m) => m.DaylightOperationsPage
      ),
    canActivate: [AuthGuard],
  },
  {
    path: 'contribute',
    loadComponent: () =>
      import('./pages/daylight/contribute/daylight-contribute.page').then(
        (m) => m.DaylightContributePage
      ),
    canActivate: [AuthGuard],
  },
  {
    path: 'copyright',
    loadComponent: () =>
      import('./pages/daylight/copyright/daylight-copyright.page').then(
        (m) => m.DaylightCopyrightPage
      ),
  },
  {
    path: 'city/:slug/classifieds',
    canActivate: [mergedLocalityRedirectGuard],
    loadComponent: () =>
      import('./pages/classifieds/classifieds.component').then(
        (m) => m.ClassifiedsComponent
      ),
  },
  {
    path: 'city/:slug/classifieds/new',
    loadComponent: () =>
      import('./pages/classifieds/classifieds.component').then(
        (m) => m.ClassifiedsComponent
      ),
    canActivate: [mergedLocalityRedirectGuard, MemberGuard],
    data: { openForm: true },
  },
  {
    path: 'city/:slug/classifieds/:id',
    canActivate: [mergedLocalityRedirectGuard],
    loadComponent: () =>
      import('./pages/classified-detail/classified-detail.component').then(
        (m) => m.ClassifiedDetailComponent
      ),
  },
  {
    path: 'communities',
    loadComponent: () =>
      import('./pages/communities/communities.component').then(
        (m) => m.CommunitiesComponent
      ),
  },
  {
    path: 'c/:communitySlug',
    loadComponent: () =>
      import('./pages/community/community.component').then(
        (m) => m.CommunityComponent
      ),
  },
  {
    path: 'c/:communitySlug/classifieds',
    loadComponent: () =>
      import('./pages/classifieds/classifieds.component').then(
        (m) => m.ClassifiedsComponent
      ),
  },
  {
    path: 'c/:communitySlug/classifieds/new',
    loadComponent: () =>
      import('./pages/classifieds/classifieds.component').then(
        (m) => m.ClassifiedsComponent
      ),
    canActivate: [MemberGuard],
    data: { openForm: true },
  },
  {
    path: 'c/:communitySlug/classifieds/:id',
    loadComponent: () =>
      import('./pages/classified-detail/classified-detail.component').then(
        (m) => m.ClassifiedDetailComponent
      ),
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./pages/register/register.component').then(
        (m) => m.RegisterComponent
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
    path: 'account',
    loadComponent: () =>
      import('./pages/account/account.component').then(
        (m) => m.AccountComponent
      ),
    canActivate: [AuthGuard],
  },
  {
    path: 'guardian',
    loadComponent: () =>
      import('@optimistic-tanuki/guardian-ui').then(
        (m) => m.GuardianConsoleComponent
      ),
    canActivate: [AuthGuard],
  },
  {
    path: 'profile',
    loadComponent: () =>
      import('./pages/profile/profile.component').then(
        (m) => m.ProfileComponent
      ),
    canActivate: [AuthGuard],
  },
  {
    path: 'profile/:id',
    loadComponent: () =>
      import('./pages/profile/profile.component').then(
        (m) => m.ProfileComponent
      ),
  },
  {
    path: 'seller-dashboard',
    loadComponent: () =>
      import('./pages/seller-dashboard/seller-dashboard.component').then(
        (m) => m.SellerDashboardComponent
      ),
    canActivate: [AuthGuard],
  },
  {
    path: 'messages',
    loadComponent: () =>
      import('./pages/messages/messages.component').then(
        (m) => m.MessagesComponent
      ),
    canActivate: [AuthGuard],
  },
  {
    path: 'messages/new',
    loadComponent: () =>
      import('./pages/new-message/new-message.component').then(
        (m) => m.NewMessageComponent
      ),
    canActivate: [AuthGuard],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
