// Simulate a slow writer and failures without submitting any content to providers.
const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
async function run(b, phased = false) {
  const p = await b.newPage();
  p.setDefaultTimeout(10000);
  const btn = (name) => p.getByRole('button', { name, exact: true });
  const label = (name) => p.getByLabel(name, { exact: true });
  const toggle = (name) =>
    p.locator('lib-checkbox').getByText(name, { exact: true }).click();
  let complete;
  const hold = new Promise((resolve) => (complete = resolve));
  const calls = [];
  await p.route('**/api/marketing-generator/capabilities', (r) =>
    r.fulfill({
      json: {
        modelEnabled: true,
        imagesEnabled: phased,
        imageProviders: phased ? ['Fooocus'] : [],
      },
    })
  );
  await p.route('**/api/marketing-generator/generate', async (r) => {
    const { request } = r.request().postDataJSON();
    calls.push(request.studioFormat);
    if (!phased && calls.length === 1) await hold;
    await r.fulfill({ status: 502 });
  });
  await p.route('**/api/marketing-generator/artwork', async (r) => {
    calls.push('artwork');
    await r.fulfill({ status: 502 });
  });
  await p.goto(process.env.STUDIO_URL || 'http://127.0.0.1:4213');
  await p.locator('.gallery img').last().waitFor();
  await toggle('Flyer');
  await toggle('Social post');
  await btn('Continue').click();
  await label('What are you promoting?').fill(
    'Same-day repairs. Open until 5 pm.'
  );
  await label('Business or event name').fill('The bicycle workshop');
  await label('What should people do next?').fill('Call 555-0142');
  await toggle('Write copy with AI using my brief and contact details');
  if (phased) await label('Artwork').selectOption('generate');
  await btn('Create campaign').click();
  if (phased) {
    await expect.poll(() => calls.length).toBe(4);
    assert.deepEqual(calls, ['flyer', 'social', 'artwork', 'artwork']);
    console.log('Copy before artwork verified');
    return;
  }
  await expect(btn('Flyer · Generating')).toBeVisible();
  await btn('2 · Social post').click();
  await label('Post caption').waitFor();
  await expect(p.locator('#inspector')).not.toHaveAttribute('inert', '');
  await label('Headline').fill('Ride again');
  await expect(label('Headline')).toHaveValue('Ride again');
  console.log((await p.locator('.overview').innerText()).slice(0, 250));
  await expect(btn('Social post · Ready')).toBeVisible();
  await btn('Download').click();
  const [d] = await Promise.all([
    p.waitForEvent('download'),
    btn('Download PNG').click(),
  ]);
  assert.equal(await d.failure(), null);
  complete();
  await expect(btn('Stop waiting')).toHaveCount(0);
  assert.deepEqual(calls, ['flyer']);
  await btn('1 · Flyer').click();
  await btn('Retry unfinished work').click();
  await expect.poll(() => calls.length).toBe(2);
  await btn('Keep current version').click();
  await expect(btn('Flyer · Ready')).toBeVisible();
  await btn('2 · Social post').click();
  await label('Post caption').waitFor();
  await expect(p.locator('#inspector')).not.toHaveAttribute('inert', '');
  await expect(label('Headline')).toHaveValue('Ride again');
  await btn('Details').click();
  await label('Details').fill('A'.repeat(500));
  await expect(btn('Social post · Needs review')).toBeVisible();
  await btn('Download').click();
  await expect(btn('Download PNG')).toBeDisabled();
  console.log(await p.locator('.overview').innerText());
  await btn('Select ready pieces').click();
  await expect(btn('Download selected pieces')).toBeEnabled();
  await btn('Undo').click();
  await expect(btn('Social post · Ready')).toBeVisible();
  console.log(
    'Concurrent editing, completed download during generation, retry isolation, overflow and undo passed'
  );
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    await run(b);
    await run(b, true);
    await brochureRecovery(b);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

async function brochureRecovery(b) {
  const p = await b.newPage();
  const button = (name) => p.getByRole('button', { name, exact: true });
  const calls = [];
  const image = await p.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 300;
    return canvas.toDataURL().split(',')[1];
  });
  await p.route('**/api/marketing-generator/capabilities', (r) =>
    r.fulfill({
      json: {
        modelEnabled: false,
        imagesEnabled: true,
        imageProviders: ['Fooocus'],
      },
    })
  );
  await p.route('**/api/marketing-generator/artwork', (r) => {
    calls.push(r.request().postDataJSON().description);
    if (calls.length === 1)
      return r.fulfill({ status: 429, headers: { 'Retry-After': '1' } });

    return r.fulfill(
      calls.length === 5
        ? { status: 502 }
        : {
            body: Buffer.from(image, 'base64'),
            contentType: 'image/png',
            headers: { 'X-Image-Provider': 'Fooocus' },
          }
    );
  });
  await p.goto(process.env.STUDIO_URL || 'http://127.0.0.1:4213');
  await p.locator('.gallery img').last().waitFor();
  await p
    .locator('lib-checkbox')
    .getByText('Brochure', { exact: true })
    .click();
  await button('Continue').click();
  for (const [name, value] of Object.entries({
    'Business or event name': 'Pine Street Bikes',
    'What are you promoting?': 'Bicycle repair in town',
    'What should people do next?': 'Visit our shop',
    'Inside left · customer need': 'Flat tire?',
    'Inside right · next steps': 'Bring your bike.',
  }))
    await p.getByLabel(name, { exact: true }).fill(value);
  await p.getByLabel('Artwork', { exact: true }).selectOption('generate');
  await button('Create my design').click();
  await expect(button('Retry unfinished work')).toBeVisible({ timeout: 20000 });
  assert.equal(new Set(calls).size, 5);
  assert.equal(calls[1], calls[0]);
  await expect(
    p.getByText('Unfinished work · inside center', { exact: true })
  ).toBeVisible();
  await expect(
    p.getByText('Saved in this browser', { exact: true }).first()
  ).toBeVisible();
  await p.reload();
  await button('Retry unfinished work').click();
  await expect.poll(() => calls.length).toBe(7);
  assert.equal(calls[6], calls[4]);
  await expect(p.getByText(/Ready · Review wording/)).toBeVisible();
  console.log(
    'Brochure retained four images and retried only the failed panel after reload'
  );
  await p.close();
}
