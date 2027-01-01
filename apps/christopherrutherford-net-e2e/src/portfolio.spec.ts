import { expect, test } from '../../../e2e/playwright-hermetic';
import AxeBuilder from '@axe-core/playwright';

test('serves the public profile, social card and a real missing-page response', async ({
  request,
}) => {
  const home = await request.get('/');
  const html = await home.text();
  expect(home.status()).toBe(200);
  expect(html).toMatch(/<h1[^>]*>Christopher Rutherford<\/h1>/);
  expect(html).toContain(
    'https://christopherrutherford.net/assets/images/og-card.jpg'
  );
  expect(html).toContain('application/ld+json');
  const card = await request.get('/assets/images/og-card.jpg');
  expect(card.headers()['content-type']).toContain('image/jpeg');
  const missing = await request.get('/missing-portfolio-page');
  expect(missing.status()).toBe(404);
  const body = await missing.text();
  expect(body).toContain('noindex');
  expect(body).not.toContain('rel="canonical"');
});

test('downloads the public resume with revalidation', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const response = await request.get(
    '/assets/christopher-rutherford-resume.pdf'
  );
  expect(response.headers()['cache-control']).toContain('must-revalidate');
  expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
  const href = await page
    .locator('#experience .resume-link')
    .getAttribute('href');
  expect(href).toMatch(/resume\.pdf\?v=[a-f0-9]{8}$/);
  const download = page.waitForEvent('download');
  await page.locator('#experience .resume-link').click();
  const downloaded = await download;
  expect(await downloaded.failure()).toBeNull();
  expect(downloaded.suggestedFilename()).toBe(
    'christopher-rutherford-resume.pdf'
  );
});

for (const width of [375, 1280]) {
  test(
    'consulting inquiry is keyboard accessible and retry-safe at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      const requests: string[] = [];
      await page.route('**/api/contact', async (route) => {
        const req = route.request();
        requests.push(req.headers()['idempotency-key']);
        expect(req.postDataJSON()).toMatchObject({
          appScope: 'christopherrutherford-net',
          name: 'Sample Visitor',
          subject: '[Christopher Rutherford net] Consulting project',
        });
        await route.fulfill({
          json: { leadId: requests.length === 1 ? null : 'test-receipt' },
        });
      });
      await page.goto('/#work-together');
      const link = page.locator('.services-cta');
      await link.focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/#contact$/);
      const form = page.locator('app-contact');
      await expect(form).toBeFocused();
      const send = form.getByRole('button', {
        name: 'Send message',
        exact: true,
      });
      await send.press('Enter');
      const status = form.locator('.contact-status');
      await expect(status).toContainText('Enter a name');
      expect(requests).toHaveLength(0);
      await form.getByLabel('Name', { exact: true }).fill('Sample Visitor');
      await form
        .getByLabel('Email Address', { exact: true })
        .fill('visitor@example.test');
      await form
        .getByRole('combobox', { name: 'Subject' })
        .selectOption({ label: 'Consulting project' });
      const message = form.getByLabel('Your Message');
      await message.fill('I need help automating an order form.');
      await send.press('Enter');
      await expect(status).toContainText('confirm receipt');
      await expect(message).toHaveValue(
        'I need help automating an order form.'
      );
      await send.press('Enter');
      await expect(status).toContainText('message was received');
      expect(requests).toHaveLength(2);
      expect(requests[0]).toMatch(/^[a-f0-9]{32}$/);
      expect(requests[1]).toBe(requests[0]);
    }
  );

  test(
    'keyboard menu, stable section focus and expanded catalog at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await page
        .getByRole('button', { name: 'Menu', exact: true })
        .press('Enter');
      await page
        .getByRole('button', { name: 'Consulting', exact: true })
        .press('Enter');
      await expect(page.locator('#work-together')).toBeFocused();
      await page.goto('/#platform');
      await expect(page.locator('#platform')).toHaveAttribute('open', '');
      const links = await page
        .locator('.portfolio-actions .primary')
        .evaluateAll((nodes) =>
          nodes.map((n) => (n as HTMLAnchorElement).href).sort()
        );
      expect(links).toEqual([
        'https://forgeofwill.com/',
        'https://optimistic-tanuki.com/',
        'https://towne-square.com/',
      ]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth
        )
      ).toBeLessThanOrEqual(0);
      const result = await new AxeBuilder({ page })
        .setLegacyMode()
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        result.violations.map((v) => [
          v.id,
          v.nodes.length,
          v.nodes[0].target,
          v.nodes[0].failureSummary,
        ])
      ).toEqual([]);
    }
  );
}

for (const width of [390, 1280]) {
  test(
    'project search, category and release evidence at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/#workshop');
      const list = page.locator('#workshop .directory li');
      await expect(list).toHaveCount(19);
      await expect(page.locator('body')).not.toContainText(
        /Chronicle Forge|Inheritance of Stars/i
      );
      await expect(page.locator('a[href*="chronicle-forge"]')).toHaveCount(0);
      await expect(
        list.filter({ hasText: 'Something in the Static' })
      ).toHaveCount(1);
      const notes = page.getByText('Engineering notes', { exact: true });
      await expect(notes).toHaveCount(9);
      await expect(page.locator('.case-study-details[open]')).toHaveCount(0);
      const first = page.locator('.case-study-details').first();
      await notes.first().click();
      await expect(first.locator('p').first()).toBeVisible();
      await notes.first().press('Enter');
      await expect(first.locator('p').first()).toBeHidden();
      const captures = page.locator('.case-study-figure img');
      await expect(captures).toHaveCount(9);
      for (const name of [
        'Optimistic Tanuki',
        'Homestead',
        'Something in the Static',
      ]) {
        await expect(
          page
            .locator('.case-study-card')
            .filter({ has: page.getByRole('heading', { name, exact: true }) })
            .locator('figure img')
        ).toHaveCount(1);
      }
      expect(
        await captures.evaluateAll((images) =>
          Promise.all(
            images.map(async (image) => {
              const img = image as HTMLImageElement;
              img.loading = 'eager';
              await img.decode();
              return img.naturalWidth >= 1280;
            })
          )
        )
      ).toEqual(Array(9).fill(true));
      const search = page.getByLabel('Search projects', { exact: true });
      await search.fill('Forge of Will');
      await expect(list).toContainText(['Forge of Will']);
      await search.fill('flUTTer');
      await expect(list).toHaveCount(1);
      await expect(list).toContainText(['Quick-RTS']);
      await page
        .getByLabel('Category', { exact: true })
        .selectOption({ label: 'Media' });
      await expect(page.getByText('No matching projects')).toBeVisible();
      await search.fill('');
      await expect(list.filter({ hasText: 'Jellyfin' }).first()).toBeVisible();
      await expect(page.locator('.recent a')).toHaveCount(4);
      await expect(
        page
          .locator('.directory li')
          .filter({ hasText: 'Private project' })
          .locator('a')
      ).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(width);
    }
  );
}
