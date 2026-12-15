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

test('disabled donations cannot record or collect funds', async ({ page }) => {
  await page.goto('/donations');
  await expect(page.getByText('Donations are unavailable')).toBeVisible();
  await expect(page.locator('store-donations input')).toHaveCount(0);
});
test('test donation reviews cents and confirms only from a refreshed receipt', async ({
  page,
}) => {
  await page.route('**/api/store/checkout/available', (route) =>
    route.fulfill({ json: { enabled: true } })
  );
  const receipt = {
    id: 'example',
    kind: 'donation',
    amountCents: 1245,
    lines: [{ name: 'HAI donation', quantity: 1, unitPriceCents: 1245 }],
    status: 'open',
    entries: [],
  };
  await page.route('**/api/store/checkout', (route) => {
    const body = route.request().postDataJSON();
    expect(body.purchase).toEqual({ kind: 'donation', amountCents: 1245 });
    expect(body.requestId).toBeTruthy();
    return route.fulfill({ json: receipt });
  });
  await page.route('**/api/store/checkout/example/refresh', (route) =>
    route.fulfill({
      json: {
        ...receipt,
        status: 'paid',
        entries: [{ kind: 'payment', amountCents: 1245 }],
      },
    })
  );
  await page.goto('/donations');
  await page.locator('store-donations input').fill('12.45');
  await page.getByRole('button', { name: 'Review test donation' }).click();
  await page
    .getByRole('button', { name: 'Continue to Stripe test checkout' })
    .click();
  await expect(page.getByText('Payment unconfirmed')).toBeVisible();
  await page.reload();
  await expect(page.getByText('payment $12.45', { exact: true })).toBeVisible();
});

test('product retry keeps the request ID and cancellation preserves the cart', async ({
  page,
}) => {
  await page.route('**/api/store/checkout/available', (route) =>
    route.fulfill({ json: { enabled: true } })
  );
  const ids: string[] = [];
  const receipt = {
    id: 'cart-example',
    kind: 'product',
    amountCents: 12999,
    lines: [{ name, quantity: 1, unitPriceCents: 12999 }],
    status: 'open',
    entries: [],
  };
  await page.route('**/api/store/checkout', (route) => {
    const body = route.request().postDataJSON();
    expect(body.purchase.items).toEqual([
      { productId: 'p02-desk', quantity: 1, priceCents: 12999 },
    ]);
    ids.push(body.requestId);
    if (ids.length === 1) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: receipt });
  });
  await page.route('**/api/store/checkout/cart-example/cancel', (route) =>
    route.fulfill({ json: { ...receipt, status: 'cancelled' } })
  );
  await addDesk(page);
  await page
    .getByRole('button', { name: 'Review checkout availability' })
    .click();
  const start = page.getByRole('button', {
    name: 'Continue to Stripe test checkout',
  });
  await start.click();
  await expect(page.getByText('Checkout needs attention')).toBeVisible();
  await page.reload();
  await start.click();
  await page.getByRole('button', { name: 'Cancel reservation' }).click();
  await expect(page.getByText(/Test product · cancelled/)).toBeVisible();
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(ids[1]);
  await page.goto('/cart');
  await expect(page.locator('store-shopping-cart')).toContainText(name);
});

test('a paid booking shows the half-hour total before redirect', async ({
  page,
}) => {
  await page.route('**/api/store/checkout/available', (route) =>
    route.fulfill({ json: { enabled: true } })
  );
  await page.route('**/api/store/resources*', (route) =>
    route.fulfill({
      json: [
        {
          id: 'studio',
          name: 'Studio',
          hourlyRate: '25.00',
          type: 'room',
          isActive: true,
        },
      ],
    })
  );
  await page.route('**/api/store/appointments/user/me', (route) =>
    route.fulfill({ json: [] })
  );
  await page.goto('/bookings');
  await page.getByRole('button', { name: 'Review test booking' }).click();
  const form = page.locator('app-bookings form').first();
  await form.locator('input[type=text]').fill('Studio test');
  const times = form.locator('input[type=datetime-local]');
  await times.first().fill('2037-04-05T12:00');
  await times.last().fill('2037-04-05T12:30');
  await form.getByRole('button', { name: 'Review test booking' }).click();
  await expect(page.getByText(/Test booking · \$12.50/)).toBeVisible();
});
