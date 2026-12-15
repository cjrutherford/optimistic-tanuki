import { signInThroughForm } from '../support/nav';
import { expect, installApiMocks, test } from './fixtures';

test.describe('Owner console deny paths (mocked API)', () => {
  test('a signed-in account with no owner role lands on no access', async ({
    page,
  }) => {
    await installApiMocks(page, { roles: [] });
    await signInThroughForm(page, 'plain@example.test', 'irrelevant');
    await expect(page).toHaveURL(/\/no-access/);
    await expect(
      page.getByRole('heading', { name: /don't have access/i })
    ).toBeVisible();
  });

  test('an anonymous visitor is sent from the dashboard to login', async ({
    page,
  }) => {
    await installApiMocks(page);
    await page.goto('/dashboard/home');
    await expect(page).toHaveURL(/\/login/);
  });
});

test('missing grants block the console until a fresh lookup succeeds', async ({
  page,
}) => {
  await installApiMocks(page);
  await page.route(
    '**/api/permissions/user-roles/**',
    (route) =>
      route.fulfill({
        json: [{ role: { name: 'owner_console_owner' } }],
      }),
    { times: 1 }
  );
  await signInThroughForm(page, 'owner@example.test', 'irrelevant');
  await expect(page).toHaveURL(/\/no-access\?retry=1/);
  await expect(
    page.getByRole('navigation', { name: 'Owner console' })
  ).toHaveCount(0);
  await page.getByRole('link', { name: 'Retry access check' }).click();
  await expect(
    page.getByRole('navigation', { name: 'Owner console' })
  ).toBeVisible();
});
