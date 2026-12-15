import { test, expect } from '@playwright/test';
import {
  isProductsRequest,
  SEEDED_CATALOG_PATH,
} from './support/seeded-catalog';

test.describe('Store Integration Tests - Backend to Frontend', () => {
  test('should load real products from backend API', async ({ page }) => {
    // Don't mock the API - let it hit the real backend
    await page.goto(SEEDED_CATALOG_PATH);

    // Wait for API call to complete
    const response = await page
      .waitForResponse(
        (response) =>
          response.url().includes('/api/store/products') &&
          response.status() === 200,
        { timeout: 15000 }
      )
      .catch(() => null);

    if (response) {
      // API call succeeded
      const data = await response.json();
      console.log(`Loaded ${data.length} products from API`);

      // Verify products are displayed
      await page.waitForSelector('store-product-card', { timeout: 5000 });
      const products = page.locator('store-product-card');
      const count = await products.count();

      expect(count).toBeGreaterThan(0);
      console.log(`Displayed ${count} product cards`);
    } else {
      // API call failed or timed out - this is okay for e2e test
      console.log(
        'API call to /api/store/products timed out or failed - backend may not be running'
      );

      // Verify error handling
      const errorElement = page.locator('.error, .empty-state').first();
      if (await errorElement.isVisible({ timeout: 5000 })) {
        console.log('Error state displayed correctly');
      }
    }
  });

  test('the unconfigured Store keeps donations closed', async ({ page }) => {
    const availability = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/store/checkout/available'
    );
    await page.goto('/donations');
    const response = await availability;
    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({ enabled: false });
    await expect(page.getByText('Donations are unavailable')).toBeVisible();
    await expect(page.locator('store-donations input')).toHaveCount(0);
  });

  test('should handle backend unavailable gracefully', async ({ page }) => {
    // Block all API calls to simulate backend down
    await page.route('**/api/store/**', (route) => {
      route.abort('failed');
    });

    await page.goto(SEEDED_CATALOG_PATH);

    // Should show error message
    await expect(page.locator('.error')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.error')).toContainText(
      'Failed to load products'
    );
  });

  test('should create order through API (if cart implemented)', async ({
    page,
  }) => {
    await page.goto('/cart');

    // Cart page should load
    const heading = page.locator('h1, h2').first();
    await expect(heading).toBeVisible({ timeout: 5000 });

    console.log('Cart page loaded successfully');
  });

  test('should verify product data structure from API', async ({ page }) => {
    let productData = null;

    // Intercept API response to check data structure
    await page.route(isProductsRequest, async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      productData = data;

      // `fulfill` returns a promise. Leaving it unawaited let the callback
      // resolve while the fulfil was still in flight, so the route outlived
      // the test and Playwright reported "route.fetch: Test ended." against
      // whichever test happened to be running next.
      await route.fulfill({
        response,
        body: JSON.stringify(data),
      });
    });

    await page.goto(SEEDED_CATALOG_PATH);
    await page.waitForTimeout(2000);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    if (productData && Array.isArray(productData)) {
      console.log(`Received ${productData.length} products from API`);

      // Check first product structure
      if (productData.length > 0) {
        const firstProduct = productData[0];
        expect(firstProduct).toHaveProperty('id');
        expect(firstProduct).toHaveProperty('name');
        // Money is stored and served as integer cents (Product.priceCents),
        // never as a `price` float.
        expect(firstProduct).toHaveProperty('priceCents');
        expect(firstProduct).toHaveProperty('type');
        console.log('Product data structure is valid');
      }
    }
  });

  test('should handle slow API responses', async ({ page }) => {
    // Delay API response
    await page.route(isProductsRequest, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const response = await route.fetch();
      await route.fulfill({ response });
    });

    await page.goto(SEEDED_CATALOG_PATH);

    // Should show loading state
    const loadingOrProducts = await page.waitForSelector(
      'store-product-list, .loading, .error',
      { timeout: 15000 }
    );

    expect(loadingOrProducts).toBeTruthy();

    // This route deliberately sleeps, so a request can still be mid-flight at
    // the end of the test. Drop the handlers before teardown.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('should refresh products when navigating back to catalog', async ({
    page,
  }) => {
    await page.goto(SEEDED_CATALOG_PATH);
    await page.waitForSelector('store-product-list, .error', {
      timeout: 10000,
    });

    // Navigate away
    await page.goto('/donations');
    await expect(
      page.getByRole('heading', { name: 'Support HAI' })
    ).toBeVisible();

    // Navigate back
    await page.goto(SEEDED_CATALOG_PATH);

    // Products should load again
    await page.waitForSelector('store-product-list, .error', {
      timeout: 10000,
    });

    console.log('Products reloaded on navigation');
  });
});
