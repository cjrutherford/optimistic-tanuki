import { test } from '@playwright/test';
import { auditLayout } from './audit-layout';
for (const route of ['/', '/login', '/register']) {
  test('release layout and accessibility ' + route, async ({ page }) => {
    test.setTimeout(90000);
    await auditLayout(page, route);
  });
}
