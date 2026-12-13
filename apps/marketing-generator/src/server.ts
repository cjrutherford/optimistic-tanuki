import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import { createProxyMiddleware } from 'http-proxy-middleware';
import express from 'express';
import { oauthCallbackReferrerPolicy } from '@optimistic-tanuki/auth-ui';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LlmConceptResult,
  MarketingEnrichmentServer,
} from './app/services/marketing-enrichment.server';
import { ModelLimit } from './app/services/model-limit';
import { requestSchema, conceptsSchema } from './app/services/project-file';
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
  appId: 'marketing-generator',
  gatewayEndpoint: gatewayUrl,
  otlpEndpoint: process.env['OTEL_EXPORTER_OTLP_ENDPOINT'],
});
const enrichmentServer = new MarketingEnrichmentServer();

type LlmEndpoint = 'enrich' | 'generate';

interface EndpointUsageCounter {
  calls: number;
  applied: number;
  failed: number;
  promptTokens: number;
  completionTokens: number;
  lastModel: string | null;
}

// Per-process observability only. These counters reset on restart and are not
// a billing source of truth; they surface token usage for operators/tests.
const usageCounters: Record<LlmEndpoint, EndpointUsageCounter> = {
  enrich: {
    calls: 0,
    applied: 0,
    failed: 0,
    promptTokens: 0,
    completionTokens: 0,
    lastModel: null,
  },
  generate: {
    calls: 0,
    applied: 0,
    failed: 0,
    promptTokens: 0,
    completionTokens: 0,
    lastModel: null,
  },
};

const recordUsage = (endpoint: LlmEndpoint, result: LlmConceptResult): void => {
  const counter = usageCounters[endpoint];
  counter.calls += 1;
  if (result.applied) {
    counter.applied += 1;
  } else {
    counter.failed += 1;
  }
  if (result.usage) {
    counter.promptTokens += result.usage.promptTokens;
    counter.completionTokens += result.usage.completionTokens;
    counter.lastModel = result.usage.model;
  }

  console.info(
    JSON.stringify({
      event: 'marketing-generator.llm-usage',
      endpoint,
      model: result.usage?.model ?? null,
      promptTokens: result.usage?.promptTokens ?? 0,
      completionTokens: result.usage?.completionTokens ?? 0,
      totalDurationMs: result.usage?.totalDurationMs ?? 0,
      applied: result.applied,
      failed: !!result.failureReason,
    })
  );
};

const applyPublicAppSecurityHeaders: express.RequestHandler = (
  req,
  res,
  next
) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), geolocation=(), microphone=(), payment=(), usb=()'
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' data: https:",
      "font-src 'self' data: https:",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self' http: https: ws: wss:",
      "object-src 'none'",
    ].join('; ')
  );

  const forwardedProto = req.get('x-forwarded-proto');
  if (req.secure || forwardedProto?.includes('https')) {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    );
  }

  next();
};

app.disable('x-powered-by');
app.use(applyPublicAppSecurityHeaders);
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  })
);

app.use(express.json({ limit: '1mb' }));

const modelLimit = new ModelLimit();
for (const endpoint of ['generate', 'enrich'] as const) {
  app.post('/api/marketing-generator/' + endpoint, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const request = requestSchema.safeParse(req.body?.request);
    const concepts = conceptsSchema.safeParse(req.body?.concepts);
    if (
      !request.success ||
      !request.data.includeAiPolish ||
      !concepts.success ||
      !concepts.data.length
    ) {
      res
        .status(400)
        .json({ error: 'A valid brief, draft and AI opt-in are required.' });
      return;
    }
    const release = modelLimit.acquire();
    if (!release) {
      res
        .set('Retry-After', '60')
        .status(429)
        .json({ error: 'Model busy. Use templates or retry in one minute.' });
      return;
    }
    try {
      const result = await enrichmentServer[endpoint](
        request.data,
        concepts.data
      );
      recordUsage(endpoint, result);
      res.json({
        concepts: result.concepts,
        [endpoint === 'generate' ? 'generationApplied' : 'enrichmentApplied']:
          result.applied,
        usage: result.usage,
      });
    } finally {
      release();
    }
  });
}

app.get('/api/marketing-generator/usage', (_req, res) => {
  res.json(usageCounters);
});

app.use(
  '/api',
  createProxyMiddleware({
    target: `${gatewayUrl}/api`,
    ws: true,
    changeOrigin: true,
  })
);

app.use('/**', (req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next()
    )
    .catch(next);
});

if (isMainModule(import.meta.url)) {
  const port = process.env['PORT'] || 4213;
  app.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
