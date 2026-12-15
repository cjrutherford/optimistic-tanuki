import express from 'express';

// Mount at the root so Express never strips /api-docs from upstream paths.
// Only the static Swagger assets and contract are served to readers.
const assets = new Map([
  ['/api-docs/swagger-ui.css', 'text/css'],
  ['/api-docs/swagger-ui-bundle.js', 'javascript'],
  ['/api-docs-json', 'application/json'],
]);

export function registerDocumentation(app: express.Express, gateway: string) {
  app.get('/api-docs', (_req, res) => {
    res.set('Cache-Control', 'no-store').type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>API reference · Optimistic Tanuki</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/api-docs/swagger-ui.css"></head>
<body><nav><a href="/">Developer guide</a> · <a href="/api-docs-json">OpenAPI JSON</a></nav>
<main id="swagger-ui"><p>If the reference does not load, check the gateway connection and reload this page.</p></main>
<script src="/api-docs/swagger-ui-bundle.js"></script><script src="/reference.js"></script></body></html>`);
  });
  app.get('/reference.js', (_req, res) => {
    res.type('application/javascript').send(`SwaggerUIBundle({
      dom_id:'#swagger-ui', url:'/api-docs-json', supportedSubmitMethods:[],
      validatorUrl:null, deepLinking:true, filter:true, docExpansion:'none',
      presets:[SwaggerUIBundle.presets.apis], layout:'BaseLayout'
    });`);
  });
  app.get([...assets.keys()], async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const mime = assets.get(req.path);
    if (!mime) {
      res.sendStatus(404);
      return;
    }
    try {
      const upstream = await fetch(new URL(req.path, gateway), {
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      if (
        !upstream.ok ||
        !upstream.headers.get('content-type')?.includes(mime)
      ) {
        await upstream.body?.cancel();
        throw new Error('Reference unavailable');
      }
      if (mime === 'application/json') {
        const spec = await upstream.json();
        if (
          typeof spec?.openapi !== 'string' ||
          !spec.paths ||
          typeof spec.paths !== 'object' ||
          Array.isArray(spec.paths) ||
          !Object.keys(spec.paths).length
        )
          throw new Error('Invalid contract');
        // Older gateway titles also determine the generated Angular client name.
        // Correct the public presentation without renaming downstream services.
        if (spec.info?.title === 'Optomisitc Tanuki API') {
          spec.info.title = 'Optimistic Tanuki API';
          spec.info.description =
            'Gateway operations and data models. Access depends on your deployment, app, workspace and permissions.';
        }
        res.json(spec);
      } else {
        res
          .type(mime === 'javascript' ? 'application/javascript' : mime)
          .send(Buffer.from(await upstream.arrayBuffer()));
      }
    } catch {
      res.status(503).json({
        message: 'Gateway reference unavailable. Check GATEWAY_URL and retry.',
      });
    }
  });
  // Preserve the shared browser performance reporter without exposing a general API proxy.
  app.post(
    '/api/performance/rum',
    express.raw({ type: 'application/json', limit: '32kb' }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body)) {
        res.sendStatus(415);
        return;
      }
      try {
        const response = await fetch(new URL('/api/performance/rum', gateway), {
          method: 'POST',
          body: req.body.toString('utf8'),
          headers: { 'content-type': 'application/json' },
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        });
        await response.body?.cancel();
        res.status(response.status).end();
      } catch {
        res.sendStatus(503);
      }
    }
  );
  app.use(['/api', '/api-docs', '/api-docs-json'], (_req, res) =>
    res.status(404).json({ message: 'This portal serves documentation only.' })
  );
}
