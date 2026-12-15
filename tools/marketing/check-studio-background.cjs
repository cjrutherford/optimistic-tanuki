// Separate browser profile, no live providers. Hold the finished campaign until the tab reopens.
const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const ctx = await browser.newContext();
    let key,
      submitted = 0,
      finished = false,
      removed = false;
    const results = [];
    let p = await ctx.newPage();
    const image = Buffer.from(
      await p.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 640;
        c.height = 400;
        return c.toDataURL().split(',')[1];
      }),
      'base64'
    );
    await ctx.route('**/api/marketing-generator/**', async (r) => {
      const req = r.request(),
        url = new URL(req.url());
      if (url.pathname.endsWith('/capabilities'))
        return r.fulfill({
          json: {
            campaignQueue: true,
            visionReview: true,
            modelEnabled: true,
            imagesEnabled: true,
            imageProviders: ['Fooocus'],
          },
        });
      if (!url.pathname.endsWith('/jobs')) return r.fulfill({ status: 503 });
      const token = req.headers()['x-campaign-key'];
      if (req.method() === 'POST') {
        submitted++;
        key = token;
        const input = req.postDataJSON();
        assert.equal(input.reviewImages, true);
        assert.equal(input.pieces.length, 7);
        for (const piece of input.pieces) {
          assert(piece.copy.request.includeAiPolish);
          const copy = piece.copy.concept;
          copy.headline = 'Web applications';
          copy.brochureCopy = {
            insideLeft: 'Repeated typing?',
            insideCenter: 'Connect your tools.',
            insideRight: 'Bring a sample order.',
          };
          for (const output of copy.channelOutputs)
            for (const b of output.blocks)
              b.value =
                b.role === 'subject'
                  ? 'Where do you enter orders?'
                  : 'Connect your tools.';
          for (const item of copy.materialOutputs)
            for (const surface of item.surfaces)
              for (const b of surface.textBlocks)
                b.value = 'Build custom applications.';
          results.push({ format: piece.format, task: 'copy', copy });
          for (const { slot, prompt } of piece.images)
            results.push({
              format: piece.format,
              task: slot,
              prompt,
              provider: 'Fooocus',
            });
        }
        return r.fulfill({ status: 202 });
      }
      assert.equal(token, key);
      if (req.method() === 'DELETE') {
        removed = true;
        return r.fulfill({ status: 204 });
      }
      if (url.searchParams.has('image'))
        return r.fulfill({ contentType: 'image/png', body: image });
      return r.fulfill({
        json: {
          finished,
          status: 'Inspecting campaign images',
          direction: {
            concept: 'One order',
            message: 'Connect your apps',
            visual: 'Matching screens',
          },
          notes: ['Image review passed'],
          results: finished ? results : [],
        },
      });
    });
    const open = async () => {
      await p.goto(process.env.STUDIO_URL || 'http://127.0.0.1:4213');
    };
    const button = (name) => p.getByRole('button', { name, exact: true });
    const toggle = (name) =>
      p.locator('lib-checkbox').getByText(name, { exact: true }).click();
    await open();
    await p.locator('.gallery img').last().waitFor();
    for (const name of [
      'Flyer',
      'Business card',
      'Brochure',
      'Social post',
      'Digital ad',
      'Email',
      'Poster',
    ])
      await toggle(name);
    await button('Continue').click();
    for (const [name, value] of Object.entries({
      'Business or event name': 'Test Studio',
      'What are you promoting?': 'Custom web apps',
      'What should people do next?': 'Call us',
      'Inside left · customer need': 'Type an order twice?',
      'Inside right · next steps': 'Bring a sample order.',
      'Contact name': 'Sam',
      Phone: '555-0142',
      Website: 'https://example.org',
      Preheader: 'Working together',
      'Sender and mailing address': 'Test Studio, 1 Main Street',
      'Unsubscribe URL': 'https://example.org/remove',
      'Email action link': 'https://example.org/meet',
    }))
      await p.getByLabel(name, { exact: true }).fill(value);
    await toggle('Write copy with AI using my brief and contact details');
    await p.getByLabel('Artwork', { exact: true }).selectOption('generate');
    await toggle(
      'Review generated images with the vision model and retry weak images once'
    );
    await button('Create campaign').click();
    await p.getByText('Inspecting campaign images', { exact: true }).waitFor();
    await button('Stop waiting').click();
    await button('Reconnect to campaign').waitFor();
    assert.equal(removed, false);
    await p.close();
    finished = true;
    p = await ctx.newPage();
    await open();
    await expect.poll(() => removed, { timeout: 20000 }).toBe(true);
    assert.equal(submitted, 1);
    assert.equal(results.length, 18);
    const row = await p.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open('signal-foundry-studio');
          open.onsuccess = () => {
            const get = open.result
              .transaction('projects')
              .objectStore('projects')
              .getAll();
            get.onsuccess = () => resolve(get.result[0]);
          };
        })
    );
    assert(!row.jobKey);
    assert(row.pieces.every((v) => v.photo && v.written && !v.pending));
    assert.equal(Object.keys(row.pieces[2].panelPhotos).length, 4);
    assert.equal(row.review.direction.concept, 'One order');
    assert.equal(row.review.images.length, 11);
    console.log(
      'Collected seven drafts and eleven images across tab closure. One submission, saved before removal.'
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
