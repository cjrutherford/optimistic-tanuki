import { expect, test, type Page } from '@playwright/test';

// Start on a public document so SSR never needs a real session cookie.
async function openMessages(page: Page) {
  await page.goto('/login');
  await page.locator('otui-app-bar button').first().click();
  await page.getByRole('button', { name: 'Messages', exact: true }).click();
  await expect(page.getByText('Your conversations')).toBeVisible();
}

test.describe('Private message navigation', () => {
  test.beforeEach(async ({ context }) => {
    let active = true;
    const peer = {
      id: 'peer',
      userId: 'recipient',
      profileName: 'Synthetic Peer',
      appScope: 'local-hub',
    };
    await context.route('**/api/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/authentication/logout') active = false;
      if (path === '/api/authentication/session') {
        return active
          ? route.fulfill({
              json: {
                data: {
                  userId: 'actor',
                  profileId: 'me',
                  name: 'Synthetic Actor',
                },
              },
            })
          : route.fulfill({ status: 401, json: {} });
      }
      if (path === '/api/profile/discover')
        return route.fulfill({ json: [peer] });
      if (path === '/api/profile/by-id/peer')
        return route.fulfill({ json: peer });
      return route.fulfill({ json: [] });
    });
  });

  for (const width of [320, 1280]) {
    test(
      'browser Back restores only the originating search at ' + width,
      async ({ page }) => {
        await page.setViewportSize({ width, height: 568 });
        await openMessages(page);
        await page.getByRole('link', { name: 'New Message' }).click();
        const search = page.getByPlaceholder('Search for people...');
        await search.fill('thetic Pee');
        const view = page.getByRole('button', { name: 'View profile' });
        await view.click();
        await expect(
          page.getByRole('heading', { name: 'Synthetic Peer' })
        ).toBeVisible();
        expect(
          await page.evaluate(() =>
            JSON.stringify([
              location.href,
              history.state,
              localStorage,
              sessionStorage,
            ])
          )
        ).not.toContain('thetic Pee');
        await page.goBack();
        await expect(search).toHaveValue('thetic Pee');
        await expect(view).toBeVisible();
        await page.goForward();
        await expect(
          page.getByRole('heading', { name: 'Synthetic Peer' })
        ).toBeVisible();
        await page.goBack();
        await expect(search).toHaveValue('');
      }
    );
  }

  test('session reset discards the search but leaves a public profile open', async ({
    page,
  }) => {
    await openMessages(page);
    await page.getByRole('link', { name: 'New Message' }).click();
    const search = page.getByPlaceholder('Search for people...');
    await search.fill('Synthetic');
    await page.getByRole('button', { name: 'View profile' }).click();
    await expect(
      page.getByRole('heading', { name: 'Synthetic Peer' })
    ).toBeVisible();
    await page.evaluate(() =>
      window.dispatchEvent(new Event('ot:session-reset'))
    );
    await expect(page).toHaveURL(/\/profile\/peer$/);
    await page.goBack();
    await expect(search).toHaveValue('');
  });

  test('logout in a second tab exits Messages and Back cannot reopen the search', async ({
    page,
    context,
  }) => {
    await openMessages(page);
    await page.getByRole('link', { name: 'New Message' }).click();
    await page.getByPlaceholder('Search for people...').fill('Synthetic');
    await page.locator('.back-btn').click();
    await expect(page.getByText('Your conversations')).toBeVisible();
    const other = await context.newPage();
    await openMessages(other);
    await other.locator('otui-app-bar button').first().click();
    await other.getByRole('button', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fmessages/);
    await page.goBack();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('app-new-message, app-messages')).toHaveCount(0);
  });
});
