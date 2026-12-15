import { createServer } from 'node:http';
import { DiscoveryService } from './app/discovery.service';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module';
import loadConfig from './config';

async function bootstrap() {
  const config = loadConfig();

  const app = await NestFactory.createMicroservice<MicroserviceOptions>(
    AppModule,
    {
      transport: Transport.TCP,
      options: {
        host: '0.0.0.0',
        port: Number(config.listenPort) || 3020,
      },
    }
  );

  if (process.env.OC_HEALTH_PORT) {
    const discovery = app.get(DiscoveryService);
    createServer(async (req, res) => {
      if (req.method !== 'GET' || req.url !== '/health') {
        res.writeHead(404).end();
        return;
      }
      try {
        const snapshot = await discovery.health();
        res
          .writeHead(200, {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
          })
          .end(JSON.stringify(snapshot));
      } catch {
        res.writeHead(503).end();
      }
    }).listen(Number(process.env.OC_HEALTH_PORT), '0.0.0.0');
  }
  await app.listen().then(() => {
    Logger.log(
      'Lead Tracker microservice listening on port: ' +
        (config.listenPort || 3020)
    );
  });
}

bootstrap();
