import { expect, type Page } from '@playwright/test';

export async function verifyDonationReceipt(page: Page) {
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
}
