import { Page } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import * as path from 'path';
import {
  NAV_TARGETS,
  NavTarget,
  openLeaf,
  expectPageHeader,
  selectTown,
  signInAsOwner,
  signInThroughForm,
} from '../../support/nav';
import { expect, installApiMocks, test } from '../fixtures';
import { DEMO_NOW, DEMO_TOWN, demoMockOptions } from './demo-data';

/**
 * Regenerates the screenshots the operator manual (docs/owner-console) uses.
 * It only runs on request, so the normal mocked suite never rewrites images:
 *
 *   OWNER_CONSOLE_MOCKED=true OWNER_CONSOLE_MANUAL=true \
 *     pnpm exec playwright test \
 *     --config=apps/owner-console-e2e/playwright.config.ts src/mocked/manual
 *
 * Build the console first (`nx build owner-console`). Every page is walked from
 * OWNER_NAV, so a page added to the console is photographed on the next run.
 * The data is the fictional town in `demo-data.ts`.
 */
const WORKSPACE_ROOT = path.resolve(__dirname, '../../../../..');
const IMAGES_DIR = path.join(WORKSPACE_ROOT, 'docs/owner-console/images');

interface ShotRecord {
  file: string;
  kind: 'auth' | 'page' | 'interaction';
  groupId: string | null;
  group: string | null;
  leaf: string | null;
  path: string;
  headings: string[];
  caption: string;
}

const records: ShotRecord[] = [];
const stillLoading: string[] = [];

/** `/dashboard/towns/:townId/directory-link-review` -> `towns-directory-link-review`. */
function slugOf(leafPath: string): string {
  return leafPath
    .replace(/^\/dashboard\/?/, '')
    .replace(/\/:townId/g, '')
    .replace(/\//g, '-')
    .replace(/[^a-z0-9-]/gi, '')
    .toLowerCase();
}

/** The page's own h1/h2 text, leaving out the app bar's "Owner Console". */
async function headingsOf(page: Page): Promise<string[]> {
  const texts = await page.evaluate(() =>
    Array.from(document.querySelectorAll('h1, h2'))
      .map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
      .filter((text) => text.length > 0)
  );
  return texts.filter((text) => text !== 'Owner Console');
}

/** Wait until the page has finished its own loading before it is photographed. */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  try {
    await expect(page.getByText(/^(Loading|Checking)\b/)).toHaveCount(0, {
      timeout: 6_000,
    });
    await expect(page.locator('.ag-overlay-loading-center')).toHaveCount(0, {
      timeout: 6_000,
    });
  } catch {
    // Photograph it anyway, but say so: a spinner in a manual image is a
    // page whose demo data is incomplete.
    stillLoading.push(new URL(page.url()).pathname);
  }
  // Let grids and charts lay out after their data lands.
  await page.waitForTimeout(400);
}

async function capture(
  page: Page,
  file: string,
  meta: Omit<ShotRecord, 'file' | 'path' | 'headings'>
): Promise<void> {
  await page.screenshot({
    path: path.join(IMAGES_DIR, file),
    animations: 'disabled',
    type: 'jpeg',
    quality: 85,
    caret: 'hide',
  });
  records.push({
    file,
    path: new URL(page.url()).pathname,
    headings: await headingsOf(page),
    ...meta,
  });
}

function resolvePath(target: NavTarget): string {
  return target.leaf.needsTown
    ? target.leaf.path.replace(':townId', DEMO_TOWN.id)
    : target.leaf.path;
}

