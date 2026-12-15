import { Page } from '@playwright/test';
import {
  NAV_TARGETS,
  openLeaf,
  selectTown,
  signInAsOwner,
} from '../support/nav';
import { expect, installApiMocks, test } from './fixtures';
import { demoMockOptions, DEMO_TOWN } from './manual/demo-data';

/**
 * Regression: a confirmation dialog once rendered empty (the modal was never
 * given `[visible]`). Every page that asks the owner to confirm something is
 * opened here, in its real data state, and must show a heading and body text
 * before it is cancelled. A page missing from this table is a page whose
 * dialog nothing guards.
 */
const target = (path: string) => {
  const found = NAV_TARGETS.find((t) => t.leaf.path === path);
  if (!found) throw new Error(`${path} is not in OWNER_NAV`);
  return found;
};

const click =
  (name: string | RegExp, nth = 0) =>
  async (page: Page) => {
    await page.getByRole('button', { name }).nth(nth).click();
  };

interface DialogCase {
  path: string;
  /** Opens one dialog on the page. */
  open: (page: Page) => Promise<void>;
  /** The dialog's title. */
  title: RegExp;
}

const TOWN_PAGE = (leaf: string) => `/dashboard/towns/:townId/${leaf}`;

const ROUND_TWO: DialogCase[] = [
  {
    path: TOWN_PAGE('boundary-review'),
    open: async (page) => {
      await page.locator('#official-source').fill('https://www.census.gov/geo');
      await page.getByRole('checkbox').first().check();
      await page.getByRole('button', { name: 'Record verification' }).click();
    },
    title: /Record verification/,
  },
  {
    path: TOWN_PAGE('boundary-review'),
    open: async (page) => {
      await page
        .locator('#lock-reason')
        .fill('Boundary checked against the census file.');
      await page.getByRole('button', { name: 'Lock boundary' }).click();
    },
    title: /Lock town boundary/,
  },
  {
    path: TOWN_PAGE('directory-address-review'),
    open: async (page) => {
      await page
        .getByLabel(/I compared the source record/)
        .first()
        .evaluate((el) => {
          const box = el as HTMLInputElement;
          if (!box.checked) box.click();
        });
      await page
        .getByRole('button', { name: /^Reject$/ })
        .first()
        .click();
    },
    title: /Reject candidate/,
  },
  {
    path: TOWN_PAGE('directory-identity-review'),
    open: async (page) => {
      await page
        .getByRole('button', { name: /^Retire/ })
        .first()
        .click();
      await page
        .getByLabel(/Reason/)
        .first()
        .fill('The business closed.');
      await page
        .getByLabel(/I reviewed this business/)
        .first()
        .check();
      await page.getByRole('button', { name: /Record retire/ }).click();
    },
    title: /Retire business/,
  },
  {
    path: TOWN_PAGE('directory-link-review'),
    open: async (page) => {
      await page
        .getByRole('button', { name: /Compare listing and business page/ })
        .first()
        .click();
      await page
        .getByLabel(/Evidence/)
        .first()
        .fill('https://example.com/proof');
      await page
        .getByLabel(/I (reviewed|compared)/)
        .first()
        .check();
      await page.getByRole('button', { name: 'Approve link' }).click();
    },
    title: /Approve link/,
  },
  {
    path: TOWN_PAGE('directory-duplicates'),
    open: async (page) => {
      // Open a case only when its action is not already showing, so a retry
      // never closes the case it just opened.
      const confirm = page
        .getByRole('button', { name: /Confirm duplicate/ })
        .first();
      if (!(await confirm.isVisible())) {
        await page
          .getByRole('button', { name: 'Open', exact: true })
          .last()
          .click({ timeout: 1000 });
      }
      await confirm.click({ timeout: 1000 });
    },
    title: /Confirm duplicate/,
  },
  {
    path: TOWN_PAGE('directory-listing-reports'),
    open: click(/^Decline$/),
    title: /Decline report/,
  },
  {
    path: TOWN_PAGE('directory-listing-suppressions'),
    open: async (page) => {
      await page
        .getByRole('button', { name: /Lift suppression/ })
        .first()
        .click();
      await page.getByRole('checkbox').first().check();
      await page
        .getByRole('button', { name: /Lift suppression/ })
        .last()
        .click();
    },
    title: /Lift suppression/,
  },
  {
    path: '/dashboard/directory-taxonomy',
    open: async (page) => {
      const dismiss = page.getByRole('button', { name: /^Dismiss case/ });
      if (!(await dismiss.count())) {
        // The first "Open" is the status filter; the rest open a case.
        await page
          .getByRole('button', { name: 'Open', exact: true })
          .nth(1)
          .click();
      }
      await page.getByLabel('Reason (required)').last().fill('Not a business.');
      await page
        .getByRole('button', { name: /^Dismiss case/ })
        .first()
        .click();
    },
    title: /Dismiss case/,
  },
  {
    path: '/dashboard/directory-taxonomy-runs',
    open: click(/^Deactivate/),
    title: /Deactivate mapping/,
  },
  {
    path: '/dashboard/directory-suspended-bindings',
    open: click(/^Revalidate/),
    title: /Revalidate binding/,
  },
  {
    path: '/dashboard/directory-rights',
    open: click(/Sync cases from release/),
    title: /Sync cases from release/,
  },
  {
    path: '/dashboard/directory-exports',
    open: click(/^Retry/),
    title: /Retry export/,
  },
  {
    path: '/dashboard/directory-operations',
    open: async (page) => {
      await page
        .getByLabel(/Reason for pausing/)
        .first()
        .fill('Maintenance window.');
      await page
        .getByRole('button', { name: /^Pause/ })
        .first()
        .click();
    },
    title: /Pause /,
  },
];

