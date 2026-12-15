import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { chromium } from '@playwright/test';

const spec = JSON.parse(await readFile('dist/openapi.json', 'utf8'));
const model = spec.components.schemas;
assert.ok(model.CreateBlogEventDto.properties.name);
assert.ok(model.CreateEventDto.properties.title);
assert.ok(!spec.paths['/api/hardware/orders/{id}']);
const dir = await mkdtemp(join(tmpdir(), 'tanuki-portal-'));
class DocumentationModule {}
Module({})(DocumentationModule);
const gateway = await NestFactory.create(DocumentationModule, {
  logger: false,
});
let portal, browser;
let outage = false;
const requests = [];
try {
  gateway.use((req, res, next) => {
    requests.push(req.path);
    if (req.path.startsWith('/api/performance/')) return res.sendStatus(204);
    if (outage) return res.status(200).send('<html>proxy error</html>');
    next();
  });
  SwaggerModule.setup('api-docs', gateway, spec);
  await gateway.listen(0, '127.0.0.1');
  process.env.GATEWAY_URL = await gateway.getUrl();
  const { reqHandler } = await import(
    '../../dist/apps/developer-portal/server/server.mjs'
  );
  portal = createServer(reqHandler).listen(0, '127.0.0.1');
  await once(portal, 'listening');
  const origin = 'http://127.0.0.1:' + portal.address().port;
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (r) => {
    if (r.status() >= 400)
      errors.push(r.status() + ' ' + new URL(r.url()).pathname);
  });
  page.setDefaultTimeout(6000);
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 180));
  });
  assert.equal((await page.goto(origin)).status(), 200);
  await page.getByRole('link', { name: 'Run the examples' }).press('Enter');
  await page.waitForURL('**/#quickstart');
  assert.ok(
    await page
      .locator('#quickstart')
      .evaluate((el) => el.getBoundingClientRect().top < innerHeight)
  );
  const commands = await page.locator('main pre code').allTextContents();
  assert.equal(commands.length, 3);
  assert.equal(
    commands[0].replace(/\\\s+/g, '').replace(/\s+/g, ' '),
    'curl --fail --silent --show-error "' +
      origin +
      '/api-docs-json" --output tanuki-api.json'
  );
  await promisify(execFile)(
    'curl',
    [
      '--fail',
      '--silent',
      '--show-error',
      origin + '/api-docs-json',
      '--output',
      'tanuki-api.json',
    ],
    { cwd: dir }
  );
  const snippet = commands[1].match(/^node <<'NODE'\n([\s\S]+)\nNODE$/);
  assert.ok(snippet);
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ['-e', snippet[1]],
    { cwd: dir }
  );
  assert.equal(
    stdout.trim(),
    'Record a batch of usage events\ntenantId, appScope, meterId, eventKey, quantity'
  );
  assert.deepEqual(
    Object.keys(JSON.parse(commands[2]).events[0]).sort(),
    [...model.RecordUsageDto.required].sort()
  );
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download OpenAPI JSON' }).click();
  const file = await download;
  assert.equal(file.suggestedFilename(), 'tanuki-api.json');
  assert.deepEqual(
    JSON.parse(await readFile(await file.path(), 'utf8')).paths,
    spec.paths
  );
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  );
  await page.getByRole('link', { name: 'Browse API reference' }).click();
  await page.locator('.swagger-ui .info .title').waitFor({ timeout: 25000 });
  await page.locator('input.operation-filter-input').fill('billing');
  await page.locator('#operations-tag-billing').click();
  await page
    .locator('.opblock-summary-path')
    .filter({ hasText: '/api/billing/usage/batch' })
    .first()
    .click();
  await page.locator('.opblock.is-open .opblock-body').waitFor();
  assert.equal(await page.locator('.try-out__btn').count(), 0);
  assert.equal((await fetch(origin + '/api-docs')).status, 200);
  await page.getByRole('link', { name: 'Developer guide' }).click();
  await page.locator('main h1').waitFor();
  assert.deepEqual(errors, []);
  for (const path of [
    '/api/registry/apps',
    '/api-docs/unknown',
    '/api-docs-json',
  ]) {
    const result = await fetch(origin + path, {
      method: path === '/api-docs-json' ? 'POST' : 'GET',
    });
    assert.equal(result.status, 404);
  }
  assert.ok(!requests.includes('/api/registry/apps'));
  assert.equal(
    (await fetch(origin + '/api/billing/usage/batch', { method: 'POST' }))
      .status,
    404
  );
  assert.ok(!requests.includes('/api/billing/usage/batch'));
  outage = true;
  assert.equal((await fetch(origin + '/api-docs-json')).status, 503);
  outage = false;
  assert.equal((await fetch(origin + '/api-docs-json')).status, 200);
  console.log(
    'Portal links, examples, download, mobile guide, read-only reference, route denial and recovery passed.',
    Object.keys(spec.paths).length,
    'paths'
  );
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  portal?.close();
  portal?.closeAllConnections();
  await gateway.close();
  await rm(dir, { recursive: true, force: true });
}
