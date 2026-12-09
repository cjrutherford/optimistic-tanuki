import { expect, test } from '@playwright/test';
import {
  readForgeEmailLink,
  registerAndSignIn,
  registerForgeAccount,
  signInToForge,
} from './forge-account.fixture';

test('Forge password recovery restores access and revokes the prior session', async ({
  page,
  browser,
  baseURL,
}) => {
  const mailbox = process.env['FORGE_TEST_MAILBOX'];
  test.skip(
    !mailbox,
    'Requires an isolated SMTP inbox with automatic verification disabled.'
  );
  test.setTimeout(65_000);
  const email = `forge-recovery-${Date.now()}@example.test`;
  const originalPassword = 'Password123!';
  const newPassword = 'NewPassword630!';
  await registerForgeAccount(page, email, originalPassword);
  const verification = await readForgeEmailLink(
    page,
    mailbox!,
    email,
    '/auth/verify'
  );
  const result = await page.request.post(
    '/api/authentication/email-verification/confirm',
    {
      data: {
        token: new URLSearchParams(verification.hash.slice(1)).get('token'),
      },
    }
  );
  expect(result.ok()).toBe(true);
  await signInToForge(page, email, originalPassword);
  const headers = {
    Origin: new URL(page.url()).origin,
    'x-ot-appscope': 'forgeofwill',
  };
  const session = '/api/authentication/session';
  expect((await page.request.get(session, { headers })).ok()).toBe(true);

  const recovery = await browser.newContext({ baseURL });
  try {
    const recoveryPage = await recovery.newPage();
    await recoveryPage.setViewportSize({ width: 375, height: 667 });
    await recoveryPage.goto('/login');
    await recoveryPage
      .locator('lib-text-input[formControlName="email"] input')
      .fill(email);
    await recoveryPage
      .getByRole('button', { name: 'Forgot password?' })
      .click();
    const reset = await readForgeEmailLink(
      recoveryPage,
      mailbox!,
      email,
      '/auth/reset-password'
    );
    await recoveryPage.goto(reset.toString());
    await recoveryPage
      .getByLabel('New password', { exact: true })
      .fill(newPassword);
    await recoveryPage
      .getByLabel('Confirm password', { exact: true })
      .fill(newPassword);
    await recoveryPage
      .getByRole('button', { name: 'Reset password', exact: true })
      .click();
    await expect(
      recoveryPage.getByRole('link', { name: 'Continue to sign in' })
    ).toBeVisible();
    expect((await page.request.get(session, { headers })).status()).toBe(401);
    await signInToForge(recoveryPage, email, newPassword);
    expect((await recoveryPage.request.get(session, { headers })).ok()).toBe(
      true
    );
    const restored = await recoveryPage.request.get(session, { headers });
    const originalAccountId = (await restored.json()).data.userId;
    expect(originalAccountId).toEqual(expect.any(String));
    expect(
      (
        await recoveryPage.request.post('/api/authentication/logout', {
          headers,
          data: {},
        })
      ).ok()
    ).toBe(true);
    expect(
      (await recoveryPage.request.get(session, { headers })).status()
    ).toBe(401);

    const secondEmail = `forge-account-switch-${Date.now()}@example.test`;
    await registerAndSignIn(recoveryPage, secondEmail, originalPassword);
    const switched = await recoveryPage.request.get(session, { headers });
    expect(switched.ok()).toBe(true);
    const switchedAccount = (await switched.json()).data;
    expect(switchedAccount.email).toBe(secondEmail);
    expect(switchedAccount.userId).not.toBe(originalAccountId);
  } finally {
    await recovery.close();
  }
});
