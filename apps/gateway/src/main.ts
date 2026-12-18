import { tunerCors } from './controllers/tuner/tuner.controller';
import { ownerConsoleAudit } from './bootstrap/owner-console-audit';
import { installPayloadFreeLogging } from '@optimistic-tanuki/logger';
/**
 * This is not a production server yet!
 * This is only a minimal backend to get started.
 */

import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app/app.module';
import { applyDirectoryNoStore } from './bootstrap/directory-no-store';
import { SwaggerModule } from '@nestjs/swagger';
import { buildSwaggerDocument } from './swagger-document';
import { json, urlencoded } from 'express';
import cookieParser from 'cookie-parser';
import {
  applyGatewaySecurityHeaders,
  assertProductionOwnerConsoleOrigin,
  enforceTrustedBrowserOrigins,
  getTrustedOrigins,
  isAllowedOrigin,
  parseConfiguredOrigins,
  parseTrustProxy,
} from './bootstrap/security';
import {
  isStatocystCorsHandled,
  statocystOAuthCors,
} from './bootstrap/statocyst-oauth-cors';
import { loadConfiguredRegistry } from './controllers/registry/registry.config';
import { assertOAuthStateEnvironment } from './controllers/oauth/oauth-state.store';
import { MicroserviceExceptionFilter } from './filters/microservice-exception.filter';

async function bootstrap() {
  installPayloadFreeLogging();
  assertOAuthStateEnvironment();
  const registry = loadConfiguredRegistry(process.env.APP_REGISTRY_PATH);
  const app = await NestFactory.create(AppModule);
  const globalPrefix = 'api';
  app.setGlobalPrefix(globalPrefix);
  app.use(cookieParser());

  // Enable global validation pipe for DTO validation
  // Without this every error a microservice raised became a 500, so a refusal
  // read as a fault and the reason never reached the caller.
  app.useGlobalFilters(new MicroserviceExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Strip properties not defined in DTO
      forbidNonWhitelisted: true, // Throw error if non-whitelisted properties are present
      transform: true, // Transform payloads to DTO instances
      transformOptions: {
        enableImplicitConversion: true, // Convert primitive types automatically
      },
    })
  );

  // Swagger setup
  const document = buildSwaggerDocument(app);
  SwaggerModule.setup('api-docs', app, document);

  const port = process.env.PORT || 3000;
  const configuredOrigins = parseConfiguredOrigins();
  assertProductionOwnerConsoleOrigin({ configuredOrigins, registry });
  const trustedOrigins = getTrustedOrigins({ configuredOrigins, registry });

  app.getHttpAdapter().getInstance().disable('x-powered-by');
  const trustProxy = parseTrustProxy();
  if (trustProxy !== undefined) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustProxy);
  }
  app.use(ownerConsoleAudit);
  app.use(applyGatewaySecurityHeaders);
  app.use(applyDirectoryNoStore);
  app.use(tunerCors);
  app.use(statocystOAuthCors());
  app.use((request, response, next) =>
    response.locals.tunerCors || isStatocystCorsHandled(request)
      ? next()
      : enforceTrustedBrowserOrigins(request, response, next, trustedOrigins)
  );
  const corsOptions = {
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void
    ) => {
      if (
        process.env['NODE_ENV'] !== 'production' &&
        process.env['DEV_ALLOW_ALL_BROWSER_ORIGINS'] === 'true'
      ) {
        callback(null, true);
        return;
      }

      if (!origin) {
        callback(null, true);
        return;
      }

      if (isAllowedOrigin(origin, trustedOrigins)) {
        callback(null, true);
        return;
      }

      callback(new Error('Origin not allowed by CORS policy'));
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
    allowedHeaders:
      'Authorization,Content-Type,X-Requested-With,X-ot-appscope,X-ot-app-id,X-ot-session-mode,X-ot-deletion-receipt,X-Statocyst-Device',
    preflightContinue: false,
    optionsSuccessStatus: 204,
  };
  app.enableCors((request, callback) => {
    if (
      (request as any).res?.locals?.tunerCors ||
      isStatocystCorsHandled(request as never)
    ) {
      // statocystOAuthCors already set the headers for the public OAuth paths.
      callback(null, { origin: false });
      return;
    }
    callback(null, corsOptions);
  });

  app.use(
    json({
      limit: '50mb',
      // Preserve the raw request buffer so webhook receivers (e.g. Lemon
      // Squeezy) can verify HMAC signatures computed over the exact bytes.
      verify: (req, _res, buf) => {
        (req as unknown as { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(urlencoded({ limit: '50mb', extended: true, parameterLimit: 50000 }));
  await app.listen(port, '0.0.0.0');
  Logger.log(
    `🚀 Application is running on: http://localhost:${port}/${globalPrefix}`
  );
  Logger.log(`📚 Swagger is running on: http://localhost:${port}/api-docs`);
}

bootstrap();
