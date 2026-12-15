import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import { createProxyMiddleware } from 'http-proxy-middleware';
import compression from 'compression';
import express from 'express';
import { oauthCallbackReferrerPolicy } from '@optimistic-tanuki/auth-ui';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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
  appId: 'christopherrutherford-net',
  gatewayEndpoint: gatewayUrl,
  otlpEndpoint: process.env['OTEL_EXPORTER_OTLP_ENDPOINT'],
});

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

/**
 * Compress static assets and rendered pages. `/api` is left alone so proxied
 * streams (SSE, websockets) are passed through unbuffered.
 */
app.use(
  compression({
    filter: (req, res) =>
      !req.originalUrl.startsWith('/api') && compression.filter(req, res),
  })
);

/**
 * Serve static files from /browser.
 *
 * `index: false` keeps the static middleware from answering `/` with the
 * client-only shell (`index.csr.html`). The shell leaves `<app-root>` empty,
 * so crawlers and link previews see no content; falling through to the Angular
 * engine renders the page on the server instead.
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    setHeaders(response, file) {
      if (file.endsWith('christopher-rutherford-resume.pdf')) {
        response.setHeader(
          'Content-Disposition',
          'attachment; filename="christopher-rutherford-resume.pdf"'
        );
        response.setHeader(
          'Cache-Control',
          'public, max-age=0, must-revalidate'
        );
      }
    },
    redirect: false,
    index: false,
  })
);

app.use(
  '/api',
  createProxyMiddleware({
    target: `${gatewayUrl}/api`,
    ws: true,
    changeOrigin: true,
  })
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use('/**', (req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next()
    )
    .catch(next);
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
