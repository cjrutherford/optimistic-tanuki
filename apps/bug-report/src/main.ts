import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json } from 'express';
import { AppModule } from './app/app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Only enable this on the private service behind the gateway, which replaces X-Forwarded-For.
  if (process.env['BUG_REPORT_BEHIND_GATEWAY'] === 'true') {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  }
  // 3MB JSON limit: screenshot inline base64 (~2MB max) + logs.
  app.use(json({ limit: '3mb' }));

  const allowed = (process.env['BUG_REPORT_ALLOWED_ORIGINS'] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.enableCors({
    origin: allowed.length > 0 ? allowed : true,
    methods: ['GET', 'POST'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  );

  // Controller paths already include `api/bug-reports`; no global prefix.
  // Default 3027: 3025 is taken by compliance-audit, 3026 by civic/learning-service.
  const port = Number(process.env['BUG_REPORT_PORT'] || 3027);
  await app.listen(port, '0.0.0.0');
  Logger.log(`Bug-report service listening on port ${port}`);
}

bootstrap();
