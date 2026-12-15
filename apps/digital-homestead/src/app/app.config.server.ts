import {
  HTTP_INTERCEPTORS,
  HttpHandler,
  HttpRequest,
} from '@angular/common/http';
import { PUBLIC_ORIGIN } from './page-metadata';
import { mergeApplicationConfig, ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    {
      provide: PUBLIC_ORIGIN,
      useValue: process.env['DIGITAL_GRANGE_PUBLIC_URL'] ?? '',
    },
    {
      provide: HTTP_INTERCEPTORS,
      multi: true,
      useValue: {
        intercept(req: HttpRequest<unknown>, next: HttpHandler) {
          if (!req.url.startsWith('/api/')) return next.handle(req);
          const origin = new URL(
            process.env['GATEWAY_URL'] || 'http://gateway:3000'
          ).origin;
          return next.handle(
            req.clone({ url: origin + req.url, timeout: 5000 })
          );
        },
      },
    },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
