import { test, expect } from '@playwright/test';
import { workspaceRoot } from '@nx/devkit';
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});
const catalog = '/catalog?catalogId=p02-fixture';
const name = 'Adjustable workshop desk with a deliberately long product name';
async function addDesk(page: import('@playwright/test').Page) {
  await page.goto(catalog);
  await page
    .locator('store-product-card')
    .filter({ hasText: name })
    .getByRole('button', { name: 'Add to Cart', exact: true })
    .click();
  await expect(page.locator('store-shopping-cart')).toContainText(name);
}

test('fresh cart is empty; a catalog selection survives reload and checkout is honest', async ({
  page,
  request,
}) => {
  await page.goto('/cart');
  await expect(
    page.getByText('Your cart is empty', { exact: true })
  ).toBeVisible();
  await addDesk(page);
  await page.reload();
  await expect(page.locator('store-shopping-cart')).toContainText(name);
  await page
    .getByRole('button', { name: 'Review checkout availability', exact: true })
    .click();
  await expect(
    page.getByText('Online purchases are not available yet', { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText(/No order has been placed and no payment has been taken/)
  ).toBeVisible();
  await expect(
    page
      .locator('store-shopping-cart')
      .getByRole('button', { name: /checkout|buy|pay/i })
  ).toHaveCount(0);
  const forbidden = await request.get('/api/acceptance/forbidden-requests');
  expect(await forbidden.json()).toEqual([]);
});

test('returns to the selected catalog after reviewing checkout', async ({
  page,
}) => {
  await addDesk(page);
  await page
    .getByRole('button', { name: 'Review checkout availability', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Back to catalog', exact: true })
    .click();
  await expect(page).toHaveURL(/catalogId=p02-fixture/);
  await expect(
    page.locator('store-product-card').filter({ hasText: name })
  ).toBeVisible();
});

test('cart fits the viewport and quantity/removal controls have usable names', async ({
  page,
}, info) => {
  await addDesk(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  const row = page.locator('.cart-item').filter({ hasText: name });
  const increase = row.getByRole('button', {
    name: `Increase quantity of ${name}`,
    exact: true,
  });
  await increase.focus();
  await page.keyboard.press('Enter');
  await expect(row.locator('.item-total')).toContainText('259.98');
  await row
    .getByRole('button', { name: `Decrease quantity of ${name}`, exact: true })
    .click();
  await expect(row.locator('.item-total')).toHaveText('$129.99');
  await expect(
    row.getByRole('button', {
      name: `Decrease quantity of ${name}`,
      exact: true,
    })
  ).toBeDisabled();
  for (const button of await row.getByRole('button').all()) {
    const bounds = await button.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(
      page.viewportSize()!.width
    );
  }
  await page.screenshot({
    path: `${workspaceRoot}/dist/.playwright/store-cart-${info.project.name}.png`,
    fullPage: true,
  });
  await row
    .getByRole('button', { name: `Remove ${name} from cart`, exact: true })
    .click();
  await expect(
    page.getByText('Your cart is empty', { exact: true })
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText('Your cart is empty', { exact: true })
  ).toBeVisible();
});

test('blocked cart storage keeps current-tab shopping usable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem,
      write = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'hai-store-cart-v1')
        throw new DOMException('Blocked', 'SecurityError');
      return read.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (key === 'hai-store-cart-v1')
        throw new DOMException('Blocked', 'SecurityError');
      return write.call(this, key, value);
    };
  });
  await addDesk(page);
  await expect(page.locator('store-shopping-cart')).toContainText(name);
  await page
    .getByRole('button', { name: 'Review checkout availability', exact: true })
    .click();
  await expect(
    page.getByText('Online purchases are not available yet', { exact: true })
  ).toBeVisible();
});

test('corrupt saved cart is discarded and unavailable products cannot be added', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem('hai-store-cart-v1', '{broken-json')
  );
  await page.goto('/cart');
  await expect(
    page.getByText('Your cart is empty', { exact: true })
  ).toBeVisible();
  await page.goto(catalog);
  const unavailable = page
    .locator('store-product-card')
    .filter({ hasText: 'Unavailable fixture product' });
  await expect(
    unavailable.getByRole('button', { name: 'Add to Cart', exact: true })
  ).toBeDisabled();
  await expect(
    page
      .locator('store-product-card')
      .filter({ hasText: name })
      .locator('.product-price')
  ).toHaveText('$129.99');
});

test('light theme keeps cart and checkout controls usable', async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'optimistic-tanuki-personality-theme',
      JSON.stringify({
        personalityId: 'playful',
        primaryColor: '#c2185b',
        mode: 'light',
        version: '1.0.0',
      })
    )
  );
  await addDesk(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.screenshot({
    path: `${workspaceRoot}/dist/.playwright/store-cart-${info.project.name}-light.png`,
    fullPage: true,
  });
  await page
    .getByRole('button', { name: 'Review checkout availability', exact: true })
    .click();
  await expect(
    page.getByText('Online purchases are not available yet', { exact: true })
  ).toBeVisible();
  await page.screenshot({
    path: `${workspaceRoot}/dist/.playwright/store-checkout-${info.project.name}-light.png`,
    fullPage: true,
  });
  await page
    .getByRole('button', { name: 'Back to catalog', exact: true })
    .click();
  await expect(page).toHaveURL(/catalogId=p02-fixture/);
});