export const CASES: DialogCase[] = [
  ...ROUND_TWO,
  {
    path: '/dashboard/roles',
    open: click(/^Delete/),
    title: /Delete this role/,
  },
  {
    path: '/dashboard/permissions',
    open: click(/Delete/),
    title: /Delete this permission/,
  },
  {
    path: '/dashboard/app-scopes',
    open: click(/Delete/),
    title: /Delete this app scope/,
  },
  {
    path: '/dashboard/communities',
    open: click(/^Delete/),
    title: /Delete this community/,
  },
  {
    path: '/dashboard/cities',
    open: click(/^Delete/),
    title: /Delete this city/,
  },
  {
    path: '/dashboard/store/products',
    open: click(/^Delete/),
    title: /Delete product/,
  },
  {
    path: '/dashboard/store/availability',
    open: click(/^Delete/),
    title: /Delete availability slot/,
  },
  {
    path: '/dashboard/store/resources',
    open: click(/^Delete/),
    title: /Delete resource/,
  },
  {
    path: '/dashboard/moderation',
    open: click(/^Dismiss/),
    title: /Dismiss/,
  },
  {
    path: '/dashboard/social-governance',
    open: click(/^Hide content/),
    title: /Hide this content/,
  },
  {
    path: '/dashboard/forum-governance',
    open: click(/^Hide thread/),
    title: /Hide this thread/,
  },
  {
    path: '/dashboard/registry',
    open: click(/^Publish registry/),
    title: /Publish registry/,
  },
  {
    path: '/dashboard/theme',
    open: async (page) => {
      await page.getByLabel('Release notes').fill('Warmer headings.');
      await page
        .getByRole('button', { name: /^Publish theme/ })
        .first()
        .click();
    },
    title: /Publish theme/,
  },
  {
    path: '/dashboard/deployments',
    open: click(/Deploy to production/),
    title: /Deploy to production/,
  },
  {
    path: '/dashboard/video-processing',
    open: click(/Retry all failed/),
    title: /Retry failed videos/,
  },
];

test.describe('Every confirmation dialog shows its content (mocked API)', () => {
  for (const c of CASES) {
    test(`${c.path} ${c.title} dialog has a title and body`, async ({
      page,
    }) => {
      test.setTimeout(60000);
      await installApiMocks(page, demoMockOptions());
      await signInAsOwner(page, 'owner@example.test', 'irrelevant');
      await selectTown(page, DEMO_TOWN.id);
      if (
        c.path === '/dashboard/store/products' ||
        c.path === '/dashboard/theme'
      ) {
        await page.goto(c.path + '?slug=north-site');
      } else {
        await openLeaf(page, target(c.path), DEMO_TOWN.id);
      }
      const dialog = page.locator('.modal-dialog');
      // A click that lands before the page has hydrated does nothing, so the
      // click is repeated until the dialog is there.
      await expect(async () => {
        await c.open(page);
        await expect(dialog).toBeVisible({ timeout: 1500 });
      }).toPass({ timeout: 20000 });
      await expect(dialog).toContainText(c.title);
      const body = dialog.locator('.owner-confirm__body');
      await expect(body).toBeVisible();
      await expect(body).not.toHaveText(/^\s*$/);
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(dialog).toBeHidden();
    });
  }
});
