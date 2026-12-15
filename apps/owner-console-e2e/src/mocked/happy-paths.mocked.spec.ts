import { Page, Request } from '@playwright/test';
import {
  NAV_TARGETS,
  openLeaf,
  selectTown,
  signInAsOwner,
} from '../support/nav';
import { DEMO_DIRECTORY_IDS } from './manual/demo-directory';
import { expect, installApiMocks, test } from './fixtures';
import {
  DEMO_APP_CONFIGS,
  DEMO_APPOINTMENTS,
  DEMO_ORDERS,
  DEMO_TOWN,
  demoMockOptions,
} from './manual/demo-data';

/**
 * One working path per area, end to end against the stubbed gateway: the
 * owner does the thing, the request the gateway should get is the request
 * that is sent, and the page says it worked.
 */
const target = (path: string) => {
  const found = NAV_TARGETS.find((t) => t.leaf.path === path);
  if (!found) throw new Error(`${path} is not in OWNER_NAV`);
  return found;
};

async function open(page: Page, path: string): Promise<void> {
  await installApiMocks(page, demoMockOptions());
  await signInAsOwner(page, 'owner@example.test', 'irrelevant');
  await selectTown(page, DEMO_TOWN.id);
  await openLeaf(page, target(path), DEMO_TOWN.id);
}

/** Answer a mutating call with `reply` and resolve with the request that was sent. */
async function answer(
  page: Page,
  method: string,
  pathPattern: RegExp,
  reply: unknown
): Promise<{ sent: Promise<Request> }> {
  await page.route(pathPattern, (route) =>
    route.request().method() === method
      ? route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(reply),
        })
      : route.fallback()
  );
  const sent = page.waitForRequest(
    (r) =>
      r.method() === method &&
      (pathPattern.test(new URL(r.url()).pathname) || pathPattern.test(r.url()))
  );
  return { sent };
}

const DEMO_ALERT_ID = DEMO_DIRECTORY_IDS.performanceAlert;

