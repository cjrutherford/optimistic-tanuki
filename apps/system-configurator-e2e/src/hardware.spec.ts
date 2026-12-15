import { test, expect } from '@playwright/test';

const mockChassis = [
  {
    id: 'xs-cloud',
    type: 'XS',
    useCase: 'cloud',
    name: 'HAI XS Cloud Node',
    description:
      'Raspberry Pi 5 cloud edge node with compact enclosure and low-power deployment profile.',
    basePrice: 16,
    specifications: {
      formFactor: 'Raspberry Pi 5 enclosure',
      maxPower: '27W USB-C PD',
      noiseLevel: 'Passive or near-silent',
      dimensions: 'Pi-class compact',
    },
    isActive: true,
  },
  {
    id: 's-cloud',
    type: 'S',
    useCase: 'cloud',
    name: 'HAI S Cloud Mini',
    description:
      'Mini PC and NUC-aligned cloud node profile for compact quiet compute.',
    basePrice: 90,
    specifications: {
      formFactor: 'Mini PC / NUC',
      maxPower: '120W typical',
      noiseLevel: 'Fanless to low',
      dimensions: 'NUC-sized compact',
    },
    isActive: true,
  },
];

const mockCompatibleComponents = {
  cpu: [
    {
      id: 'cpu-1',
      type: 'cpu',
      name: 'Raspberry Pi 5 8GB',
      description: 'Integrated ARM SoC board for XS cloud builds.',
      basePrice: 80,
      sellingPrice: 80,
      specs: { cores: 4, frequency: '2.4 GHz ARM' },
      compatibleWith: ['xs-cloud'],
      inStock: true,
      isActive: true,
    },
  ],
  ram: [
    {
      id: 'ram-1',
      type: 'ram',
      name: '8GB LPDDR4X Onboard',
      description: 'Integrated memory for Raspberry Pi 5.',
      basePrice: 0,
      sellingPrice: 0,
      specs: { capacity: '8GB', speed: 'LPDDR4X' },
      compatibleWith: ['xs-cloud'],
      inStock: true,
      isActive: true,
    },
  ],
  storage: [
    {
      id: 'storage-1',
      type: 'storage',
      name: '256GB NVMe for Pi HAT+',
      description: 'Compact storage for Pi-class builds.',
      basePrice: 35,
      sellingPrice: 35,
      specs: { capacity: '256GB', type: 'NVMe SSD' },
      compatibleWith: ['xs-cloud'],
      inStock: true,
      isActive: true,
    },
  ],
  gpu: [
    {
      id: 'gpu-1',
      type: 'gpu',
      name: 'Integrated VideoCore',
      description: 'No discrete GPU in XS Pi builds.',
      basePrice: 0,
      sellingPrice: 0,
      specs: { vram: 'Shared' },
      compatibleWith: ['xs-cloud'],
      inStock: true,
      isActive: true,
    },
  ],
};

const mockPriceBreakdown = {
  chassisPrice: 16,
  cpuPrice: 80,
  ramPrice: 0,
  storagePrice: 35,
  gpuPrice: 0,
  casePrice: 0,
  accessoriesPrice: 0,
  assemblyFee: 79,
  totalPrice: 210,
};

const mockDraft = {
  chassisId: 'xs-cloud',
  chassisType: 'XS',
  useCase: 'cloud',
  cpuId: 'cpu-1',
  ramId: 'ram-1',
  storageIds: ['storage-1'],
  gpuId: '',
};

async function mockHardwareApi(page: Parameters<typeof test>[0]['page']) {
  await page.route('**/api/hardware/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (request.method() === 'GET' && path.endsWith('/api/hardware/chassis')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockChassis),
      });
      return;
    }

    if (
      request.method() === 'GET' &&
      path.endsWith('/api/hardware/chassis/xs-cloud')
    ) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockChassis[0]),
      });
      return;
    }

    if (
      request.method() === 'GET' &&
      path.endsWith('/api/hardware/chassis/xs-cloud/compatible')
    ) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockCompatibleComponents),
      });
      return;
    }

    if (
      request.method() === 'POST' &&
      path.endsWith('/api/hardware/pricing/calculate')
    ) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockPriceBreakdown),
      });
      return;
    }

    await route.abort();
  });
}

test.describe('System Configurator', () => {
  test.beforeEach(async ({ page }) => {
    await mockHardwareApi(page);
  });

  test('renders the landing page with the current hero copy and system cards', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.locator('h1')).toContainText(
      'Purpose-built systems for teams that need calm, durable compute.'
    );
    await expect(page.locator('.system-card')).toHaveCount(2);
    await expect(page.locator('.system-card').first()).toContainText(
      'HAI XS Cloud Node'
    );
  });

  test('navigates through configure and review using the actual UI selectors', async ({
    page,
  }) => {
    await page.goto('/');

    await page.locator('.system-card').first().click();
    await expect(page).toHaveURL(/\/configure\/xs-cloud/);
    await expect(page.locator('h1')).toContainText('HAI XS Cloud Node');
    await expect(page.locator('.option-card')).toHaveCount(4);
    await expect(page.locator('.continue-action')).toBeEnabled();
    await expect(page.locator('.summary-card')).toContainText('$210');

    await page.locator('.continue-action').click();
    await expect(page).toHaveURL(/\/review/);
    await expect(page.locator('h1')).toContainText('Review your build');
    await expect(page.locator('.price-card')).toContainText(
      'Estimated build cost'
    );
    const email = page.getByRole('link', {
      name: 'Email Chris about this build',
    });
    const href = await email.getAttribute('href');
    expect(href).toMatch(/^mailto:chris@christopherrutherford.net[?]/);
    const body = new URL(href!).searchParams.get('body')!;
    expect(body).toContain('HAI XS Cloud Node');
    expect(body).toContain('$210.00');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download build summary' }).click();
    const file = await download;
    const text = await (
      await import('node:fs/promises')
    ).readFile(await file.path(), 'utf8');
    expect(body.endsWith(text)).toBe(true);
    expect(text).toContain('No quote, order or payment');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
  });
  for (const path of ['/checkout', '/confirmation/order-1']) {
    test(
      'opens a preview without sending personal data from ' + path,
      async ({ page }) => {
        const orders: string[] = [];
        page.on('request', (req) => {
          if (req.url().includes('/hardware/orders')) orders.push(req.url());
        });
        await page.addInitScript((draft) => {
          localStorage.setItem(
            'hai-system-configurator-draft',
            JSON.stringify(draft)
          );
          localStorage.setItem(
            'hai-system-configurator-checkout',
            'old contact data'
          );
        }, mockDraft);
        await page.goto(path);
        await expect(
          page.getByRole('heading', { name: 'Review your build' })
        ).toBeVisible();
        await expect(page.getByText('Estimated build cost')).toBeVisible();
        await expect(page.locator('form')).toHaveCount(0);
        expect(
          await page.evaluate(() =>
            localStorage.getItem('hai-system-configurator-checkout')
          )
        ).toBeNull();
        expect(orders).toEqual([]);
      }
    );
  }
  test('failed price refresh leaves no stale estimate or inquiry', async ({
    page,
  }) => {
    await page.addInitScript(
      (draft) =>
        localStorage.setItem(
          'hai-system-configurator-draft',
          JSON.stringify(draft)
        ),
      mockDraft
    );
    await page.route('**/api/hardware/pricing/calculate', (route) =>
      route.fulfill({ status: 503, json: {} })
    );
    await page.goto('/review');
    await expect(page.getByText('Build preview unavailable')).toBeVisible();
    await expect(page.locator('a[href^=mailto]')).toHaveCount(0);
  });
});
