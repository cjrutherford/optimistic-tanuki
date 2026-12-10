import { expect, test } from '@playwright/test';
import { registerAndSignIn } from './forge-account.fixture';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';

test.describe('Forge account lifecycle', () => {
  test.skip(
    process.env['FORGE_ACCOUNT_LIFECYCLE'] !== 'true',
    'Set FORGE_ACCOUNT_LIFECYCLE=true to run the live account lifecycle acceptance scenario.'
  );

  test('exports, transfers shared ownership, and deletes an account while preserving member access', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    expect(
      baseURL,
      'Playwright baseURL must target the running Forge app'
    ).toBeTruthy();

    const suffix = `${Date.now()}-${test.info().parallelIndex}`;
    const password = 'Password123!';
    const ownerEmail = `forge-lifecycle-owner-${suffix}@example.test`;
    const memberEmail = `forge-lifecycle-member-${suffix}@example.test`;
    const privateTitle = `Private plan ${suffix}`;
    const sharedTitle = `Shared plan ${suffix}`;
    const taskTitle = `Shared task ${suffix}`;
    const ownerContext = await browser.newContext({ baseURL });
    const memberContext = await browser.newContext({ baseURL });
    const ownerPage = await ownerContext.newPage();
    const memberPage = await memberContext.newPage();
    ownerPage.setDefaultTimeout(20_000);
    memberPage.setDefaultTimeout(20_000);

    try {
      await registerAndSignIn(ownerPage, ownerEmail, password, 'Owner');
      await registerAndSignIn(memberPage, memberEmail, password, 'Member');

      const createProject = async (title: string) => {
        await ownerPage.goto('/projects?tab=active');
        await ownerPage
          .getByRole('button', { name: /^(Create|Create New Project)$/ })
          .first()
          .click();
        await ownerPage
          .locator('lib-text-input[formControlName="projectName"] input')
          .fill(title);
        await ownerPage
          .locator(
            'lib-text-area[formControlName="projectDescription"] textarea'
          )
          .fill(`Lifecycle acceptance fixture ${suffix}.`);
        await ownerPage.getByRole('button', { name: 'Submit' }).click();
        await expect(ownerPage).toHaveURL(/[?&]project=[^&]+/);
        return new URL(ownerPage.url()).searchParams.get('project')!;
      };

      const privateProjectId = await createProject(privateTitle);
      const sharedProjectId = await createProject(sharedTitle);
      await ownerPage.getByRole('button', { name: /Unresolved Tasks/ }).click();
      await ownerPage.getByRole('button', { name: /Add Task/ }).click();
      const taskDialog = ownerPage.getByRole('alertdialog', {
        name: 'Add Task',
      });
      await taskDialog.getByRole('textbox', { name: 'Title' }).fill(taskTitle);
      await taskDialog
        .getByRole('textbox', { name: 'Description' })
        .fill(
          'Verify shared project data remains available after owner deletion.'
        );
      const taskCreated = ownerPage.waitForResponse(
        (response) =>
          response.url().endsWith('/api/project-planning/tasks') &&
          response.request().method() === 'POST'
      );
      await taskDialog
        .getByRole('button', { name: 'Save', exact: true })
        .click();
      const taskResponse = await taskCreated;
      expect(
        taskResponse.ok(),
        `Task creation HTTP ${taskResponse.status()}`
      ).toBeTruthy();
      const task = await taskResponse.json();

      const headers = {
        Origin: new URL(baseURL!).origin,
        'x-ot-appscope': 'forgeofwill',
      };
      const sharedResource = `/api/project-planning/projects/${sharedProjectId}`;
      const invitation = await ownerPage.request.post(
        `${sharedResource}/invites`,
        { headers, data: { email: memberEmail } }
      );
      expect(
        invitation.ok(),
        `Invite HTTP ${invitation.status()}`
      ).toBeTruthy();
      await memberPage.goto('/invitations');
      await memberPage.getByRole('button', { name: 'Accept' }).click();
      await expect(memberPage).toHaveURL(
        new RegExp(`[?&]project=${sharedProjectId}`)
      );

      await ownerPage.goto('/settings');
      const rights = ownerPage.locator('lib-account-rights');
      await rights.getByRole('button', { name: 'Delete account' }).click();
      const deleteDialog = ownerPage.getByRole('dialog', {
        name: 'Delete this account?',
      });
      await deleteDialog.getByLabel('Type DELETE to confirm').fill('DELETE');
      await deleteDialog
        .getByRole('button', { name: 'Permanently delete account' })
        .click();
      await expect(deleteDialog.getByRole('alert')).toContainText(sharedTitle);
      await expect(ownerPage.getByRole('main')).toBeVisible();
      await deleteDialog.getByRole('button', { name: 'Keep account' }).click();

      await ownerPage.goto(`/projects?project=${sharedProjectId}`);
      await ownerPage.reload();
      await ownerPage
        .getByLabel('Project successor')
        .selectOption({ label: 'Forge Member' });
      await ownerPage
        .getByRole('button', { name: 'Transfer ownership' })
        .click();
      await expect(
        ownerPage.getByText('Project ownership transferred.')
      ).toBeVisible();

      const deletedSharedTitle = `Deleted shared plan ${suffix}`;
      const deletedSharedId = await createProject(deletedSharedTitle);
      const deletedSharedResource = `/api/project-planning/projects/${deletedSharedId}`;
      const deletedInvite = await ownerPage.request.post(
        `${deletedSharedResource}/invites`,
        { headers, data: { email: memberEmail } }
      );
      expect(deletedInvite.ok()).toBeTruthy();
      await memberPage.goto('/invitations');
      await memberPage.getByRole('button', { name: 'Accept' }).click();
      await expect(memberPage).toHaveURL(
        new RegExp(`[?&]project=${deletedSharedId}`)
      );
      await ownerPage.goto(`/projects?project=${deletedSharedId}`);
      await ownerPage
        .locator('lib-project-selector')
        .getByRole('button', { name: 'Delete', exact: true })
        .click();
      const projectDeletion = ownerPage.getByRole('alertdialog', {
        name: 'Delete Project?',
      });
      await projectDeletion
        .getByRole('button', { name: 'Delete Project', exact: true })
        .click();
      await expect(projectDeletion).toBeHidden();

      await ownerPage.goto('/settings');
      const exportRequest = ownerPage.waitForResponse(
        (response) =>
          response.url().endsWith('/api/authentication/account-export') &&
          response.request().method() === 'POST'
      );
      await rights.getByRole('button', { name: 'Request export' }).click();
      const exportResponse = await exportRequest;
      expect(
        exportResponse.ok(),
        `Export request HTTP ${exportResponse.status()}`
      ).toBeTruthy();
      await expect(
        rights.getByRole('button', { name: 'Download archive' })
      ).toBeVisible({ timeout: 60_000 });
      for (const width of [1280, 375]) {
        await ownerPage.setViewportSize({ width, height: 812 });
        const accessibility = await new AxeBuilder({ page: ownerPage })
          .include('lib-account-rights')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        expect(
          accessibility.violations.map(({ id, nodes }) => ({
            id,
            targets: nodes.map(({ target }) => target),
          })),
          `Account rights at ${width}px`
        ).toEqual([]);
      }
      await ownerPage.setViewportSize({ width: 1280, height: 812 });
      const downloadPromise = ownerPage.waitForEvent('download');
      await rights.getByRole('button', { name: 'Download archive' }).click();
      const download = await downloadPromise;
      await expect(download.failure()).resolves.toBeNull();
      const archivePath = test.info().outputPath(download.suggestedFilename());
      await download.saveAs(archivePath);
      expect(download.suggestedFilename()).toBe('account-export.tar');
      expect(
        (await readFile(archivePath)).includes(Buffer.from(deletedSharedTitle))
      ).toBe(true);
      await test.info().attach('forge-account-export', {
        path: archivePath,
        contentType: 'application/x-tar',
      });

      if (process.env['FORGE_SCREENSHOT_DIR']) {
        await rights.screenshot({
          path: `${process.env['FORGE_SCREENSHOT_DIR']}/forge-account-rights.png`,
        });
      }

      await rights.getByRole('button', { name: 'Delete account' }).click();
      const confirmation = ownerPage.getByRole('dialog', {
        name: 'Delete this account?',
      });
      await confirmation.getByLabel('Type DELETE to confirm').fill('DELETE');
      await confirmation
        .getByRole('button', { name: 'Permanently delete account' })
        .click();
      await expect(ownerPage).toHaveURL(/\/account-deletion/);
      await expect(
        ownerPage.locator('lib-account-deletion-status').getByRole('status')
      ).toContainText(
        'The confirmed account has been removed from application storage.',
        { timeout: 75_000 }
      );
      await ownerPage.setViewportSize({ width: 375, height: 812 });
      const statusAccessibility = await new AxeBuilder({ page: ownerPage })
        .include('lib-account-deletion-status')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        statusAccessibility.violations.map(({ id, nodes }) => ({
          id,
          targets: nodes.map(({ target }) => target),
        }))
      ).toEqual([]);
      if (process.env['FORGE_SCREENSHOT_DIR']) {
        await ownerPage.locator('lib-account-deletion-status').screenshot({
          path: `${process.env['FORGE_SCREENSHOT_DIR']}/forge-account-deletion-status.png`,
        });
      }

      const memberProject = await memberPage.request.get(sharedResource, {
        headers,
      });
      expect(
        memberProject.ok(),
        `Member project access HTTP ${memberProject.status()}`
      ).toBeTruthy();
      expect((await memberProject.json()).name).toBe(sharedTitle);
      await memberPage.goto(
        `/projects?project=${sharedProjectId}&task=${task.id}`
      );
      await expect(
        memberPage.getByRole('heading', { name: taskTitle })
      ).toBeVisible();
      const privateAccess = await memberPage.request.get(
        `/api/project-planning/projects/${privateProjectId}`,
        { headers }
      );
      expect([403, 404]).toContain(privateAccess.status());
      const deletedSharedAccess = await memberPage.request.get(
        deletedSharedResource,
        { headers }
      );
      expect([403, 404]).toContain(deletedSharedAccess.status());
      await expect
        .poll(
          async () =>
            (await ownerPage.request.get(sharedResource, { headers })).status(),
          { timeout: 30_000 }
        )
        .toBe(401);
    } finally {
      await Promise.all([ownerContext.close(), memberContext.close()]);
    }
  });
});
