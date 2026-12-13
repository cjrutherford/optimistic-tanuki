// Local acceptance fixture. Run against a fresh, isolated database as described in the R10 evidence.
const { randomUUID } = require('node:crypto'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const { Test } = require('@nestjs/testing'),
  { Transport, ClientProxyFactory } = require('@nestjs/microservices'),
  { JwtService } = require('@nestjs/jwt'),
  { DataSource } = require('typeorm'),
  { getRepositoryToken } = require('@nestjs/typeorm');
const { ServiceTokens } = require('@optimistic-tanuki/constants'),
  { of } = require('rxjs');
const src = (file) => require(path.resolve('apps', file));
const { WellnessController: Gateway } = src(
  'gateway/src/controllers/wellness/wellness.controller'
);
const { GATEWAY_APP_REGISTRY } = src(
  'gateway/src/controllers/registry/registry.tokens'
);
const { WellnessController } = src('wellness/src/app/wellness.controller');
const { DailyFourService, DailySixService } = src('wellness/src/app/services');
const entities = Object.values(src('wellness/src/app/entities'));
const db = new DataSource({
  type: 'postgres',
  host: '127.0.0.1',
  port: Number(process.env.D6_TEST_DB_PORT),
  username: 'postgres',
  database: 'd6_fresh',
  entities,
});
const options = {
  transport: Transport.TCP,
  options: { host: '127.0.0.1', port: 39381 },
};
const jwt = new JwtService({ secret: randomUUID() });
const accounts = ['First', 'Second'].map((name) => ({
  appId: 'd6',
  name,
  userId: randomUUID(),
  profileId: randomUUID(),
}));
const tokens = accounts.map((a) => jwt.sign(a, { expiresIn: 600 }));
const profiles = accounts.map((a) => ({
  id: a.profileId,
  userId: a.userId,
  appScope: 'd6',
  profileName: a.name,
}));
const origin = 'http://127.0.0.1:39382';
const api = origin + '/api/wellness/';
const client = ClientProxyFactory.create(options);
let app, service, browser;
async function main() {
  assert(
    process.env.D6_TEST_DB_PORT,
    'Set D6_TEST_DB_PORT for a disposable local d6_fresh database'
  );
  await db.initialize();
  for (const entity of entities)
    assert.equal(
      await db.getRepository(entity).count(),
      0,
      'Use an empty test database'
    );
  const backend = await Test.createTestingModule({
    controllers: [WellnessController],
    providers: [
      DailyFourService,
      DailySixService,
      ...entities.map((e) => ({
        provide: getRepositoryToken(e),
        useValue: db.getRepository(e),
      })),
    ],
  }).compile();
  service = backend.createNestMicroservice({ ...options, logger: false });
  await service.listen();
  const providers = [
    [ServiceTokens.WELLNESS_SERVICE, client],
    [
      ServiceTokens.AI_ORCHESTRATION_SERVICE,
      { connect: async () => {}, send: () => of({ status: 'disabled' }) },
    ],
    [
      ServiceTokens.AUTHENTICATION_SERVICE,
      { send: (_, data) => of({ isValid: tokens.includes(data.token) }) },
    ],
    [ServiceTokens.PERMISSIONS_SERVICE, {}],
    [JwtService, jwt],
    [
      GATEWAY_APP_REGISTRY,
      { apps: [{ appId: 'd6', uiBaseUrl: origin, apiBaseUrl: origin }] },
    ],
  ].map(([provide, useValue]) => ({ provide, useValue }));
  const mod = await Test.createTestingModule({
    controllers: [Gateway],
    providers,
  }).compile();
  app = mod.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  app.use(require('cookie-parser')());
  app.use(require('express').static('dist/apps/d6/browser'));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/wellness/')) return next();
    const i = tokens.indexOf(req.cookies.ot_session);
    if (req.path === '/api/authentication/session')
      return res.json({ data: accounts[i] });
    if (req.path === '/api/profile') return res.json([profiles[i]]);
    if (req.path.startsWith('/api/profile/'))
      return res.json(profiles.find((p) => req.path.endsWith(p.id)));
    if (!req.path.startsWith('/api/'))
      return res.sendFile(path.resolve('dist/apps/d6/browser/index.csr.html'));
    res.sendStatus(404);
  });
  await app.listen(39382, '127.0.0.1');
  browser = await require('@playwright/test').chromium.launch({
    channel: 'chrome',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(7000);
  const login = (i) =>
    page
      .context()
      .addCookies([
        { name: 'ot_session', value: tokens[i], url: origin, httpOnly: true },
      ]);
  let ai = 0;
  page.on('request', (req) => {
    if (req.url().includes('/wellness/ai/')) ai++;
  });
  page.on('pageerror', (e) =>
    console.error('browser', e.message.slice(0, 120))
  );
  page.on('response', (res) => {
    if (res.status() >= 400)
      console.log(res.status(), new URL(res.url()).pathname.slice(0, 70));
  });
  const click = async (name, scope = page) =>
    scope.getByRole('button', { name, exact: true }).click();
  const check = async (url, index, status, method = 'GET', body) => {
    const r = await fetch(api + url, {
      method,
      headers: {
        ...(index === null ? {} : { Authorization: 'Bearer ' + tokens[index] }),
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, status, method + ' ' + url + ' ' + r.status);
    if (method === 'GET' && status === 200)
      assert.match(r.headers.get('cache-control'), /no-store/);
    return r.status === 200 && method === 'GET' ? r.json() : null;
  };
  for (const [kind, n] of [
    ['daily-four', 4],
    ['daily-six', 6],
  ]) {
    await login(0);
    await page.goto(origin + '/' + kind);
    await page.locator('app-stepper textarea').waitFor();
    const marker = kind + randomUUID().slice(0, 6);
    for (let i = 0; i < n; i++) {
      await page.locator('app-stepper textarea').fill(marker + i);
      await click(i === n - 1 ? 'Finish' : 'Next');
    }
    await click('Save privately');
    await page.waitForURL('**/dashboard');
    const [entry] = await check(kind, 0, 200);
    assert.equal(entry.profileId, accounts[0].profileId);
    assert.equal(entry.plannedPleasurable, marker + (n === 4 ? 1 : 3));
    assert.equal(entry.public, false);
    assert.equal(
      Object.values(entry).filter((x) => String(x).startsWith(marker)).length,
      n
    );
    const item = kind + '/' + entry.id,
      shared = kind + '?publicOnly=true';
    assert.deepEqual(await check(kind, 1, 200), []);
    await check(kind, null, 401);
    await check(kind, null, 401, 'POST', {});
    await check(item, 1, 404, 'PATCH', { public: true });
    await check(item, 1, 404, 'DELETE');
    assert(!(await check(shared, null, 200)).some((e) => e.id === entry.id));
    await page.reload();
    await page.waitForURL('**/dashboard');
    await page.goto(origin + '/' + kind);
    await click('Review and edit');
    const modal = page.locator('otui-modal');
    await modal
      .locator('textarea')
      .first()
      .fill(marker + 'edited');
    await click('Save changes', modal);
    await page.getByText(marker + 'edited', { exact: true }).waitFor();
    await click('Share publicly');
    await click('Share publicly', modal);
    await page.getByText('Make private', { exact: true }).first().waitFor();
    assert((await check(shared, null, 200)).some((e) => e.id === entry.id));
    await login(1);
    await page.goto(origin + '/feed');
    await page
      .getByText(marker + 'edited', { exact: true })
      .first()
      .waitFor();
    assert.equal(
      await page.evaluate(() => localStorage.getItem('ot-d6_selectedProfile')),
      null
    );
    await page.goto(origin + '/' + kind);
    await page.getByText('No previous entries yet').first().waitFor();
    await page.goto(origin + '/feed');
    await page
      .getByText(marker + 'edited', { exact: true })
      .first()
      .waitFor();
    assert.equal(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem('ot-d6_selectedProfile'))?.id
      ),
      accounts[1].profileId
    );
    await page.goto(origin + '/' + kind);
    await page.getByText('No previous entries yet').first().waitFor();
    await login(0);
    await page.goto(origin + '/' + kind);
    await click('Make private');
    await click('Make private', modal);
    await page.getByText('Share publicly', { exact: true }).first().waitFor();
    assert(!(await check(shared, null, 200)).some((e) => e.id === entry.id));
    await click('Delete');
    await click('Delete entry', modal);
    await page.getByText('No previous entries yet').first().waitFor();
    assert.deepEqual(await check(kind, 0, 200), []);
    console.log(
      kind,
      'passed',
      n,
      'answers, private, edit, anonymous and second profile, share, withdraw, delete'
    );
  }
  assert.equal(ai, 0);
  console.log('No model requests for either lifecycle');
  await page.route('**/api/wellness/ai/judgment-reflection', async (route) => {
    assert.deepEqual(route.request().postDataJSON(), {
      judgment: 'synthetic answer',
    });
    await route.fulfill({ status: 503, body: 'unavailable' });
  });
  await page.goto(origin + '/daily-six');
  await page.locator('app-stepper textarea').fill('first answer');
  await click('Next');
  await page.locator('app-stepper textarea').fill('synthetic answer');
  await click('Ask AI for feedback');
  await page
    .getByText('Unable to analyze response.', { exact: false })
    .first()
    .waitFor();
  await click('Next');
  assert.equal(ai, 1);
  console.log('Explicit single-answer AI request and simulated outage passed');
}
main()
  .catch((e) => {
    console.error(e.stack?.slice(0, 1400));
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    await app?.close();
    client.close();
    await service?.close();
    if (db.isInitialized) await db.destroy();
  });
