import { expect, type Page } from '@playwright/test';
import { continueAsAdult } from '../../e2e/support/workspace-ui';

export async function registerForgeAccount(
  page: Page,
  email: string,
  password: string,
  lastName = 'Planner'
) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await expect(page).toHaveURL(/\/register$/);
  await continueAsAdult(page);
  await page
    .locator('lib-text-input[formControlName="firstName"] input')
    .fill('Forge');
  await page
    .locator('lib-text-input[formControlName="lastName"] input')
    .fill(lastName);
  await page
    .locator('lib-text-input[formControlName="email"] input')
    .fill(email);
  await page
    .locator('lib-text-input[formControlName="password"] input')
    .fill(password);
  await page
    .locator('lib-text-input[formControlName="confirmation"] input')
    .fill(password);
  const registration = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/authentication/register') &&
      response.request().method() === 'POST'
  );
  await page.getByRole('button', { name: /adventure/i }).click();
  const registrationResponse = await registration;
  const registrationError = registrationResponse.ok()
    ? null
    : await registrationResponse.json().catch(() => null);
  expect(
    registrationResponse.ok(),
    `Registration HTTP ${registrationResponse.status()}: ${
      registrationError?.message ?? registrationResponse.statusText()
    }`
  ).toBe(true);
  await expect(page).toHaveURL(/\/login$/);
}

export async function signInToForge(
  page: Page,
  email: string,
  password: string
) {
  await page.goto('/login');
  await page
    .locator('lib-text-input[formControlName="email"] input')
    .fill(email);
  await page
    .locator('lib-text-input[formControlName="password"] input')
    .fill(password);
  await page.getByRole('button', { name: /login/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
}

export async function registerAndSignIn(
  page: Page,
  email: string,
  password: string,
  lastName?: string
) {
  await registerForgeAccount(page, email, password, lastName);
  if (process.env['FORGE_TEST_REQUIRE_VERIFICATION'] === 'true') {
    const mailbox = process.env['FORGE_TEST_MAILBOX'];
    if (!mailbox) throw new Error('FORGE_TEST_MAILBOX is required.');
    const verification = await readForgeEmailLink(
      page,
      mailbox,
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
  }
  await signInToForge(page, email, password);
}

export async function readForgeEmailLink(
  page: Page,
  mailbox: string,
  email: string,
  path: '/auth/verify' | '/auth/reset-password'
): Promise<URL> {
  const search = new URL('/api/v1/search', mailbox);
  search.searchParams.set('query', `to:${email}`);
  let link: URL | undefined;
  await expect
    .poll(
      async () => {
        const inbox = await page.request.get(search.toString());
        if (!inbox.ok())
          throw new Error(`Test inbox returned HTTP ${inbox.status()}`);
        const messages: { ID: string }[] = (await inbox.json()).messages ?? [];
        for (const { ID } of messages) {
          const message = await page.request.get(
            new URL(`/api/v1/message/${ID}`, mailbox).toString()
          );
          if (!message.ok()) continue;
          const text = String((await message.json()).Text ?? '');
          for (const candidate of text.match(/https?:\/\/[^\s<>]+/g) ?? []) {
            const url = new URL(candidate);
            if (
              url.origin === new URL(page.url()).origin &&
              url.pathname === path &&
              url.hash.startsWith('#token=')
            ) {
              link = url;
              return true;
            }
          }
        }
        return false;
      },
      { timeout: 15_000 }
    )
    .toBe(true);
  if (!link) throw new Error('Expected a Forge email action link.');
  return link;
}
