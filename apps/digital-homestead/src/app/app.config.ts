import { provideScenePersonality } from '@optimistic-tanuki/motion-ui';
import {
  ApplicationConfig,
  inject,
  Injector,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { appRoutes } from './app.routes';
import {
  provideHttpClient,
  withInterceptorsFromDi,
  HTTP_INTERCEPTORS,
  HttpRequest,
  HttpHandler,
  HttpInterceptor,
} from '@angular/common/http';
import {
  provideClientHydration,
  withEventReplay,
} from '@angular/platform-browser';
import { Injectable } from '@angular/core';
import { AuthStateService } from './auth-state.service';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import {
  ThemeService,
  FontLoadingService,
  provideProductTheme,
} from '@optimistic-tanuki/theme-lib';

@Injectable()
class AppScopeInterceptor implements HttpInterceptor {
  intercept(req: HttpRequest<unknown>, next: HttpHandler) {
    // Posts and forum share the site identity. Authoring additionally
    // resolves the publication's own permission scope at the gateway.
    let appScope = 'digital-homestead';
    const url = req.url || '';

    if (url.includes('/api/social')) {
      appScope = 'social';
    } else if (url.includes('/api/project')) {
      appScope = 'project-planning';
    }

    const cloned = req.clone({
      ...(url.startsWith('/api/blog-posts')
        ? { setParams: { workspaceSlug: 'digital-grange' } }
        : {}),
      setHeaders: { 'X-ot-appscope': appScope, 'X-ot-session-mode': 'cookie' },
      withCredentials: true,
    });
    return next.handle(cloned);
  }
}

@Injectable()
class HttpBearerAuthInterceptor implements HttpInterceptor {
  // AuthStateService injects HttpClient, and HttpClient builds its chain from
  // HTTP_INTERCEPTORS, so injecting it eagerly here is a cycle (NG0200).
  // Resolve it on first request instead, once the chain exists.
  private readonly injector = inject(Injector);
  intercept(req: HttpRequest<unknown>, next: HttpHandler) {
    if (req.url === '/api/authentication/session') return next.handle(req);
    const token = this.injector.get(AuthStateService).getToken();
    if (token) {
      const cloned = req.clone({
        setHeaders: { Authorization: `Bearer ${token}` },
        withCredentials: true,
      });
      return next.handle(cloned);
    }
    return next.handle(req.clone({ withCredentials: true }));
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideScenePersonality(() => inject(ThemeService).personality$),
    provideProductTheme('digital-homestead'),
    provideClientHydration(withEventReplay()),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(appRoutes),
    provideHttpClient(withInterceptorsFromDi()),
    {
      provide: HTTP_INTERCEPTORS,
      useClass: AppScopeInterceptor,
      multi: true,
    },
    {
      provide: HTTP_INTERCEPTORS,
      useClass: HttpBearerAuthInterceptor,
      multi: true,
    },
    {
      provide: API_BASE_URL,
      useValue: '/api',
    },
    ThemeService,
    FontLoadingService,
  ],
};
