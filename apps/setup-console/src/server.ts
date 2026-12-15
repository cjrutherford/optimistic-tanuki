import {
  AngularNodeAppEngine,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { oauthCallbackReferrerPolicy } from '@optimistic-tanuki/auth-ui';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SetupService } from './server/setup.service';
import { createSetupAccess } from './server/setup-access';
import { startNodeRuntimeMonitoring } from '@optimistic-tanuki/common-ui/node-performance-monitor';
import { applySsrProxyTrust } from '@optimistic-tanuki/common-ui/ssr-config';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');

const app = express();
// Protect HTML, static assets and every API before any setup handler runs.
app.use(createSetupAccess(process.env));
// Trust nginx `x-forwarded-*` headers so SSR sees the public scheme/host.
const ssrOptions = applySsrProxyTrust(app);
app.use(oauthCallbackReferrerPolicy);
const angularApp = new AngularNodeAppEngine(ssrOptions as never);
startNodeRuntimeMonitoring({
  appId: 'setup-console',
  gatewayEndpoint: process.env['GATEWAY_URL'],
  otlpEndpoint: process.env['OTEL_EXPORTER_OTLP_ENDPOINT'],
});
const setup = new SetupService();

app.use(express.json());

// --- Setup API ---

app.get('/api/setup/status', async (_req, res) => {
  res.json(await setup.getStatus());
});

app.get('/api/setup/state', async (_req, res) => {
  try {
    const environment =
      typeof _req.query['env'] === 'string' ? _req.query['env'] : undefined;
    const data = await setup.loadConfig(environment);
    res.json({ success: true, data });
  } catch (e) {
    res.json({ success: false, data: null });
  }
});

app.put('/api/setup/state', async (req, res) => {
  try {
    const environment =
      typeof req.query['env'] === 'string' ? req.query['env'] : undefined;
    await setup.saveConfig(req.body, environment);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({
      success: false,
      message: e instanceof Error ? e.message : 'Save failed',
    });
  }
});

app.get('/api/setup/settings/catalog', async (_req, res) => {
  try {
    const environment =
      typeof _req.query['env'] === 'string' ? _req.query['env'] : undefined;
    res.json(await setup.getSettingsCatalog(environment));
  } catch (e) {
    res.status(500).json({ groups: [], targets: [] });
  }
});

app.get('/api/setup/host-paths', async (req, res) => {
  try {
    const requestedPath =
      typeof req.query['path'] === 'string' ? req.query['path'] : undefined;
    res.json(await setup.browseHostPath(requestedPath));
  } catch (e) {
    res.status(500).json({
      currentPath: '',
      parentPath: undefined,
      entries: [],
      message: e instanceof Error ? e.message : 'Browse failed',
    });
  }
});

app.post('/api/setup/managed-files', async (req, res) => {
  try {
    const result = await setup.storeManagedFile({
      environmentName:
        typeof req.body.environment === 'string'
          ? req.body.environment
          : undefined,
      filename: req.body.filename,
      contentBase64: req.body.contentBase64,
    });
    res.json({ success: true, ...result });
  } catch (e) {
    res.status(500).json({
      success: false,
      message: e instanceof Error ? e.message : 'Upload failed',
    });
  }
});

app.get('/api/setup/environments', async (_req, res) => {
  try {
    res.json(await setup.listEnvironments());
  } catch (e) {
    res.status(500).json({ activeEnvironment: 'production', environments: [] });
  }
});

app.post('/api/setup/environments', async (req, res) => {
  try {
    const data = await setup.createEnvironment(req.body.name);
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({
      success: false,
      message: e instanceof Error ? e.message : 'Create failed',
    });
  }
});

app.post('/api/setup/takeover', async (req, res) => {
  try {
    const result = await setup.takeOverDeployment({
      deploymentPath: req.body.deploymentPath,
      secretsPath: req.body.secretsPath,
      environmentName: req.body.environmentName,
    });
    res.json({ success: true, ...result });
  } catch (e) {
    res.status(500).json({
      success: false,
      message: e instanceof Error ? e.message : 'Takeover failed',
    });
  }
});

app.get('/api/setup/secrets', async (_req, res) => {
  try {
    const environment =
      typeof _req.query['env'] === 'string' ? _req.query['env'] : undefined;
    const secrets = await setup.loadSecrets(environment);
    res.json({ success: true, data: secrets });
  } catch (e) {
    res.json({ success: true, data: {} });
  }
});

app.put('/api/setup/secrets', async (req, res) => {
  try {
    const environment =
      typeof req.query['env'] === 'string' ? req.query['env'] : undefined;
    await setup.saveSecrets(req.body, environment);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({
      success: false,
      message: e instanceof Error ? e.message : 'Save failed',
    });
  }
});

app.get('/api/setup/email/status', async (req, res) => {
  try {
    const environment =
      typeof req.query['env'] === 'string' ? req.query['env'] : undefined;
    res.json(await setup.getEmailStatus(environment));
  } catch (e) {
    res.status(500).json({
      message: e instanceof Error ? e.message : 'Email status failed',
    });
  }
});

app.put('/api/setup/email/configure', async (req, res) => {
  try {
    const environment =
      typeof req.query['env'] === 'string' ? req.query['env'] : undefined;
    await setup.configureEmail(req.body, environment);
    res.json({ success: true });
  } catch (e) {
    res.status(400).json({
      success: false,
      message: e instanceof Error ? e.message : 'Email config failed',
    });
  }
});

