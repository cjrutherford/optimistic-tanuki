import { signInAsOwner } from '../support/nav';
import {
  expect,
  installApiMocks,
  MODERATION_ONLY_ROLES,
  test,
} from './fixtures';

test.describe('Partial owner (mocked API)', () => {
  test('a moderation-only owner sees Home and Moderation, not commerce or directory pages', async ({
    page,
  }) => {
    await installApiMocks(page, { roles: MODERATION_ONLY_ROLES });
    await signInAsOwner(page, 'mod@example.test', 'irrelevant');

    const nav = page.getByRole('navigation', { name: 'Owner console' });
    await expect(nav.locator('a[href="/dashboard/home"]')).toBeVisible();
    await expect(nav.getByRole('button', { name: /Moderation/ })).toBeVisible();
    // Groups whose every page needs a permission this owner lacks disappear.
    await expect(nav.getByRole('button', { name: /People/ })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: /Directory/ })).toHaveCount(0);
    await expect(nav.locator('a[href="/dashboard/store/orders"]')).toHaveCount(
      0
    );
    await expect(nav.locator('a[href="/dashboard/users"]')).toHaveCount(0);
  });

  test('opening a page that needs a missing permission shows no-access naming it', async ({
    page,
  }) => {
    await installApiMocks(page, { roles: MODERATION_ONLY_ROLES });
    await signInAsOwner(page, 'mod@example.test', 'irrelevant');

    // Navigate inside the running app: a hard load would drop the session.
    await page.evaluate(() => {
      history.pushState({}, '', '/dashboard/store/orders');
      dispatchEvent(new PopStateEvent('popstate'));
    });

    await expect(page).toHaveURL(/\/no-access/);
    await expect(page.getByText('store.order.view')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /don't have access to Orders/i })
    ).toBeVisible();
  });
});
