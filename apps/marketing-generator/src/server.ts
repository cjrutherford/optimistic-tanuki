import { installQueue } from './app/services/campaign-queue.server';
import { CampaignIntelligence } from './app/services/campaign-intelligence.server';
import { homedir } from 'node:os';
import {
  renderCampaignImage,
  renderers,
} from './app/services/image-renderer.server';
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
const modelUrl = process.env['OLLAMA_BASE_URL'];
const modelEnabled =
  process.env['SIGNAL_FOUNDRY_AI_ENABLED'] === 'true' &&
  !!process.env['OLLAMA_MODEL']?.trim() &&
  !!modelUrl &&
  URL.canParse(modelUrl) &&
  /^https?:$/.test(new URL(modelUrl).protocol);
const enrichmentServer = modelEnabled ? new MarketingEnrichmentServer() : null;

// A second, operator-configured model is only used on explicit selection.
const localWriter =
  modelEnabled && process.env['SIGNAL_FOUNDRY_LOCAL_WRITER'] === 'true'
    ? new MarketingEnrichmentServer({ baseUrl: 'http://127.0.0.1:11434' })
    : null;

type LlmEndpoint = 'enrich' | 'generate';

const recordUsage = (
  endpoint: LlmEndpoint,
  result: LlmConceptResult,
  studioFormat?: string
): void => {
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
      studioFormat,
      copyIssue: result.copyIssue,
      correctionAttempted: result.correctionAttempted,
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
      "img-src 'self' blob: data: https:",
      "font-src 'self' data: https:",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self'",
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
app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));
app.get('/assets/config.yaml', (_req, res) => res.sendStatus(404));
app.use('/api/marketing-generator', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
const imageConfig = {
  fooocus: process.env['SIGNAL_FOUNDRY_FOOOCUS_URL'],
  comfy: process.env['SIGNAL_FOUNDRY_COMFY_URL'],
  checkpoint: process.env['SIGNAL_FOUNDRY_COMFY_CHECKPOINT'],
};
const imageProviders = renderers(imageConfig);
const imagesEnabled = imageProviders.length > 0;
const queueEnabled =
  (imagesEnabled || modelEnabled) &&
  process.env['SIGNAL_FOUNDRY_QUEUE'] !== 'false';
const vision = process.env['SIGNAL_FOUNDRY_VISION_MODEL'] ?? 'qwen3.5:4b-q8_0';
app.get('/api/marketing-generator/capabilities', (_req, res) =>
  res.json({
    modelEnabled,
    ...(queueEnabled
      ? {
          campaignQueue: true,
          visionReview: !!(vision && modelEnabled && imagesEnabled),
        }
      : {}),
    ...(localWriter ? { localWriter: true } : {}),
    ...(imagesEnabled ? { imagesEnabled, imageProviders } : {}),
  })
);
// Check reachability on demand without sending any brief, prompt or model job.
app.get('/api/marketing-generator/availability', async (_req, res) => {
  const probe = async (url: string | undefined, path: string) => {
    if (!url) return false;
    try {
      const response = await fetch(new URL(path, url), {
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok && path === '/api/tags') {
        const { models } = await response.json();
        const name = process.env['OLLAMA_MODEL']?.trim();
        return (
          Array.isArray(models) &&
          models.some((m) => m?.name === name || m?.name === name + ':latest')
        );
      }
      await response.body?.cancel();
      return response.ok;
    } catch {
      return false;
    }
  };
  const [writer, fooocus] = await Promise.all([
    modelEnabled && probe(modelUrl, '/api/tags'),
    imageProviders.includes('Fooocus') && probe(imageConfig.fooocus, '/health'),
  ]);
  res.json({ writer, fooocus });
});
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  })
);

app.use(express.json({ limit: '1mb' }));

// The primary writer and Fooocus share GPU and host memory on Shangri-La.
const primaryLimit = new ModelLimit();
const imageLimit = new ModelLimit();
if (queueEnabled)
  installQueue(
    app,
    resolve(
      process.env['SIGNAL_FOUNDRY_JOB_DIR'] ||
        resolve(homedir(), '.signal-foundry', 'jobs')
    ),
    {
      writer: enrichmentServer ?? undefined,
      intelligence: modelEnabled
        ? new CampaignIntelligence(
            modelUrl!,
            process.env['OLLAMA_MODEL']!,
            vision
          )
        : undefined,
      visionEnabled: !!vision,
      provider: imageProviders[0],
      render: (prompt) =>
        renderCampaignImage(imageConfig, imageProviders[0], prompt),
    },
    primaryLimit
  );
app.post('/api/marketing-generator/artwork', async (req, res) => {
  if (!imagesEnabled) {
    res.sendStatus(503);
    return;
  }
  const provider = req.body?.provider ?? imageProviders[0];
  if (!imageProviders.includes(provider)) {
    res.sendStatus(400);
    return;
  }
  const description = req.body?.description;
  if (
    req.body?.consent !== true ||
    typeof description !== 'string' ||
    !description.trim() ||
    description.length > 600
  ) {
    res.sendStatus(400);
    return;
  }
  const release = (
    provider === 'Fooocus' ? primaryLimit : imageLimit
  ).acquire();
  if (!release) {
    res.set('Retry-After', '60').sendStatus(429);
    return;
  }
  try {
    res
      .type('png')
      .set('X-Image-Provider', provider)
      .send(
        await renderCampaignImage(imageConfig, provider, description.trim())
      );
  } catch {
    res.sendStatus(502);
  } finally {
    release();
  }
});
const modelLimit = new ModelLimit();
for (const endpoint of ['generate', 'enrich'] as const) {
  app.post('/api/marketing-generator/' + endpoint, async (req, res) => {
    const writer =
      req.body?.localWriter === true ? localWriter : enrichmentServer;
    if (!writer) {
      res.status(503).json({ error: 'AI is disabled. Use browser templates.' });
      return;
    }
    const request = requestSchema.safeParse(req.body?.request);
    const concepts = conceptsSchema.safeParse(req.body?.concepts);
    if (
      !request.success ||
      !request.data.includeAiPolish ||
      !concepts.success ||
      !concepts.data.length ||
      concepts.data.length > 6 ||
      new Set(concepts.data.map((c) => c.id)).size !== concepts.data.length
    ) {
      res
        .status(400)
        .json({ error: 'A valid brief, draft and AI opt-in are required.' });
      return;
    }
    const release = (
      writer === enrichmentServer ? primaryLimit : modelLimit
    ).acquire();
    if (!release) {
      res
        .set('Retry-After', '60')
        .status(429)
        .json({ error: 'Model busy. Use templates or retry in one minute.' });
      return;
    }
    try {
      const result = await writer[
        endpoint === 'generate' && req.body?.scope === 'campaign'
          ? 'writeCampaign'
          : endpoint
      ](request.data, concepts.data);
      recordUsage(endpoint, result, request.data.studioFormat);
      res.json({
        concepts: result.concepts,
        ...(result.failureReason === 'invalid' && result.copyIssue
          ? { copyIssue: result.copyIssue }
          : {}),
        [endpoint === 'generate' ? 'generationApplied' : 'enrichmentApplied']:
          result.applied,
        usage: result.usage,
      });
    } finally {
      release();
    }
  });
}

// Model details and traffic counters belong in operator logs.
app.use('/api/marketing-generator', (_req, res) => res.sendStatus(404));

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
