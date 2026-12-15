import { expect, test, type Page } from '@playwright/test';

async function openTestDonations(page: Page) {
  await page.route('**/api/store/checkout/available', (route) =>
    route.fulfill({ json: { enabled: true } })
  );
  await page.goto('/donations');
  await expect(page.getByText('Test donation', { exact: true })).toBeVisible();
  return {
    amount: page.locator('store-donations input'),
    review: page.getByRole('button', { name: 'Review test donation' }),
  };
}

test('availability errors leave donations closed', async ({ page }) => {
  await page.route('**/api/store/checkout/available', (route) =>
    route.fulfill({ status: 503 })
  );
  const checked = page.waitForResponse('**/api/store/checkout/available');
  await page.goto('/donations');
  expect((await checked).status()).toBe(503);
  await expect(page.getByText('Donations are unavailable')).toBeVisible();
  await expect(page.locator('store-donations input')).toHaveCount(0);
});

for (const value of ['0', '0.49', '-1', '1.234', '1e2', '1000000']) {
  test('rejects invalid USD donation ' + value, async ({ page }) => {
    const { amount, review } = await openTestDonations(page);
    await amount.fill('10');
    await expect(review).toBeEnabled();
    await amount.fill(value);
    await expect(review).toBeDisabled();
  });
}

test('the minimum USD amount can be reviewed without submitting payment', async ({
  page,
}) => {
  const { amount, review } = await openTestDonations(page);
  const submitted: string[] = [];
  await page.route('**/api/store/checkout', (route) => {
    submitted.push(route.request().method());
    return route.abort();
  });
  await expect(page.getByText('Amount in USD (minimum $0.50)')).toBeVisible();
  await amount.fill('0.50');
  await review.click();
  await expect(page.getByText('Test donation · $0.50')).toBeVisible();
  expect(submitted).toEqual([]);
});

test('a checkout failure keeps the donation available for safe retry', async ({
  page,
}) => {
  const { amount, review } = await openTestDonations(page);
  const ids: string[] = [];
  await page.route('**/api/store/checkout', (route) => {
    ids.push(route.request().postDataJSON().requestId);
    return route.fulfill({ status: 503 });
  });
  await amount.fill('25');
  await review.click();
  const submit = page.getByRole('button', {
    name: 'Continue to Stripe test checkout',
  });
  await submit.click();
  await expect(page.getByText('Checkout needs attention')).toBeVisible();
  await submit.click();
  await expect.poll(() => ids.length).toBe(2);
  expect(ids[0]).toBeTruthy();
  expect(ids[1]).toBe(ids[0]);
});
