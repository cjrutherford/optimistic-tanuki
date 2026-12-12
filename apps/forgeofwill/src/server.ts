import { browserAssetCacheControl } from '@optimistic-tanuki/common-ui/ssr-config';
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import { dirname, resolve } from 'node:path';

import { createProxyMiddleware } from 'http-proxy-middleware';
import express, { NextFunction, Request, Response } from 'express';
import { oauthCallbackReferrerPolicy } from '@optimistic-tanuki/auth-ui';
import cookieParser from 'cookie-parser';
import { fileURLToPath } from 'node:url';
import {
  createApiProxyOptions,
  createSocketIoProxyOptions,
} from './server-proxy';
import { createGatewaySessionValidator } from './server-session-validation';
import { createProtectedRouteGate } from './server-route-guard';
import { startNodeRuntimeMonitoring } from '@optimistic-tanuki/common-ui/node-performance-monitor';
import { applySsrProxyTrust } from '@optimistic-tanuki/common-ui/ssr-config';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');

const app = express();
// Trust nginx `x-forwarded-*` headers so SSR sees the public scheme/host.
const ssrOptions = applySsrProxyTrust(app);
app.use(oauthCallbackReferrerPolicy);
const angularApp = new AngularNodeAppEngine(ssrOptions as never);

const gatewayUrl = process.env['GATEWAY_URL'] || 'http://gateway:3000';
startNodeRuntimeMonitoring({
  appId: 'forgeofwill',
  gatewayEndpoint: gatewayUrl,
  otlpEndpoint: process.env['OTEL_EXPORTER_OTLP_ENDPOINT'],
});
const gatewayWsUrl = process.env['GATEWAY_WS_URL'] || 'http://gateway:3300';
const validateGatewaySession = createGatewaySessionValidator({ gatewayUrl });
const runtimeSocketEnvironment = JSON.stringify({
  SOCKET_URL: process.env['SOCKET_URL'] || '',
  SOCKET_PATH: process.env['SOCKET_PATH'] || '/socket.io',
}).replace(/</g, '\\u003c');

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/**', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

app.use(cookieParser());

// Keep the engine path intact for both HTTP polling and WebSocket upgrades.
// Mounting at /socket.io strips it only from HTTP requests, while upgrades
// retain it, producing different upstream paths.
app.use(createProxyMiddleware(createSocketIoProxyOptions(gatewayWsUrl)));

app.use('/api', createProxyMiddleware(createApiProxyOptions(gatewayUrl)));

// API traffic must remain proxied, while every protected document request is
// validated before either static or Angular rendering can produce a response.
// Dynamic documents and session redirects must not be retained by caches.
app.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use(createProtectedRouteGate({ validateSession: validateGatewaySession }));

app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    setHeaders: (res, assetPath) => {
      res.setHeader('Cache-Control', browserAssetCacheControl(assetPath));
    },
    index: false,
    redirect: false,
  })
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use('/**', (req, res, next) => {
  angularApp
    .handle(req, {
      document: (html: string) => {
        const envScript = `<script>window['env'] = ${runtimeSocketEnvironment};</script>`;
        const finalDoc = html.replace('</body>', `${envScript}</body>`);
        return finalDoc;
      },
    })
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next()
    )
    .catch(next);
});

/**
 * Keep track of errors for debugging purposes.
 */

app.use((err: unknown, req: Request, _res: Response, next: NextFunction) => {
  console.error('Unhandled exception in Express server', {
    url: req.url,
    ip: req.ip,
    err,
  });
  next(err);
});

/**
 * Start the server if this module is the main entry point.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url)) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
