// The default run simulates an outage. --live uses only synthetic data and local Ollama.
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const live = process.argv.includes('--live');
const disabled = process.argv.includes('--disabled');
const { default: AxeBuilder } = require('@axe-core/playwright');
async function scan(page, name) {
  const report = await new AxeBuilder({ page })
    .setLegacyMode()
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const findings = report.violations.map((v) => [
    v.id,
    v.nodes.length,
    v.nodes[0].target.join(),
    v.nodes[0].failureSummary.slice(0, 175),
  ]);
  console.log(name, findings);
  assert.deepEqual(findings, []);
}
let base;
async function check(browser, width) {
  const errors = [],
    calls = [];
  async function open(mode) {
    const p = await browser.newPage({ viewport: { width, height: 850 } });
    p.setDefaultTimeout(6500);
    p.on('pageerror', (e) => {
      console.log(e.message.slice(0, 150));
      errors.push(e.message.slice(0, 150));
    });
    p.on('request', (req) => {
      if (/marketing-generator\/(generate|enrich)/.test(req.url()))
        calls.push(req);
    });
    if (mode)
      await p.addInitScript((mode) => {
        if (mode === 'corrupt') {
          localStorage.setItem('signal-foundry-workspaces', '{');
          localStorage.setItem('signal-foundry-request', '{');
        } else {
          const reject = () => {
            throw new DOMException(
              'Unavailable',
              mode === 'blocked' ? 'SecurityError' : 'QuotaExceededError'
            );
          };
          if (mode === 'blocked') Storage.prototype.getItem = reject;
          Storage.prototype.setItem = reject;
        }
      }, mode);
    await p.goto(base + '/offers/new');
    await p.waitForFunction(
      () =>
        document.querySelector('app-root')?.hasAttribute('ng-version') &&
        document.querySelector('.custom-card') &&
        document.body.innerText.includes('Browser storage only')
    );
    return p;
  }
  const button = (p, name) =>
    p.getByRole('button', { name, exact: true }).first();
  async function download(p, label) {
    const [file] = await Promise.all([
      p.waitForEvent('download'),
      button(p, label).click(),
    ]);
    return fs.readFile(await file.path(), 'utf8');
  }
  const p = await open();
  await p.locator('.brief-form').waitFor();
  assert(await button(p, '5. Review').isDisabled());
  for (const [name, value] of Object.entries({
    name: 'Field Notes',
    category: 'Journal',
    summary: 'Keep a daily log',
    features: 'Search',
    differentiators: 'Works offline',
    primaryGoal: 'Try it',
  }))
    await p.locator('[name="' + name + '"]').fill(value);
  await button(p, '3. Formats').click();
  for (const name of ['Email', 'Social'])
    await p
      .locator('.channel-toggle-grid')
      .getByRole('checkbox', { name })
      .check();
  await button(p, '4. Design').click();
  const proof = p.locator('.proof img');
  await proof.waitFor();
  const before = await proof.getAttribute('src');
  assert.equal(await p.locator('.palette-grid .palette-strip').count(), 5);
  assert(await button(p, 'Foundry (default) selected').isVisible());
  await button(p, 'Plum').click();
  await button(p, 'Plum selected').waitFor();
  assert(
    await p
      .locator('.palette-grid button')
      .evaluateAll((buttons) =>
        buttons.every((b) => b.clientHeight >= b.scrollHeight)
      )
  );
  await p.getByLabel('Design style').selectOption('bold');
  await p.waitForFunction(
    (old) => document.querySelector('.proof img')?.src !== old,
    before
  );
  assert.equal(
    await p.locator('[name=secondaryColor]').inputValue(),
    '#412452'
  );
  const field = p.locator('[name=primaryColor]');
  await field.fill('orange');
  assert(await button(p, '5. Review').isDisabled());
  await p.getByLabel('Pick Primary color').fill('#f7ca66');
  await proof.waitFor();
  assert.equal(await field.inputValue(), '#f7ca66');
  assert.equal(
    await p.locator('.design-controls strong').innerText(),
    'Custom colors'
  );
  await proof.waitFor();
  assert.equal(
    await p.getByLabel('Pick Primary color').inputValue(),
    '#f7ca66'
  );
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1
    )
  );
  assert.equal(calls.length, 0);
  await scan(p, 'Design');
  if (live) {
    await p.getByText('Suggest headlines with AI', { exact: true }).click();
  }
  await button(p, '5. Review').click();
  await button(p, 'Create drafts').click();
  await p.locator('details.advanced summary').first().click({ timeout: 35000 });
  if (live) {
    await p.locator('.concept-card').first().waitFor({ timeout: 35000 });
    const { workspace } = JSON.parse(
      await download(p, 'Back up current offer')
    );
    const leads = workspace.concepts.filter(
      (c) => c.generationProvenance === 'ai-enriched'
    );
    console.log(
      'Live leads',
      leads.map((c) => [c.headline, c.subheadline])
    );
    assert(leads.length > 0);
    assert.equal(new Set(leads.map((c) => c.headline)).size, leads.length);
    assert.equal(calls.length, 1);
    const payload = calls[0].postDataJSON();
    const results = await Promise.all(
      [0, 1, 2].map(async () => {
        const start = Date.now();
        const response = await p.request.post(
          base + '/api/marketing-generator/generate',
          {
            data: { request: payload.request, concepts: payload.concepts },
            timeout: 35000,
          }
        );
        return {
          status: response.status(),
          applied: (await response.json()).generationApplied,
          ms: Date.now() - start,
        };
      })
    );
    console.log('Concurrent trial', results);
    assert.equal(results.filter((r) => r.status === 429).length, 2);
    assert(results.some((r) => r.applied));
    await p.close();
    return;
  }
  await p.locator('.concept-card').nth(1).click();
  await p
    .locator('.concept-card.selected')
    .filter({ hasText: 'Delivery velocity' })
    .waitFor();
  const edit = p.locator('.editor-grid [contenteditable=true]');
  const count = await p
    .locator('.editor-grid')
    .first()
    .locator('[contenteditable=true]')
    .count();
  console.log(
    width,
    'editors',
    count,
    await edit.count(),
    'overflow',
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  );
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1
    )
  );
  assert(count > 1);
  for (const [index, value] of [
    [0, 'Edited web'],
    [count, 'Edited flyer'],
  ]) {
    const field = edit.nth(index);
    assert(await field.getAttribute('aria-label'));
    await field.focus();
    await p.keyboard.press('Control+a');
    await p.keyboard.type(value);
  }
  await p
    .locator('.editor-grid')
    .first()
    .getByText('Regenerate', { exact: true })
    .nth(1)
    .click();
  await button(p, 'Save version').click();
  await edit.first().fill('Discard this');
  await p
    .locator('.workspace-list button')
    .filter({ hasText: 'snapshot' })
    .last()
    .click();
  await p.waitForFunction(
    () =>
      document.querySelector('.editor-grid [contenteditable=true]')
        .innerText === 'Edited web'
  );
  await p.reload();
  await p.locator('details.advanced summary').first().click();
  await p.locator('.concept-card.selected').waitFor();
  assert.equal(await edit.first().innerText(), 'Edited web');
  assert.equal(await edit.nth(count).innerText(), 'Edited flyer');
  const backup = await download(p, 'Back up current offer');
  const workspace = JSON.parse(backup).workspace;
  assert.equal(workspace.selectedConceptId, workspace.concepts[1].id);
  assert.equal(workspace.name, 'Field Notes');
  assert.equal(workspace.request.brand.treatment, 'bold');
  assert.equal(workspace.request.brand.primaryColor, '#f7ca66');
  const bundle = JSON.parse(await download(p, 'Download JSON bundle'));
  const manifest = JSON.parse(await download(p, 'Download manifest'));
  const md = await download(p, 'Download markdown');
  assert.equal(manifest.channels.length, 3);
  assert.deepEqual(bundle.manifest, manifest);
  assert.deepEqual(
    bundle.files.map((f) => f.path),
    manifest.exportFiles.map((f) => f.path)
  );
  assert(md.includes('Edited flyer') && md.includes('Edited web'));
  const html = await download(p, 'Download HTML');
  const external = await browser.newPage();
  await external.setContent(html);
  assert((await external.locator('body').innerText()).includes('Edited web'));
  for (const file of bundle.files.filter((f) => f.type === 'text/html')) {
    assert(
      file.content.includes('#f7ca66') &&
        file.content.includes('#412452') &&
        file.content.includes('#eb4779')
    );
    await external.setContent(file.content);
    assert(await external.locator('h1').innerText());
    assert.equal(await external.locator('script').count(), 0);
  }
  await external.close();
  assert.equal(calls.length, 0);
  const fresh = await open();
  const picker = fresh.locator('input[type=file]');
  const load = (contents) =>
    picker.setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(contents),
    });
  await load('{}');
  await fresh
    .getByText(/Could not read this project/)
    .first()
    .waitFor();
  await load(backup);
  await fresh.locator('.draft-preview').waitFor();
  await fresh.reload();
  assert.equal(
    await fresh
      .locator('.editor-grid [contenteditable=true]')
      .first()
      .innerText(),
    'Edited web'
  );
  assert(
    JSON.parse(await download(fresh, 'Back up current offer')).workspace
      .versions.length >= 2
  );
  console.log(
    width,
    'restore, reload, separate import, HTML, Markdown, manifest and JSON OK',
    bundle.files.length
  );
  await scan(p, 'editor');
  for (const path of ['/', '/offers', '/offers/new']) {
    await p.goto(base + path);
    await p
      .getByText(/Browser storage only/)
      .first()
      .waitFor();
    await scan(p, path);
  }
  if (width === 1280) {
    const api = base + '/api/marketing-generator/generate';
    async function send(enabled) {
      return p.request.post(api, {
        data: {
          request: { ...workspace.request, includeAiPolish: enabled },
          concepts: workspace.concepts,
        },
      });
    }
    assert.equal((await send(false)).status(), 400);
    for (let i = 0; i < 6; i++) {
      const response = await send(true);
      assert.equal(response.status(), 200);
      assert.equal((await response.json()).generationApplied, false);
    }
    assert.equal((await send(true)).status(), 429);
    console.log('AI opt-out, offline fallback, and usage limit OK');

    for (const mode of ['blocked', 'full', 'corrupt']) {
      const damaged = await open(mode);
      await damaged
        .getByText(/unsaved|unreadable/)
        .first()
        .waitFor();
      await damaged.locator('details summary').first().click();
      await damaged.locator('.selection-card').first().click();
      await button(damaged, '5. Review').click();
      await button(damaged, 'Create drafts').click();
      await damaged.locator('.draft-preview').waitFor();
      assert(
        JSON.parse(await download(damaged, 'Back up current offer')).workspace
          .concepts.length
      );
      if (mode === 'corrupt')
        assert.equal(
          await damaged.evaluate(() =>
            localStorage.getItem('signal-foundry-workspaces')
          ),
          '{'
        );
      await damaged.close();
      console.log(mode, 'OK');
    }
  }
  if (errors.length) console.log(errors.slice(0, 3));
  assert.equal(errors.length, 0);
  await p.close();
  await fresh.close();
}
(async () => {
  process.env.OLLAMA_TEMPERATURE = '0';
  process.env.SIGNAL_FOUNDRY_AI_ENABLED = disabled ? 'false' : 'true';
  process.env.OLLAMA_MODEL = live ? 'granite4.2:3b' : 'offline';
  process.env.OLLAMA_BASE_URL = live
    ? 'http://127.0.0.1:11434'
    : 'http://127.0.0.1:1';
  const { reqHandler } = await import(
    '../../dist/apps/marketing-generator/server/server.mjs'
  );
  const server = require('node:http').createServer(reqHandler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
  try {
    const cap = await fetch(base + '/api/marketing-generator/capabilities');
    assert.equal(cap.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await cap.json(), { modelEnabled: !disabled });
    assert.equal((await fetch(base + '/healthz')).status, 200);
    for (const path of [
      '/assets/config.yaml',
      '/api/marketing-generator/usage',
    ])
      assert.equal((await fetch(base + path)).status, 404);
    if (disabled) {
      for (const endpoint of ['enrich', 'generate'])
        assert.equal(
          (
            await fetch(base + '/api/marketing-generator/' + endpoint, {
              method: 'POST',
            })
          ).status,
          503
        );
      console.log('Template-only host OK');
      return;
    }
    const b = await chromium.launch({ channel: 'chrome' });
    try {
      for (const w of live ? [1280] : [1280, 390]) await check(b, w);
    } finally {
      await b.close();
    }
  } finally {
    server.close();
    server.closeAllConnections();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
