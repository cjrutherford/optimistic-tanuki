import { NAV_TARGETS, openLeaf, signInAsOwner } from '../support/nav';
import { expect, installApiMocks, MOCK_TOWN, test } from './fixtures';
import { demoMockOptions } from './manual/demo-data';

/**
 * Regression: these pages render `<otui-modal>` behind `*ngIf` and the modal
 * hides itself unless `[visible]` is set, so their dialogs opened as an empty,
 * zero-size element. Each one must now show its content.
 */
const target = (path: string) => {
  const found = NAV_TARGETS.find((t) => t.leaf.path === path);
  if (!found) throw new Error(`${path} is not in OWNER_NAV`);
  return found;
};

const CREATE_DIALOGS: Array<[string, string, RegExp]> = [
  ['/dashboard/roles', 'Create role', /Create New Role/],
  ['/dashboard/permissions', 'Create permission', /Create New Permission/],
  ['/dashboard/app-scopes', 'Create app scope', /Create New App Scope/],
];

test.describe('Owner console dialogs (mocked API)', () => {
  for (const [path, button, heading] of CREATE_DIALOGS) {
    test(`${button} opens its dialog`, async ({ page }) => {
      await installApiMocks(page);
      await signInAsOwner(page, 'owner@example.test', 'irrelevant');
      await openLeaf(page, target(path), MOCK_TOWN.id);
      await page.getByRole('button', { name: button }).first().click();
      await expect(page.getByRole('alertdialog')).toBeVisible();
      await expect(page.getByRole('alertdialog')).toContainText(heading);
    });
  }

  test('Manage roles opens the user role dialog', async ({ page }) => {
    await installApiMocks(page, demoMockOptions());
    await signInAsOwner(page, 'owner@example.test', 'irrelevant');
    await openLeaf(page, target('/dashboard/users'), MOCK_TOWN.id);
    await page.getByRole('button', { name: 'Manage roles' }).first().click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await expect(page.getByText('Assigned roles')).toBeVisible();
  });
});
