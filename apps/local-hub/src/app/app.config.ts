import { isPackagedAndroid } from '@optimistic-tanuki/auth-ui';
import { provideScenePersonality } from '@optimistic-tanuki/motion-ui';
import {
  ApplicationConfig,
  provideZoneChangeDetection,
  ErrorHandler,
  inject,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { appRoutes } from './app.routes';
import { provideClientHydration } from '@angular/platform-browser';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import { authInterceptor } from './services/auth.interceptor';
import { serverApiInterceptor } from './services/server-api.interceptor';
import { bugReportTraceInterceptor } from '@optimistic-tanuki/bug-report-ui';
import { io } from 'socket.io-client';
import { Router } from '@angular/router';
import {
  SOCKET_HOST,
  SOCKET_IO_INSTANCE,
  SOCKET_NAMESPACE,
  SOCKET_AUTH_TOKEN_PROVIDER,
  SOCKET_AUTH_ERROR_HANDLER,
} from '@optimistic-tanuki/chat-ui';
import { AuthStateService } from './services/auth-state.service';
import { AuthenticationService } from './services/authentication.service';
import {
  provideProductTheme,
  ThemeService,
} from '@optimistic-tanuki/theme-lib';

export function resolveLocalHubSocketHost(
  socketUrl: string | undefined,
  origin: string | undefined
): string {
  if (socketUrl && /^(https?|wss?):\/\//i.test(socketUrl)) return socketUrl;
  return origin || '';
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideScenePersonality(() => inject(ThemeService).personality$),
    provideProductTheme('local-hub'),
    ...(isPackagedAndroid() ? [] : [provideClientHydration()]),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(appRoutes),
    provideAnimationsAsync(),
    provideHttpClient(
      withInterceptors([
        serverApiInterceptor,
        authInterceptor,
        bugReportTraceInterceptor,
      ])
    ),
    {
      provide: API_BASE_URL,
      useValue: '/api',
    },
    {
      provide: SOCKET_HOST,
      useFactory: () => {
        if (typeof window === 'undefined') return '';
        const socketUrl = (window as any)['env']?.SOCKET_URL;
        return resolveLocalHubSocketHost(socketUrl, window.location.origin);
      },
    },
    {
      provide: SOCKET_NAMESPACE,
      useValue: 'chat',
    },
    {
      provide: SOCKET_IO_INSTANCE,
      useValue: io,
    },
    {
      provide: SOCKET_AUTH_TOKEN_PROVIDER,
      useFactory: (authStateService: AuthStateService) => {
        return () => authStateService.getToken();
      },
      deps: [AuthStateService],
    },
    {
      provide: SOCKET_AUTH_ERROR_HANDLER,
      useFactory: (router: Router, authStateService: AuthStateService) => {
        return () => {
          console.warn(
            'WebSocket authentication failed - logging out and redirecting to login'
          );
          authStateService.logout();
          router.navigate(['/login']);
        };
      },
      deps: [Router, AuthStateService],
    },
    AuthStateService,
    AuthenticationService,
  ],
};
