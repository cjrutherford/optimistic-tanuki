import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
export async function auditLayout(page: Page, route: string) {
  await page.goto(route);
  await expect(page.locator('h1, h2').first()).toBeVisible();
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page).toHaveURL((url) => url.pathname === route);
  // Sample the final page colors after entrance fades, without waiting for ambient motion.
  await page.evaluate(async () => {
    const animations = document
      .getAnimations()
      .filter((a) => Number(a.effect?.getComputedTiming().endTime) < 1500);
    await Promise.allSettled(animations.map((a) => a.finished));
  });
  for (const width of [375, 768, 1024, 1280, 1536]) {
    await page.setViewportSize({ width, height: 850 });
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(true))
          )
        )
    );
    const doc = await page.evaluate(() => document.documentElement.scrollWidth);
    if (doc > width + 1)
      console.log(
        'OVER',
        route,
        width,
        doc,
        await page.evaluate(() =>
          [...document.querySelectorAll('*')]
            .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
            .slice(0, 8)
            .map((el) => el.tagName + '.' + el.className)
            .join(',')
        )
      );
    expect.soft(doc).toBeLessThanOrEqual(width + 1);
    if (width === 375 || width === 1280) {
      const result = await new AxeBuilder({ page }).analyze();
      const violations = result.violations.map((v) => [
        v.id,
        v.impact,
        v.nodes.length,
        v.nodes.map((n) => n.target.join(' ')).join('|'),
        v.nodes[0].failureSummary?.slice(0, 185),
      ]);
      console.log('AXE', route, width, JSON.stringify(violations));
      expect
        .soft(
          violations.filter((v) =>
            ['serious', 'critical'].includes(String(v[1]))
          )
        )
        .toEqual([]);
    }
  }
  await page.keyboard.press('Tab');
  expect(
    await page.evaluate(() => document.activeElement !== document.body)
  ).toBe(true);
}
