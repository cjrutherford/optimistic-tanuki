import { isPackagedAndroid } from '@optimistic-tanuki/auth-ui';
import { provideScenePersonality } from '@optimistic-tanuki/motion-ui';
import {
  ApplicationConfig,
  importProvidersFrom,
  provideZoneChangeDetection,
  ErrorHandler,
  inject,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { appRoutes } from './app.routes';
import { provideClientHydration } from '@angular/platform-browser';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import {
  provideHttpClient,
  withInterceptors,
  HttpHandlerFn,
  HttpRequest,
  withFetch,
} from '@angular/common/http';
import { AuthStateService } from './state/auth-state.service';
import { AuthenticationService } from './authentication.service';
import { AuthInterceptor } from './http.interceptor';
import { errorInterceptor } from './http.error-interceptor';
import { bugReportTraceInterceptor } from '@optimistic-tanuki/bug-report-ui';
import { GlobalErrorHandler } from './global-error-handler';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import {
  SOCKET_HOST,
  SOCKET_IO_INSTANCE,
  SOCKET_NAMESPACE,
  SOCKET_PATH,
  SOCKET_AUTH_ERROR_HANDLER,
} from '@optimistic-tanuki/chat-ui';
import { io } from 'socket.io-client';
import { Router } from '@angular/router';
import {
  provideProductTheme,
  ThemeService,
} from '@optimistic-tanuki/theme-lib';

export const appConfig: ApplicationConfig = {
  providers: [
    provideScenePersonality(() => inject(ThemeService).personality$),
    provideProductTheme('client-interface'),
    ...(isPackagedAndroid() ? [] : [provideClientHydration()]),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(appRoutes),
    provideAnimationsAsync(),
    provideHttpClient(
      withInterceptors([
        AuthInterceptor,
        errorInterceptor,
        bugReportTraceInterceptor,
      ]),
      withFetch()
    ),
    {
      provide: API_BASE_URL,
      useValue: '/api',
    },
    {
      provide: SOCKET_HOST,
      useFactory: () => {
        if (typeof window === 'undefined') {
          return '';
        }

        const socketUrl = (window as any)['env']?.SOCKET_URL || '';
        // SocketChatService appends the Socket.IO namespace to this value.
        // A path-only setting (for example `/ws`) would become `/ws/chat`,
        // which is an invalid Gateway namespace. Use the same-origin proxy
        // instead; a transport prefix belongs in SOCKET_PATH.
        return socketUrl.startsWith('/') || !socketUrl
          ? window.location.origin
          : socketUrl;
      },
    },
    {
      provide: SOCKET_PATH,
      useFactory: () => {
        return typeof window === 'undefined'
          ? '/socket.io'
          : (window as any)['env']?.SOCKET_PATH || '/socket.io';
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
    {
      provide: ErrorHandler,
      useClass: GlobalErrorHandler,
    },
    AuthStateService,
    AuthenticationService,
  ],
};
