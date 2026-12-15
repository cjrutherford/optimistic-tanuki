// Run after building hai. The gateway and mail provider receive no traffic.
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { default: AxeBuilder } = require('@axe-core/playwright');
async function run() {
  process.env.GATEWAY_URL = 'http://127.0.0.1:1';
  const { reqHandler } = await import('../../dist/apps/hai/server/server.mjs');
  const app = http.createServer(reqHandler);
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  const url = 'http://127.0.0.1:' + app.address().port;
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [390, 1440]) {
      const p = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: 'reduce',
      });
      p.setDefaultTimeout(8000);
      const sent = [];
      const keys = [];
      const analytics = [];
      if (width === 390)
        await p.addInitScript(() =>
          Object.defineProperty(navigator, 'globalPrivacyControl', {
            value: true,
          })
        );
      const errors = [];
      p.on('pageerror', (err) => errors.push(err.message.slice(0, 130)));
      let respond = async (r) => r.fulfill({ status: 503 });
      await p.route('**/*', async (r) => {
        const dest = new URL(r.request().url());
        if (dest.origin !== url) return r.abort();
        if (dest.pathname === '/api/contact') {
          keys.push(r.request().headers()['idempotency-key']);
          sent.push(r.request().postDataJSON());
          return respond(r);
        }
        if (dest.pathname === '/api/analytics/events')
          analytics.push(r.request().postDataJSON());
        if (dest.pathname.startsWith('/api/')) return r.fulfill({ json: [] });
        return r.continue();
      });
      async function audit(name) {
        const overflow = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth
        );
        const a = await new AxeBuilder({ page: p })
          .setLegacyMode()
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        console.log(
          width,
          name,
          'overflow',
          overflow,
          'axe',
          a.violations
            .map((v) => [v.id, v.nodes.length, v.nodes[0].target])
            .slice(0, 5)
        );
        assert(overflow <= 0);
        assert.equal(a.violations.length, 0);
      }
      async function activate(link) {
        await link.waitFor();
        await link.focus();
        await p.keyboard.press('Enter');
      }
      await p.goto(url + '/?utm_source=flyer');
      await p.locator('.hero-actions a[href="/contact"]').first().waitFor();
      await audit('home');
      await activate(p.locator('#pathways a[href="/custom-software"]'));
      const question = p.getByRole('link', {
        name: 'Ask about automating a task',
      });
      await question.waitFor();
      await audit('custom software');
      await activate(question);
      const form = p.locator('lib-contact-form');
      const send = form.getByRole('button', {
        name: 'Send Message',
        exact: true,
      });
      await send.waitFor();
      await audit('contact');
      const subject = form.getByRole('combobox', {
        name: 'Subject',
        exact: true,
      });
      await subject.waitFor();
      assert.equal(await subject.inputValue(), 'custom-portal');
      assert.equal(
        await p.locator('.contact-status').getAttribute('role'),
        'status'
      );
      await activate(send);
      await p
        .locator('.contact-status')
        .filter({ hasText: 'Enter a name' })
        .waitFor();
      assert.equal(sent.length, 0);
      await form.getByLabel('Name', { exact: true }).fill('Ada Example');
      await form
        .getByLabel('Email Address', { exact: true })
        .fill('ada@example.invalid');
      await form
        .getByLabel('Your Message', { exact: true })
        .fill('Please review a workflow.');
      await send.click();
      await p
        .locator('.contact-status')
        .filter({ hasText: 'Unable to submit' })
        .waitFor();
      assert.equal(
        await form.getByLabel('Your Message', { exact: true }).inputValue(),
        'Please review a workflow.'
      );
      let release;
      const held = new Promise((resolve) => (release = resolve));
      respond = async (r) => {
        await held;
        await r.fulfill({ json: { leadId: 'example-id' } });
      };
      const before = sent.length;
      await send.click();
      await form.getByRole('button', { name: 'Sending…' }).waitFor();
      const sending = form.getByRole('button', { name: 'Sending…' });
      await sending.evaluate((el) => el.click());
      await p.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r))
          )
      );
      release();
      await p
        .locator('.contact-status')
        .filter({ hasText: 'Message received' })
        .waitFor();
      assert.equal(sent.length - before, 1);
      assert.equal(sent.at(-1).appScope, 'hai');
      assert.equal(sent.at(-1).subject, 'custom-portal');
      assert.equal(
        sent.at(-1).sourcePage,
        width === 390 ? '/contact' : '/contact?utm_source=flyer'
      );
      assert.match(keys[0], /^[a-f0-9]{32}$/);
      assert.equal(keys[0], keys[1]);
      await p.goto(url + '/cost-comparison');
      await p.locator('#roiHardware').fill('1000');
      await p.locator('#roiSetup').fill('10');
      await p.locator('#roiSpend').fill('200');
      const compare = p.getByRole('button', {
        name: 'Send this comparison with my question',
      });
      await compare.waitFor();
      await audit('calculator');
      await activate(compare);
      await subject.waitFor();
      assert.equal(await subject.inputValue(), 'infrastructure');
      const message = form.getByLabel('Your Message', { exact: true });
      const prefill = await message.inputValue();
      assert(
        prefill.includes('$1,750') && prefill.includes('$12,000'),
        prefill
      );
      assert.equal(sent.length, 2);
      await p.goBack();
      await p.locator('#roiHardware').waitFor();
      await activate(p.locator('a[href="/private-cloud/assessment"]').first());
      await p.locator('.assessment-form').waitFor();
      await activate(p.locator('.assessment-form button[type=submit]'));
      await p.locator('.error-summary:focus').waitFor();
      await p.locator('#assessment-audience-home').check();
      await p.locator('#assessment-name').fill('Ada Example');
      await p.locator('#assessment-email').fill('ada@example.invalid');
      await p.locator('#assessment-people').selectOption({ index: 1 });
      await p.locator('[id^=assessment-storage-][type=radio]').first().check();
      await audit('assessment');
      const assessmentSend = p.locator('.assessment-form button[type=submit]');
      respond = (r) => r.fulfill({ json: { leadId: null } });
      await assessmentSend.click();
      await p.locator('.result.failure:focus').waitFor();
      assert.equal(
        await p.locator('#assessment-name').inputValue(),
        'Ada Example'
      );
      respond = (r) => r.fulfill({ json: { leadId: 'assessment-id' } });
      await assessmentSend.click();
      await p.locator('#assessment-sent:focus').waitFor();
      assert.equal(keys[2], keys[3]);
      assert.notEqual(keys[0], keys[2]);
      assert.equal(
        sent.at(-1).sourcePage,
        width === 390
          ? '/private-cloud/assessment'
          : '/private-cloud/assessment?utm_source=flyer'
      );
      if (width === 390) assert.equal(analytics.length, 0);
      else assert(analytics.some((e) => e.utmSource === 'flyer'));
      assert.equal(
        await p.evaluate(() => sessionStorage.getItem('hai.campaign') === null),
        width === 390
      );
      await activate(
        p
          .locator('a[href="/private-cloud"]')
          .filter({ hasText: 'Back to private cloud' })
      );
      await p.waitForURL(url + '/private-cloud');
      await p.locator('a[href="/private-cloud/assessment"]').first().waitFor();
      await audit('private cloud');
      assert.equal(sent.at(-1).subject, 'Private cloud assessment (home)');
      assert.equal(sent.at(-1).appScope, 'hai');
      assert.deepEqual(errors, []);
      console.log(
        width,
        'Blank blocked, one in-flight post, failure recovery, null receipt and assessment retry passed'
      );
      await p.close();
    }
  } finally {
    await browser.close();
    app.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