test.describe('Owner console happy paths (mocked API)', () => {
  test('commerce: cancelling a pending order asks first, then updates it', async ({
    page,
  }) => {
    const pending = DEMO_ORDERS.find((o) => o.status === 'pending')!;
    await open(page, '/dashboard/store/overview');
    const { sent } = await answer(page, 'PUT', /\/api\/store\/orders\/[^/]+$/, {
      ...pending,
      status: 'cancelled',
    });

    await expect(async () => {
      await page
        .locator('.backlog-item')
        .filter({ hasText: 'pending' })
        .filter({ has: page.locator('.lane-chip', { hasText: /order/i }) })
        .first()
        .getByRole('checkbox')
        .check();
    }).toPass({ timeout: 15000 });
    await page.getByLabel('Bulk fulfillment status').selectOption('cancelled');
    await page
      .getByRole('button', { name: /^Apply to 1 selected order/ })
      .click();

    const dialog = page.locator('.modal-dialog');
    await expect(dialog).toContainText('Cancel selected orders');
    await dialog.getByRole('button', { name: 'Cancel orders' }).click();

    const request = await sent;
    expect(request.postDataJSON()).toEqual({ status: 'cancelled' });
    await expect(
      page.getByText(/Updated 1 fulfillment order to cancelled/)
    ).toBeVisible();
  });

  test('commerce: cancelling pending appointments needs the typed phrase', async ({
    page,
  }) => {
    const appointment = DEMO_APPOINTMENTS.find((a) => a.status === 'pending')!;
    await open(page, '/dashboard/store/overview');
    const { sent } = await answer(
      page,
      'PUT',
      /\/api\/store\/appointments\/[^/]+\/cancel$/,
      { ...appointment, status: 'cancelled' }
    );

    await expect(async () => {
      await page
        .locator('.backlog-item')
        .filter({
          has: page.locator('.lane-chip', { hasText: /appointment/i }),
        })
        .first()
        .getByRole('checkbox')
        .check();
    }).toPass({ timeout: 15000 });
    await page.getByLabel('Bulk appointment action').selectOption('cancel');
    await page
      .getByRole('button', { name: /^Apply to 1 selected appointment/ })
      .click();

    const dialog = page.locator('.modal-dialog');
    await expect(dialog).toContainText('Cancel selected appointments');
    const confirm = dialog.getByRole('button', { name: 'Cancel appointments' });
    await expect(confirm).toBeDisabled();
    await dialog.locator('input').fill('CANCEL 1 APPOINTMENT');
    await confirm.click();

    await sent;
    await expect(page.getByText(/Cancelled 1 appointment/)).toBeVisible();
  });

  test('apps: config list, designer, save', async ({ page }) => {
    const config = DEMO_APP_CONFIGS[0];
    await open(page, '/dashboard/app-config');
    await expect(
      page.getByText('Choose workspace', { exact: true })
    ).toBeVisible();
    await page.goto('/dashboard/app-config?slug=hearth-bakery');
    await page.route(
      new RegExp(`/api/app-config/${config.id}[?]workspaceSlug=hearth-bakery$`),
      (route) =>
        route.request().method() === 'GET'
          ? route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify(config),
            })
          : route.fallback()
    );
    const { sent } = await answer(
      page,
      'PUT',
      new RegExp(`/api/app-config/${config.id}[?]workspaceSlug=hearth-bakery$`),
      { ...config, name: 'Maple Hollow Town Site (edited)' }
    );

    await expect(async () => {
      await page.getByTitle('Edit').first().click();
      await expect(page).toHaveURL(
        new RegExp(`/app-config/designer/${config.id}`),
        {
          timeout: 2000,
        }
      );
    }).toPass({ timeout: 15000 });
    const name = page.locator('input[ng-reflect-name="name"], input').filter({
      hasNot: page.locator('[type=checkbox]'),
    });
    await expect(
      page.getByRole('button', { name: 'Save Draft' })
    ).toBeVisible();
    await page
      .locator('#configName input, input#configName')
      .first()
      .fill('Maple Hollow Town Site (edited)');
    await page.getByRole('button', { name: 'Save Draft' }).click();

    const request = await sent;
    expect(request.postDataJSON()).toMatchObject({
      name: 'Maple Hollow Town Site (edited)',
      expectedRevision: config.revision,
    });
    await expect(page).toHaveURL(
      /\/dashboard\/app-config[?]slug=hearth-bakery$/
    );
    void name;
  });

  test('system: security shows the traffic and re-queries for another range', async ({
    page,
  }) => {
    await open(page, '/dashboard/security');
    await expect(page.getByText('/api/social/post')).toBeVisible();
    await expect(
      page.getByText('18420').or(page.getByText('18,420'))
    ).toBeVisible();
    const sent = page.waitForRequest(
      (r) =>
        new URL(r.url()).pathname === '/api/security/metrics' &&
        new URL(r.url()).searchParams.get('bucket') === '15m'
    );
    await page.getByLabel('Time range').selectOption('360');
    await sent;
  });

  test('system: performance lists alerts and acknowledges one', async ({
    page,
  }) => {
    await open(page, '/dashboard/performance');
    await expect(page.getByText(/WARNING · towne-square/)).toBeVisible();
    const { sent } = await answer(
      page,
      'POST',
      /\/api\/performance\/alerts\/[^/]+\/acknowledge$/,
      {
        id: DEMO_ALERT_ID,
        appId: 'towne-square',
        route: '/',
        metric: 'lcp',
        severity: 'warning',
        state: 'acknowledged',
        threshold: 2500,
        observed: 3640,
        createdAt: '2026-11-22T09:30:00.000Z',
      }
    );
    await page.getByRole('button', { name: 'Acknowledge' }).click();
    await sent;
    await expect(
      page.getByRole('button', { name: 'Acknowledge' })
    ).toBeHidden();
    await expect(page.getByText('acknowledged')).toBeVisible();
  });

  test('system: video queue lists jobs and retries one', async ({ page }) => {
    await open(page, '/dashboard/video-processing');
    await expect(page.getByText('Selectboard meeting 1')).toBeVisible();
    const { sent } = await answer(
      page,
      'POST',
      /\/api\/videos\/[^/]+\/retry-processing$/,
      {}
    );
    await page
      .getByRole('button', { name: 'Retry', exact: true })
      .first()
      .click();
    await sent;
  });

  test('towns: a pending member is approved from the community panel', async ({
    page,
  }) => {
    await installApiMocks(page, demoMockOptions());
    await signInAsOwner(page, 'owner@example.test', 'irrelevant');
    await selectTown(page, DEMO_TOWN.id);
    await page.goto(`/dashboard/towns/${DEMO_TOWN.id}/communities`);

    await page
      .getByRole('button', { name: /p5.*Hollow Gardeners member/ })
      .click();
    const attention = page.locator('.attention-block');
    await expect(attention).toContainText('Waiting for approval to join');

    const approved = page.waitForRequest(
      (r) =>
        r.method() === 'POST' &&
        /\/api\/social\/community\/members\/m3\/approve$/.test(
          new URL(r.url()).pathname
        )
    );
    await attention.getByRole('button', { name: 'Approve' }).click();
    await approved;

    await expect(page.getByText('Member approved.')).toBeVisible();
    await expect(page.locator('.attention-block')).toHaveCount(0);
  });

  test('towns: a community the owner does not own shows the note and no Approve', async ({
    page,
  }) => {
    await installApiMocks(page, demoMockOptions());
    await signInAsOwner(page, 'owner@example.test', 'irrelevant');
    await selectTown(page, DEMO_TOWN.id);
    await page.goto(`/dashboard/towns/${DEMO_TOWN.id}/communities`);

    await page
      .getByRole('button', { name: /Select Board Watch member/ })
      .filter({ hasText: 'p5' })
      .click();
    const attention = page.locator('.attention-block');
    await expect(attention).toContainText('Waiting for approval to join');
    await expect(attention).toContainText("You don't own this community");
    await expect(
      attention.getByRole('button', { name: 'Approve' })
    ).toHaveCount(0);
    await expect(
      page.getByRole('link', { name: 'Edit Community' })
    ).toHaveCount(0);
  });
});