app.post('/api/setup/email/test', async (req, res) => {
  try {
    const environment =
      typeof req.query['env'] === 'string' ? req.query['env'] : undefined;
    res.json(
      await setup.testEmail(req.body.recipient, req.body.from, environment)
    );
  } catch (e) {
    res.status(502).json({
      success: false,
      message: e instanceof Error ? e.message : 'Email test failed',
    });
  }
});

app.post('/api/setup/validate', async (_req, res) => {
  res.json(await setup.validate());
});

// Never fall through to Compose for an imported Kubernetes or mixed target.
app.post(
  [
    '/api/setup/build',
    '/api/setup/infra',
    '/api/setup/db',
    '/api/setup/deploy',
    '/api/setup/deploy-all',
    '/api/setup/activate',
  ],
  async (_req, res, next) => {
    try {
      const { environment } = await setup.loadConfig();
      if (
        environment.targets.length !== 1 ||
        environment.targets[0] !== 'compose'
      ) {
        res.status(409).json({
          success: false,
          message: 'Setup Console launches Docker Compose only.',
        });
        return;
      }
    } catch {
      res.status(409).json({
        success: false,
        message: 'Save a valid deployment configuration before launching.',
      });
      return;
    }
    next();
  }
);

app.post('/api/setup/build', async (_req, res) => {
  res.json(await setup.buildImages());
});

app.post('/api/setup/infra', async (_req, res) => {
  res.json(await setup.provisionInfra());
});

app.post('/api/setup/db', async (_req, res) => {
  res.json(await setup.initDatabases());
});

app.post('/api/setup/deploy', async (_req, res) => {
  res.json(await setup.deployServices());
});

app.post('/api/setup/deploy-all', async (_req, res) => {
  res.json(await setup.deployAll());
});

app.get('/api/setup/deploy-progress', async (_req, res) => {
  res.json(setup.getDeployProgress());
});

app.post('/api/setup/owner', async (req, res) => {
  try {
    const result = await setup.createOwner(
      req.body.name,
      req.body.email,
      req.body.password
    );
    res.json(result);
  } catch (e) {
    res.status(500).json({
      error: e instanceof Error ? e.message : 'Owner creation failed',
    });
  }
});

app.post('/api/setup/save-operator', async (req, res) => {
  try {
    await setup.saveOperator(req.body.name, req.body.email, req.body.password);
    res.json({ saved: true });
  } catch (e) {
    res.status(500).json({
      saved: false,
      error: e instanceof Error ? e.message : 'Save failed',
    });
  }
});

app.get('/api/setup/operator', async (_req, res) => {
  try {
    const operator = await setup.getSavedOperatorSummary();
    res.json({ saved: !!operator, operator });
  } catch (e) {
    res.status(500).json({ saved: false, operator: null });
  }
});

app.post('/api/setup/activate', async (_req, res) => {
  try {
    await setup.completeSetup();
    res.json({ activated: true });
  } catch (e) {
    res.status(500).json({
      activated: false,
      error: e instanceof Error ? e.message : 'Activation failed',
    });
  }
});

app.put('/api/setup/oauth/configure', async (req, res) => {
  try {
    const environment =
      typeof req.query['env'] === 'string' ? req.query['env'] : undefined;
    await setup.configureOAuthProvider(
      req.body.provider,
      {
        enabled: req.body.enabled,
        clientId: req.body.clientId,
        clientSecret: req.body.clientSecret,
        redirectUri: req.body.redirectUri,
      },
      environment
    );
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({
      success: false,
      message: e instanceof Error ? e.message : 'OAuth config failed',
    });
  }
});

app.get('/api/setup/oauth/providers', async (_req, res) => {
  try {
    const environment =
      typeof _req.query['env'] === 'string' ? _req.query['env'] : undefined;
    res.json(await setup.getOAuthProviders(environment));
  } catch (e) {
    res.status(500).json({
      enabled: false,
      bridgeAppId: 'client-interface',
      bridgeAppDomain: '',
      bridgeAppBaseUrl: '',
      providers: [],
    });
  }
});

app.get('/api/setup/oauth/apps', async (_req, res) => {
  try {
    const environment =
      typeof _req.query['env'] === 'string' ? _req.query['env'] : undefined;
    res.json(await setup.getOAuthApps(environment));
  } catch (e) {
    res.status(500).json({
      bridgeAppId: 'client-interface',
      bridgeAppDomain: '',
      bridgeAppBaseUrl: '',
      apps: [],
    });
  }
});

app.post('/api/setup/oauth/test', async (req, res) => {
  try {
    const environment =
      typeof req.query['env'] === 'string' ? req.query['env'] : undefined;
    res.json(await setup.testOAuthProvider(req.body.provider, environment));
  } catch (e) {
    res.status(500).json({
      provider: String(req.body.provider || ''),
      reachable: false,
      credentialValid: false,
      authorizationEndpointOk: false,
      tokenEndpointOk: false,
      userInfoEndpointOk: false,
      responseTimeMs: 0,
      testedAt: new Date().toISOString(),
      errors: [e instanceof Error ? e.message : 'OAuth test failed'],
    });
  }
});

// Unknown API requests (including optional browser telemetry) must not enter SSR
// after the JSON body parser has consumed their request stream.
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Setup API route not found' });
});

// --- Static files ---
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  })
);

// --- Angular SSR ---
app.use('/**', (req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next()
    )
    .catch(next);
});

// --- Start ---
if (isMainModule(import.meta.url)) {
  const port = Number(process.env['PORT'] || 8099);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  app.listen(port, '127.0.0.1', () => {
    console.log(`[setup-console] Server running on http://localhost:${port}`);
  });
}

export const reqHandler = app;
