const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const { default: AxeBuilder } = require('@axe-core/playwright');
const live = process.argv.includes('--live');
const base = process.env.STUDIO_URL || 'http://127.0.0.1:4213';
async function run(b, width) {
  const p = await b.newPage({ viewport: { width, height: 900 } });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.log(e.message.slice(0, 180));
  });
  const button = (name) => p.getByRole('button', { name, exact: true });
  const click = async (name) => {
    const tools = {
      Details: 'body',
      'Brand kit': 'brand',
      'Matching pieces': 'match',
      'Asset setup': 'setup',
    };
    if (width <= 700 && tools[name])
      return label('Editing tool').selectOption(tools[name]);
    if (width <= 700 && name === '1 · Flyer')
      return label('Current piece').selectOption('0');
    return button(name).click();
  };
  const label = (name) => p.getByLabel(name, { exact: true });
  const audit = async (name) => {
    const findings = (
      await new AxeBuilder({ page: p })
        .setLegacyMode()
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    ).violations;
    console.log(
      width,
      name,
      findings.map((f) => [
        f.id,
        f.nodes[0].target,
        f.nodes[0].failureSummary.slice(0, 120),
      ])
    );
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false
    );
    errors.push(...findings.map((f) => f.id));
  };
  if (!live)
    await p.route('**/api/marketing-generator/capabilities', (r) =>
      r.fulfill({
        json: {
          modelEnabled: true,
          imagesEnabled: true,
          imageProviders: ['Fooocus'],
        },
      })
    );
  await p.goto(base);
  await p.locator('.gallery img').last().waitFor();
  await audit('home');
  await p
    .locator('.gallery lib-checkbox')
    .getByText('Flyer', { exact: true })
    .click();
  await click('Continue');
  await label('Business or event name').fill('Pine Street Bikes');
  await label('What are you promoting?').fill(
    'Same-day bicycle repairs in Tifton. Walk-ins welcome until 5 pm.'
  );
  await label('What should people do next?').fill(
    'Call 555-0142 to book a repair'
  );
  await audit('brief');
  const requests = [];
  let queued;
  p.on('response', (r) => {
    if (r.request().method() === 'GET' && r.url().endsWith('/jobs') && r.ok())
      queued = r;
  });
  p.on('response', async (r) => {
    if (/\/(generate|artwork)$/.test(r.url())) {
      console.log(
        r.url().split('/').pop(),
        r.status(),
        r.headers()['x-image-provider']
      );
      requests.push(r);
    }
  });
  if (live) {
    await p
      .getByText('Write copy with AI using my brief and contact details', {
        exact: true,
      })
      .click();
    await label('Artwork').selectOption('generate');
    await label('Describe the image (optional)').fill(
      'Orange bicycle outside a bicycle workshop in warm afternoon light'
    );
  }
  await click('Create my design');
  await p.locator('.stage img').first().waitFor();
  if (live) {
    await button('Stop waiting').waitFor({ state: 'hidden', timeout: 325000 });
    if (queued) {
      const report = await queued.json();
      assert.equal(report.finished, true);
      for (const format of ['flyer']) {
        assert(report.results.some((r) => r.format === format && r.copy));
        assert(
          report.results.some(
            (r) => r.format === format && r.provider === 'Fooocus'
          )
        );
      }
    } else {
      assert.equal(requests.length, 2);
      assert.equal((await requests[0].json()).generationApplied, true);
      assert.equal(requests[1].headers()['x-image-provider'], 'Fooocus');
    }
  }
  await click('Details');
  const priorDetails = await label('Details').inputValue();
  await label('Details').fill('Walk-ins welcome until 4 pm in Tifton.');
  await click('Undo');
  await expect(label('Details')).toHaveValue(priorDetails);
  await click('Redo');
  await expect(label('Details')).toHaveValue(
    'Walk-ins welcome until 4 pm in Tifton.'
  );
  await audit('editor');
  await click('Brand kit');
  await click('Save brand kit');
  await p.getByText('Brand saved in this browser.', { exact: true }).waitFor();
  await click('Download');
  async function save(name, ext) {
    const [d] = await Promise.all([
      p.waitForEvent('download', { timeout: 30000 }),
      click(name),
    ]);
    await d.saveAs('/tmp/studio-' + width + '.' + ext);
  }
  await save('Download PDF', 'pdf');
  await save('Download PNG', 'png');
  await click('Make a matching piece');
  await click('Add Social post');
  await click('Matching pieces');
  await click('Add Email');
  await click('Asset setup');
  await label('Preheader').fill('Get rolling today.');
  await label('Sender and mailing address').fill('12 Pine Street, Tifton');
  await label('Email action link').fill('tel:5550142');
  await label('Unsubscribe URL').fill('https://example.org/unsubscribe');
  await click('Download');
  await save('Download email draft', 'eml');
  for (const text of ['1 · Flyer', '2 · Social post', '3 · Email'])
    await p.locator('#inspector').getByText(text, { exact: true }).click();
  await save('Download selected pieces', 'zip');
  await p.reload();
  await expect(label('3 · Email')).toBeChecked();
  await click('1 · Flyer');
  await click('Details');
  assert.match(await label('Details').inputValue(), /4 pm/);
  console.log('reopened');
  if (!live && width === 1440) {
    await click('Matching pieces');
    await click('Add Brochure');
    await click('Asset setup');
    for (const [panel, text] of Object.entries({
      'Inside left': 'Bring your bike in today.',
      'Inside right': 'Walk-ins welcome until 4 pm.',
      'Inside center': 'We fix flats.',
      'Back cover': '555-0142',
    })) {
      await click(panel);
      await label(panel + ' text').fill(text);
    }
    await click('Download');
    await save('Download PDF', 'brochure.pdf');
    await click('All designs');
    await p
      .locator('.gallery lib-checkbox')
      .getByText('Flyer', { exact: true })
      .click();
    await click('Continue');
    await click('Use Pine Street Bikes');
    await label('What are you promoting?').fill(
      'Spring bike tuneups. Walk-ins welcome.'
    );
    await p.route('**/api/marketing-generator/generate', (r) =>
      r.fulfill({ status: 502 })
    );
    await p.route('**/api/marketing-generator/artwork', (r) =>
      r.fulfill({ status: 502 })
    );
    await p
      .getByText('Write copy with AI using my brief and contact details', {
        exact: true,
      })
      .click();
    await label('Artwork').selectOption('generate');
    await click('Create my design');
    await button('Retry unfinished work').waitFor();
    await label('Headline').fill('My approved headline');
    await Promise.all([
      p.waitForResponse('**/api/marketing-generator/artwork'),
      click('Retry unfinished work'),
    ]);
    await button('Retry unfinished work').waitFor();
    assert.equal(await label('Headline').inputValue(), 'My approved headline');
    assert.equal(
      requests.filter((r) => r.url().endsWith('/generate')).length,
      1
    );
    assert.equal(
      requests.filter((r) => r.url().endsWith('/artwork')).length,
      2
    );
    await click('Keep current version');
    await click('Picture');
    await p
      .locator('input[type=file]')
      .first()
      .setInputFiles('/tmp/studio-390.png');
    await p.getByText('Saved in this browser', { exact: true }).waitFor();
    await click('Enlarge');
    await click('Layout & type');
    await p.getByRole('button', { name: /Luxury/ }).click();
    await click('Download');
    await save('Download PNG', 'upload.png');
    console.log(
      'brochure, brand reuse, retry isolation, photo upload, crop and layout passed'
    );
  }
  if (!live && width === 1440) {
    for (const [format, brief, name, action] of [
      [
        'Digital ad',
        'Cedar Park hosts a volunteer cleanup on May 2. Join us by the gate at 9 am.',
        'Cedar Park',
        'Join us by the gate at 9 am',
      ],
      [
        'Business card',
        'Field Notes offers a private writing space. Visit https://example.org/signup.',
        'Field Notes',
        'Visit https://example.org/signup',
      ],
    ]) {
      await click('All designs');
      await p
        .getByRole('checkbox', { name: format, exact: true })
        .press('Space');
      await expect(button('Continue')).toBeEnabled();
      await button('Continue').press('Enter');
      await label('What are you promoting?').fill(brief);
      await p
        .getByRole('button', { name: /Use details from the brief/ })
        .click();
      await expect(label('Business or event name')).toHaveValue(name);
      await expect(label('What should people do next?')).toHaveValue(action);
      if (format === 'Business card') {
        await label('Contact name').fill('Sam Green');
        await label('Website').fill('https://example.org/signup');
      }
      await click('Create my design');
      await p.locator('.stage img').first().waitFor();
      await click('Download');
      await save('Download PDF', format.split(' ')[0] + '.pdf');
    }
    console.log(
      'local extraction, keyboard entry, event and software exports passed'
    );
  }
  assert.deepEqual(errors, []);
  await p.close();
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    for (const w of live ? [1440] : [390, 1440]) await run(b, w);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
