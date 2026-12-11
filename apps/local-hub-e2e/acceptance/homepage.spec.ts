import { test, expect } from '@playwright/test';
import { workspaceRoot } from '@nx/devkit';
import { mkdir, writeFile } from 'node:fs/promises';
const towns = [
  {
    id: 'a',
    slug: 'adel-ga',
    name: 'Adel',
    city: 'Adel',
    adminArea: 'GA',
    localitySlug: 'adel-ga',
    lat: 31.14,
    lng: -83.42,
  },
  {
    id: 'n',
    slug: 'nashville-ga',
    name: 'Nashville',
    city: 'Nashville',
    adminArea: 'GA',
    localitySlug: 'nashville-ga',
    lat: 31.2,
    lng: -83.25,
  },
  {
    id: 't',
    slug: 'tifton-ga',
    name: 'Tifton',
    city: 'Tifton',
    adminArea: 'GA',
    localitySlug: 'tifton-ga',
    lat: 31.45,
    lng: -83.51,
  },
  {
    id: 'd',
    slug: 'dothan-al',
    name: 'Dothan',
    city: 'Dothan',
    adminArea: 'AL',
    lat: 31.22,
    lng: -85.39,
  },
].map((town) => ({
  ...town,
  localityType: 'city',
  countryCode: 'US',
  description: 'Acceptance fixture',
  memberCount: 0,
  createdAt: '2026-12-11',
}));
const published = ['tifton-ga', 'dothan-al'];
const diagnostics = new WeakMap<
  object,
  { errors: string[]; http: Array<{ path: string; status: number }> }
>();
test.afterEach(async ({ page }, info) => {
  const record = diagnostics.get(page)!;
  await mkdir(info.outputDir, { recursive: true });
  await writeFile(
    info.outputPath('browser-diagnostics.json'),
    JSON.stringify(record, null, 2)
  );
  await info.attach('browser-diagnostics', {
    body: JSON.stringify(record, null, 2),
    contentType: 'application/json',
  });
  expect(
    record.errors.filter((text) => !text.startsWith('Failed to load resource:'))
  ).toEqual([]);
});
test.beforeEach(async ({ page }) => {
  const record = {
    errors: [] as string[],
    http: [] as Array<{ path: string; status: number }>,
  };
  diagnostics.set(page, record);
  page.on('pageerror', (error) => record.errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') record.errors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400)
      record.http.push({
        path: new URL(response.url()).pathname,
        status: response.status(),
      });
  });
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let body: unknown;
    if (path === '/api/communities') body = towns;
    else if (path.startsWith('/api/social/community/slug/'))
      body = towns.find((town) => town.slug === path.split('/').pop());
    else if (path === '/api/local-hub/editions')
      body = {
        data: towns
          .filter((town) => published.includes(town.slug))
          .map((town) => ({
            slug: town.slug,
            name: town.name,
            state: town.adminArea,
            latest: '2026-12-11',
          })),
      };
    else if (path.endsWith('/source-status'))
      body = { status: 'has-sources', requestCount: 0 };
    else if (path === '/api/local-hub/editions/dothan-al')
      body = {
        data: {
          slug: 'dothan-al',
          name: 'Dothan',
          state: 'AL',
          latest: '2026-12-11',
          briefings: [
            {
              cadence: 'daily',
              periodStart: '2026-12-10',
              periodEnd: '2026-12-11',
            },
          ],
        },
      };
    else if (path === '/api/local-hub/editions/dothan-al/briefings/latest')
      body = {
        data: {
          slug: 'dothan-al',
          name: 'Dothan',
          state: 'AL',
          cadence: 'daily',
          periodStart: '2026-12-10',
          periodEnd: '2026-12-11',
          createdAt: '2026-12-11',
          markdown:
            '# Non-pilot published briefing\n\nFixture civic record for Dothan.',
        },
      };
    else if (path.endsWith('/community'))
      body = { data: { items: [], official: [] } };
    else if (path.endsWith('/session'))
      return route.fulfill({
        status: 401,
        json: { message: 'Signed out fixture' },
      });
    else return route.fulfill({ status: 200, json: { data: [] } });
    return route.fulfill({
      status: body ? 200 : 404,
      json: body ?? { message: 'Fixture not found' },
    });
  });
});

test('nearest towns and actual published editions replace the pilot-only links', async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 31.2, longitude: -83.25 });
  await page.goto('/');
  await expect(
    page.getByText('Closest towns first', { exact: true })
  ).toBeVisible();
  await expect(page.locator('.town-main').first()).toHaveAttribute(
    'href',
    '/city/nashville-ga'
  );
  await expect(page.locator('.door-links a')).toHaveCount(2);
  await expect(page.locator('.door-links a').first()).toHaveAttribute(
    'href',
    '/city/tifton-ga/briefing'
  );
  await expect(
    page.locator('.town-links a[href="/city/nashville-ga/briefing"]')
  ).toHaveCount(0);
  await expect(
    page.locator('.town-links a[href="/city/adel-ga/briefing"]')
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: `${workspaceRoot}/dist/.playwright/daylight-homepage-${info.project.name}.png`,
    fullPage: true,
  });
  await page.locator('.door-links a[href="/city/dothan-al/briefing"]').click();
  await expect(
    page.getByRole('heading', { name: 'Dothan', exact: true })
  ).toBeVisible();
  await expect(
    page.getByText('Fixture civic record for Dothan.', { exact: true })
  ).toBeVisible();
});

test('location denial retains manual search without a repeated automatic prompt', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'permissions', {
      value: { query: async () => ({ state: 'prompt' }) },
      configurable: true,
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: (_success: any, error: any) => error({ code: 1 }),
      },
      configurable: true,
    });
  });
  await page.goto('/');
  await page
    .locator('.location-action')
    .getByRole('button', { name: 'Use my location' })
    .click();
  await expect(
    page.getByText('Location was not shared', { exact: true })
  ).toBeVisible();
  await page
    .getByRole('searchbox', { name: 'Search towns and neighborhoods' })
    .fill('Dothan');
  await expect(page.locator('.town-main')).toHaveCount(1);
  await expect(page.locator('.town-main')).toHaveAttribute(
    'href',
    '/city/dothan-al'
  );
});

test('an unavailable editions API does not hide towns or advertise absent briefings', async ({
  page,
}) => {
  await page.route('**/api/local-hub/editions', (route) =>
    route.fulfill({ status: 503, json: { message: 'Fixture outage' } })
  );
  await page.goto('/');
  await expect(
    page.getByText('Briefing availability could not be loaded', { exact: true })
  ).toBeVisible();
  await expect(page.locator('.town-main')).toHaveCount(4);
  await expect(page.locator('.door-links a')).toHaveCount(0);
  await page
    .getByRole('searchbox', { name: 'Search towns and neighborhoods' })
    .fill('Nashville');
  await expect(page.locator('.town-main')).toHaveAttribute(
    'href',
    '/city/nashville-ga'
  );
});

test('dark theme preserves nearby ordering and published-town navigation', async ({
  page,
  context,
}, info) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'optimistic-tanuki-personality-theme',
      JSON.stringify({
        personalityId: 'classic',
        mode: 'dark',
        primaryColor: '#3f51b5',
        version: '1.0.0',
      })
    )
  );
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 31.2, longitude: -83.25 });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.town-main').first()).toHaveAttribute(
    'href',
    '/city/nashville-ga'
  );
  await expect(page.locator('.door-links a')).toHaveCount(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: `${workspaceRoot}/dist/.playwright/daylight-homepage-${info.project.name}-dark.png`,
    fullPage: true,
  });
});
