// Walk fresh profiles through a real brief and read exported HTML as a customer.
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const scenarios = [
  [
    'Pine Street Bikes',
    'Bike repair',
    'Same-day bicycle repairs',
    'Flat tire repairs and brake adjustments',
    'Walk-ins welcome until 5 pm',
    'Call 555-0142 to book a repair',
    'People who cycle to work',
    'Tifton',
    'tel:5550142',
  ],
  [
    'Friends of Cedar Park',
    'Community event',
    'Saturday park cleanup',
    'Gloves and trash bags provided',
    'Meet by the gate at 9 am',
    'Email us to volunteer',
    'Neighbors',
    'Nashville',
    'mailto:volunteer@example.org',
  ],
  [
    'Field Notes',
    'Software',
    'A journal for field research',
    'Searchable entries',
    'Works offline',
    'Start a journal',
    'Field researchers',
    '',
    'https://example.org/journal',
  ],
];
async function test(browser, base, width, row) {
  const [
    name,
    category,
    summary,
    features,
    differentiators,
    primaryGoal,
    customers,
    location,
    destination,
  ] = row;
  const p = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 900 },
  });
  p.setDefaultTimeout(6000);
  const click = (name) =>
    p.getByRole('button', { name, exact: true }).first().click();
  const fill = async (fields) => {
    for (const [k, v] of Object.entries(fields))
      await p
        .locator('[name="' + k + '"]')
        .last()
        .fill(v);
  };
  const y = (loc) =>
    loc
      .first()
      .evaluate((e) => Math.round(e.getBoundingClientRect().top + scrollY));
  const fits = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1
      )
    );
  await p.goto(base);
  await p.waitForSelector('app-root[ng-version]');
  await fits();
  const header = await p.locator('header').evaluate((e) => e.offsetHeight);
  const start = await y(
    p.getByRole('link', { name: 'Advanced campaign tools' })
  );
  await p.getByRole('link', { name: 'Advanced campaign tools' }).click();
  const entry = await y(p.locator('[name=name]'));
  await fill({
    name,
    category,
    summary,
    features,
    differentiators,
    primaryGoal,
  });
  await fits();
  await click('2. Audience');
  await fill({ customers, location, destination: 'javascript:invalid' });
  await p.locator('.steps button:disabled').last().waitFor();
  assert(await p.getByRole('button', { name: '5. Review' }).isDisabled());
  await fill({ destination });
  await fits();
  await click('3. Formats');
  for (const name of ['Email', 'Social'])
    await p
      .locator('.channel-toggle-grid')
      .getByRole('checkbox', { name })
      .check();
  const allFormats = name === 'Pine Street Bikes';
  if (allFormats) {
    const cards = p.locator('.deliverable-card');
    for (const card of await cards.all()) {
      if ((await card.getAttribute('aria-pressed')) !== 'true')
        await card.click();
    }
  }
  await click('5. Review');
  await click('Create drafts');
  await p.locator('.draft-preview').waitFor();
  await fits();
  const preview = p.locator('.template-preview img');
  await preview.waitFor();
  await fits();
  const fileBytes = async (name) => {
    const [file] = await Promise.all([
      p.waitForEvent('download', { timeout: 60000 }),
      click(name),
    ]);
    return readFile(await file.path());
  };
  const poster = await fileBytes('Download PNG');
  assert.equal(poster.readUInt32BE(16), 1275);
  assert.equal(poster.readUInt32BE(20), 1650);
  const { PDFDocument } = require('pdf-lib');
  const pdf = await PDFDocument.load(await fileBytes('Download PDF'));
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 612, height: 792 });
  assert(pdf.getPage(0).node.Annots()?.size() > 0);
  const art = await fileBytes('Artwork only');
  const {
    ZipReader,
    Uint8ArrayReader,
    TextWriter,
    Uint8ArrayWriter,
  } = require('@zip.js/zip.js');
  const shared = width === 390;
  if (shared)
    await p
      .getByText('Use the current picture across this download', {
        exact: true,
      })
      .click();
  const zip = new ZipReader(
    new Uint8ArrayReader(await fileBytes('Download campaign ZIP')),
    { useWebWorkers: false }
  );
  const entries = await zip.getEntries();
  assert.equal(entries.length, (shared ? 10 : 9) + (allFormats ? 10 : 0));
  const dimensions = [];
  const styles = new Set();
  const pageHashes = new Set();
  assert.equal(entries.filter((e) => e.filename.endsWith('.html')).length, 3);
  assert.equal(entries.filter((e) => e.filename.endsWith('.txt')).length, 3);
  for (const entry of entries) {
    if (entry.filename.endsWith('.png')) {
      const bytes = Buffer.from(await entry.getData(new Uint8ArrayWriter()));
      if (entry.filename === 'artwork.png') assert(bytes.equals(art));
      else {
        dimensions.push(bytes.readUInt32BE(16) + 'x' + bytes.readUInt32BE(20));
        pageHashes.add(
          require('node:crypto')
            .createHash('sha256')
            .update(bytes)
            .digest('hex')
        );
        if (entry.filename.includes('flyer')) assert(bytes.equals(poster));
      }
    } else if (entry.filename.endsWith('.eml')) {
      const email = await entry.getData(new TextWriter());
      assert(email.startsWith('X-Unsent: 1\r\nSubject: '));
      assert.equal(
        email.includes('Content-ID: <artwork@signal-foundry.local>'),
        shared
      );
      const parts = email
        .split('Content-Transfer-Encoding: base64\r\n\r\n')
        .slice(1);
      assert.equal(parts.length, shared ? 3 : 2);
      const [plain, html] = parts.map((part) =>
        Buffer.from(part.split('\r\n--')[0], 'base64').toString('utf8')
      );
      assert(plain.includes(primaryGoal) && html.includes(destination));
      assert.equal(html.includes('cid:artwork@signal-foundry.local'), shared);
    } else if (entry.filename.endsWith('.pdf')) {
      const doc = await PDFDocument.load(
        await entry.getData(new Uint8ArrayWriter())
      );
      assert.equal(
        doc.getPageCount(),
        /business-card|brochure/.test(entry.filename) ? 2 : 1
      );
      for (const page of doc.getPages()) assert(page.node.Annots()?.size() > 0);
    } else {
      const copy = await entry.getData(new TextWriter());
      assert(copy.includes(destination));
      if (entry.filename.endsWith('.html'))
        styles.add(copy.match(/<style>([\s\S]+?)<\/style>/)[1]);
      assert(!/prompt:|archetype:|imageBase64/i.test(copy));
      assert.equal(
        copy.includes('../artwork.png'),
        shared && entry.filename.endsWith('.html')
      );
    }
  }
  assert.equal(styles.size, 3);
  assert.equal(pageHashes.size, allFormats ? 7 : 1);
  if (allFormats)
    assert.deepEqual(
      dimensions.sort(),
      [
        '1275x1650',
        '1050x600',
        '1050x600',
        '1456x180',
        '1080x1080',
        '3300x2550',
        '3300x2550',
      ].sort()
    );
  await zip.close();
  await click('New illustration');
  await p.waitForFunction(
    () => document.querySelector('.template-preview img')?.complete
  );
  await preview.waitFor();
  assert(!(await fileBytes('Artwork only')).equals(art));
  const edit = await y(p.locator('.editor-grid [contenteditable=true]'));
  const download = await y(p.getByText('Download HTML', { exact: true }));
  await p.locator('details.advanced summary').first().click();
  const [file] = await Promise.all([
    p.waitForEvent('download'),
    click('Download JSON bundle'),
  ]);
  const bundle = JSON.parse(await readFile(await file.path(), 'utf8'));
  const html = bundle.files.filter((f) => f.type === 'text/html');
  assert.equal(html.length, allFormats ? 8 : 4);
  const outside = await browser.newPage({ viewport: { width, height: 900 } });
  const layouts = new Set();
  for (const f of html) {
    await outside.setContent(f.content);
    layouts.add(await outside.locator('style').first().textContent());
    assert(
      await outside.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1
      ),
      f.path
    );
    const text = await outside.locator('body').innerText();
    assert(
      text.includes(primaryGoal) &&
        text.includes(summary) &&
        text.includes(differentiators),
      text
    );
    assert(!location || text.includes(location), text);
    assert(text.toLowerCase().includes(customers.toLowerCase()), text);
    assert.doesNotMatch(
      text,
      /book a planning call|archetype:|prompt:|operator clarity|custom product launch|for creators|no image included/i
    );
    assert.equal(
      await outside.locator('a.cta').first().getAttribute('href'),
      destination
    );
    if (width === 390 && name === 'Pine Street Bikes')
      console.log(f.path, text.replace(/\s+/g, ' ').slice(0, 220));
  }
  assert.equal(layouts.size, html.length);
  console.log(name, {
    width,
    header,
    start,
    entry,
    edit,
    download,
    files: html.length,
  });
  await outside.close();
  await p.close();
}
(async () => {
  process.env.SIGNAL_FOUNDRY_AI_ENABLED = 'false';
  const { reqHandler } = await import(
    '../../dist/apps/marketing-generator/server/server.mjs'
  );
  const server = require('node:http').createServer(reqHandler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [390, 1440])
      for (const row of scenarios)
        await test(b, 'http://127.0.0.1:' + server.address().port, width, row);
  } finally {
    await b.close();
    server.close();
    server.closeAllConnections();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
