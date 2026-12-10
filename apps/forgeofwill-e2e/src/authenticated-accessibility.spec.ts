import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { registerAndSignIn } from './forge-account.fixture';

test('keeps the authenticated project page accessible at desktop and mobile widths', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const projectTitle = `Accessible planning ${Date.now()}`;
  await registerAndSignIn(
    page,
    `forge-accessibility-${Date.now()}@example.test`,
    'Password123!'
  );
  const headers = {
    Origin: new URL(page.url()).origin,
    'x-ot-appscope': 'forgeofwill',
  };
  const created = await page.request.post('/api/project-planning/projects', {
    headers,
    data: {
      name: projectTitle,
      description:
        'A synthetic project for authenticated accessibility acceptance.',
      members: [],
      startDate: new Date().toISOString(),
      status: 'PLANNING',
    },
  });
  expect(created.ok()).toBe(true);
  const project = await created.json();
  try {
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/projects?project=${project.id}`);
      await expect(
        page.getByRole('heading', { name: `Project Overview: ${projectTitle}` })
      ).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth
          )
        )
        .toBe(true);
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      await test.info().attach(`authenticated-accessibility-${width}`, {
        contentType: 'application/json',
        body: JSON.stringify({
          projectTitle,
          width,
          violations: result.violations,
        }),
      });
      expect(result.violations, `Authenticated page at ${width}px`).toEqual([]);
    }
  } finally {
    const removed = await page.request.delete(
      `/api/project-planning/projects/${project.id}`,
      { headers }
    );
    expect(removed.ok()).toBe(true);
  }
});
