const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const { default: AxeBuilder } = require('@axe-core/playwright');
const live = process.argv.includes('--live');
const base = process.env.STUDIO_URL || 'http://127.0.0.1:4213';
async function test(browser) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 980 } });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on('pageerror', (e) => {
    console.log(e.message.slice(0, 180));
    errors.push(e.message);
  });
  const btn = (name) => p.getByRole('button', { name, exact: true });
  const click = (name) => btn(name).click();
  const field = (name) => p.getByLabel(name, { exact: true });
  const fill = (name, v) => field(name).fill(v);
  const toggle = (name) =>
    p.locator('lib-checkbox').getByText(name, { exact: true }).click();
  const audit = async (name) => {
    const violations = (
      await new AxeBuilder({ page: p })
        .setLegacyMode()
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    ).violations;
    console.log(
      name,
      violations.map((v) => [
        v.id,
        v.nodes[0].target,
        v.nodes[0].failureSummary.slice(0, 140),
      ])
    );
    errors.push(...violations.map((v) => v.id));
  };
  const save = async (name, path) => {
    const [d] = await Promise.all([
      p.waitForEvent('download', { timeout: 50000 }),
      click(name),
    ]);
    await d.saveAs('/tmp/sf21-' + path);
  };
  await p.goto(base);
  await p.locator('.gallery img').last().waitFor();
  const formats = live
    ? ['Flyer', 'Social post']
    : [
        'Flyer',
        'Business card',
        'Brochure',
        'Social post',
        'Digital ad',
        'Email',
        'Poster',
      ];
  for (const k of formats) await toggle(k);
  await click('Continue');
  await fill('Business or event name', 'Pine Street Bikes');
  await fill(
    'What are you promoting?',
    'Same-day bike repair. Walk-ins until 5 pm.'
  );
  await fill('What should people do next?', 'Call 555-0142');
  if (!live) {
    await fill('Contact name', 'Sam Green');
    await fill('Phone', '555-0142');
    await fill('Website', 'https://example.org/shop');
    await toggle('Include QR code for website or action link');
    await fill('Inside left · customer need', 'Flat tire? Drop in today.');
    await fill('Inside right · next steps', 'Visit the shop before 5 pm.');
    await fill('Preheader', 'Get back on your bike today.');
    await fill(
      'Sender and mailing address',
      'Pine Street Bikes, 12 Pine Street, Tifton'
    );
    await fill('Unsubscribe URL', 'https://example.org/unsubscribe');
    await fill('Email action link', 'https://example.org/shop');
    await audit('multi brief');
  } else {
    await toggle('Write copy with AI using my brief and contact details');
    await field('Artwork').selectOption('generate');
    await fill(
      'Describe the image (optional)',
      'Orange road bicycle at a repair shop, editorial photography'
    );
  }
  const responses = [];
  let queued;
  p.on('response', (r) => {
    if (r.request().method() === 'GET' && r.url().endsWith('/jobs') && r.ok())
      queued = r;
  });
  p.on('response', (r) => {
    if (/\/(generate|artwork)$/.test(r.url())) {
      console.log(
        r.url().split('/').pop(),
        r.status(),
        r.headers()['x-image-provider']
      );
      responses.push(r);
    }
  });
  await click('Create campaign');
  await p.locator('.overview').waitFor();
  if (live) {
    await btn('Stop waiting').waitFor({ state: 'hidden', timeout: 1500000 });
    if (queued) {
      const report = await queued.json();
      assert.equal(report.finished, true);
      for (const format of ['flyer', 'social']) {
        assert(report.results.some((r) => r.format === format && r.copy));
        assert(
          report.results.some(
            (r) => r.format === format && r.provider === 'Fooocus'
          )
        );
      }
    } else {
      assert.equal(responses.length, 4);
      for (const r of responses) {
        assert.equal(r.status(), 200);
        if (r.url().endsWith('/generate'))
          assert.equal((await r.json()).generationApplied, true);
        else assert.equal(r.headers()['x-image-provider'], 'Fooocus');
      }
    }
  }
  await expect(p.locator('.overview')).not.toContainText('Checking layout', {
    timeout: 30000,
  });
  console.log((await p.locator('.overview').innerText()).slice(0, 700));
  for (const f of formats) await expect(btn(f + ' · Ready')).toBeVisible();
  if (!live) {
    await click('Business card · Ready');
    await field('Size and orientation').selectOption('1');
    await click('Download');
    await save('Download PDF', 'card.pdf');
    await click('Brochure · Ready');
    await click('Inside center');
    await fill(
      'Inside center text',
      'Our mechanics repair flats and adjust brakes.'
    );
    await click('Social post · Ready');
    await field('Size and orientation').selectOption('2');
    await fill('Hashtags', '#BikeRepair');
    await click('Digital ad · Ready');
    await field('Size and orientation').selectOption('1');
    await fill('Maximum PNG size in KB (optional)', '1');
    await expect(btn('Digital ad · Needs review')).toBeVisible();
    await click('Download');
    await click('Select ready pieces');
    await expect(btn('Download selected pieces')).toBeEnabled();
    await click('Digital ad · Needs review');
    await fill('Maximum PNG size in KB (optional)', '300');
    await expect(btn('Digital ad · Ready')).toBeVisible();
    await click('Poster · Ready');
    await toggle('Add ⅛ inch paper-color bleed to the PDF');
    await click('Email · Ready');
    await audit('campaign overview');
  }
  await click('Download');
  await expect(p.locator('.overview')).not.toContainText('Checking layout');
  await click('Select ready pieces');
  await save('Download selected pieces', live ? 'live.zip' : 'assets.zip');
  await p.reload();
  await expect(btn('Download selected pieces')).toBeEnabled();
  await expect(p.locator('.overview article')).toHaveCount(formats.length);
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await p.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1
    ),
    false
  );
  assert.deepEqual(errors, []);
  console.log('reopened', formats.length);
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    await test(b);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
