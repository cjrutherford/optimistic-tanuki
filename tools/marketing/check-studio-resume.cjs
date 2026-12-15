const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
async function run(browser) {
  const page = await browser.newPage({
    viewport: { width: 360, height: 760 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();
  const label = (name) => page.getByLabel(name, { exact: true });
  const toggle = (name) =>
    page.locator('lib-checkbox').getByText(name, { exact: true }).click();
  const fits = async (phase) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    if (phase !== 'home')
      await expect(page.locator('.summary .save')).toHaveText(
        'Saved in this browser'
      );
    if (phase === 'editor')
      await page
        .locator('.stage img')
        .first()
        .evaluate((img) => img.decode());
    const width = await page.evaluate(() => [
      innerWidth,
      document.documentElement.scrollWidth,
    ]);
    console.log(phase, width);
    assert.equal(width[0], width[1]);
    await page.screenshot({ path: '/tmp/sf-resume-' + phase + '.png' });
  };
  let calls = 0;
  await page.route('**/api/marketing-generator/capabilities', (r) =>
    r.fulfill({
      json: {
        modelEnabled: true,
        imagesEnabled: true,
        imageProviders: ['Fooocus'],
      },
    })
  );
  await page.route(/api\/marketing-generator\/(generate|artwork)$/, (r) => {
    calls++;
    return r.fulfill({ status: 502 });
  });
  await page.goto(process.env.STUDIO_URL || 'http://127.0.0.1:4213');
  await toggle('Flyer');
  await toggle('Social post');
  await page.reload();
  await expect(button('Continue')).toBeEnabled();
  await page.locator('.gallery img').last().waitFor();
  await fits('home');
  await click('Continue');
  await label('Business or event name').fill('Pine Street Bikes');
  await label('What are you promoting?').fill(
    'Same-day repairs. Open until 5 pm.'
  );
  await label('What should people do next?').fill('Call 555-0142');
  const ai = 'Write copy with AI using my brief and contact details';
  await toggle(ai);
  await label('Artwork').selectOption('generate');
  await label('Describe the image (optional)').fill('Orange bicycle');
  await page.reload();
  await expect(label('Business or event name')).toHaveValue(
    'Pine Street Bikes'
  );
  await expect(label('Artwork')).toHaveValue('generate');
  await expect(label('Describe the image (optional)')).toHaveValue(
    'Orange bicycle'
  );
  await expect(label(ai)).toBeChecked();
  await fits('brief');
  assert.equal(calls, 0);
  await toggle(ai);
  await label('Artwork').selectOption('illustrate');
  await click('Create campaign');
  await label('Current piece').selectOption('1');
  await label('Editing tool').selectOption('body');
  await label('Details').fill('Repairs until 4 pm.');
  await click('Download');
  await toggle('2 · Social post');
  await page.reload();
  await expect(label('Current piece')).toHaveValue('1');
  await expect(label('Editing tool')).toHaveValue('download');
  await expect(label('2 · Social post')).toBeChecked();
  await expect(button('Approve campaign')).toBeEnabled();
  await fits('editor');
  await label('Editing tool').selectOption('body');
  await expect(label('Details')).toHaveValue('Repairs until 4 pm.');
  await click('Download');
  await click('Approve campaign');
  await expect(
    button('Pine Street Bikes · Social post · Approved')
  ).toBeVisible();
  await page.reload();
  await expect(button('Continue')).toBeDisabled();
  await toggle('Flyer');
  await click('Continue');
  await click('Reset');
  await click('Confirm reset');
  await page.reload();
  await expect(button('Continue')).toBeDisabled();
  await expect(
    button('Pine Street Bikes · Social post · Approved')
  ).toBeVisible();
  await toggle('Flyer');
  await click('Continue');
  await label('Business or event name').fill('Recovery case');
  await label('What are you promoting?').fill('Bike repairs');
  await label('What should people do next?').fill('Call 555-0142');
  await toggle(ai);
  await page.route('**/api/marketing-generator/generate', async (route) => {
    calls++;
    await new Promise((resolve) => page.once('framenavigated', resolve));
    await route.abort().catch(() => {});
  });
  await click('Create my design');
  await expect(page.locator('.working')).toContainText('Task 1 of 1');
  await expect(page.locator('.working')).toContainText('1s elapsed');
  await page.reload();
  await expect(button('Retry unfinished work')).toBeVisible();
  await expect(button('Stop waiting')).toHaveCount(0);
  assert.equal(calls, 1);
  await click('Keep current version');
  await expect(page.locator('.summary')).toContainText('1 of 1 ready');
  assert.deepEqual(errors, []);
  console.log('Selections, brief, mobile editing, approval and reset passed.');
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    await run(b);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