test.describe('Owner console manual screenshots (mocked API)', () => {
  test.skip(
    process.env['OWNER_CONSOLE_MANUAL'] !== 'true',
    'set OWNER_CONSOLE_MANUAL=true to regenerate the manual screenshots'
  );

  test.use({ viewport: { width: 1440, height: 900 } });
  // One worker, so beforeAll clears the folder once and afterAll writes an
  // index that lists every shot.
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(() => {
    rmSync(IMAGES_DIR, { recursive: true, force: true });
    mkdirSync(IMAGES_DIR, { recursive: true });
  });

  test.afterAll(() => {
    if (stillLoading.length > 0) {
      console.warn(
        `Still loading when photographed: ${stillLoading.join(', ')}`
      );
    }
    records.sort((a, b) => a.file.localeCompare(b.file));
    writeFileSync(
      path.join(IMAGES_DIR, 'index.json'),
      JSON.stringify(
        { generatedFor: 'Owner Console operator manual', shots: records },
        null,
        2
      ) + '\n'
    );
  });

  test('sign-in and no-access pages', async ({ page }) => {
    await page.clock.setFixedTime(DEMO_NOW);
    await installApiMocks(page, { ...demoMockOptions(), roles: [] });

    await page.goto('/login');
    await expect(page.locator('input[type="password"]')).toBeVisible();
    await settle(page);
    await capture(page, 'auth--login.jpg', {
      kind: 'auth',
      groupId: null,
      group: null,
      leaf: null,
      caption: 'The sign-in page, shown to anyone who is signed out.',
    });

    await signInThroughForm(page, 'plain@example.test', 'irrelevant');
    await expect(page).toHaveURL(/\/no-access/);
    await expect(
      page.getByRole('heading', { name: /don't have access/i })
    ).toBeVisible();
    await settle(page);
    await capture(page, 'auth--no-access.jpg', {
      kind: 'auth',
      groupId: null,
      group: null,
      leaf: null,
      caption: 'What a signed-in account without an owner role sees.',
    });
  });

  test('every page and the main interactions', async ({ page }) => {
    test.setTimeout(5 * 60_000);
    await page.clock.setFixedTime(DEMO_NOW);
    await installApiMocks(page, demoMockOptions());
    await signInAsOwner(page, 'avery.quinn@example.test', 'irrelevant');
    await settle(page);

    // The app bar before and after a town is chosen. A native <select> list
    // does not render into a screenshot, so the closed control is shown in
    // both states.
    const appBar = page.getByRole('region', {
      name: 'Owner Console application bar',
    });
    await capture(page, 'interaction--town-switcher-no-town.jpg', {
      kind: 'interaction',
      groupId: null,
      group: null,
      leaf: null,
      caption:
        'The Town switcher in the app bar before a town is chosen; town pages are listed but disabled.',
    });
    await selectTown(page, DEMO_TOWN.id);
    await expect(page.locator('select[aria-label="Town"]')).toHaveValue(
      DEMO_TOWN.id
    );
    await settle(page);
    await appBar.screenshot({
      path: path.join(IMAGES_DIR, 'interaction--town-switcher-selected.jpg'),
      animations: 'disabled',
      type: 'jpeg',
      quality: 85,
    });
    records.push({
      file: 'interaction--town-switcher-selected.jpg',
      kind: 'interaction',
      groupId: null,
      group: null,
      leaf: null,
      path: new URL(page.url()).pathname,
      headings: [],
      caption: 'The app bar with Maple Hollow selected as the working town.',
    });

    // Sidebar with one group opened.
    const nav = page.getByRole('navigation', { name: 'Owner console' });
    const commerce = nav.getByRole('button', { name: 'Commerce' }).first();
    if ((await commerce.getAttribute('aria-expanded')) !== 'true') {
      await commerce.click();
    }
    await settle(page);
    await capture(page, 'interaction--sidebar-group-expanded.jpg', {
      kind: 'interaction',
      groupId: 'commerce',
      group: 'Commerce',
      leaf: null,
      caption:
        'The sidebar with the Commerce group opened; badges show how many items wait.',
    });

    // Every leaf, in navigation order.
    for (const target of NAV_TARGETS) {
      await test.step(target.leaf.label, async () => {
        const resolved = await openLeaf(page, target, DEMO_TOWN.id);
        await expectPageHeader(page, resolved);
        await settle(page);
        await page.mouse.move(0, 0);
        await capture(
          page,
          `${target.group.id}--${slugOf(target.leaf.path)}.jpg`,
          {
            kind: 'page',
            groupId: target.group.id,
            group: target.group.label,
            leaf: target.leaf.label,
            caption: `${target.group.label} > ${target.leaf.label}`,
          }
        );
        expect(resolved).toBe(resolvePath(target));
      });
    }

    // An edit dialog: manage one user's roles, then the assign confirmation.
    const users = NAV_TARGETS.find((t) => t.leaf.path === '/dashboard/users');
    if (!users) throw new Error('Users page is missing from OWNER_NAV');
    await openLeaf(page, users, DEMO_TOWN.id);
    await settle(page);
    const manage = page.getByRole('button', { name: 'Manage roles' });
    await expect(manage.first()).toBeVisible();
    await manage.nth(1).click();
    await expect(page.getByText('Assigned roles')).toBeVisible();
    await settle(page);
    await capture(page, 'interaction--users-manage-roles.jpg', {
      kind: 'interaction',
      groupId: 'people',
      group: 'People & access',
      leaf: 'Users',
      caption:
        'The Manage roles dialog for one user: roles they hold and roles that can be assigned.',
    });

    const assign = page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Assign', exact: true })
      .first();
    if (await assign.isVisible()) {
      await assign.click();
      await expect(
        page.locator('[role="dialog"], [role="alertdialog"]').last()
      ).toBeVisible();
      await settle(page);
      await capture(page, 'interaction--users-assign-role-confirm.jpg', {
        kind: 'interaction',
        groupId: 'people',
        group: 'People & access',
        leaf: 'Users',
        caption:
          'Assigning a role asks for confirmation first; nothing changes until it is confirmed.',
      });
    }
  });
});
