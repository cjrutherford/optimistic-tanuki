import { expect, test } from '@playwright/test';
import {
  readForgeEmailLink,
  registerForgeAccount,
  signInToForge,
} from './forge-account.fixture';

test.describe('Forge forum access', () => {
  test('allows an anonymous visitor to read seeded topics', async ({
    page,
  }) => {
    const topicsResponsePromise = page.waitForResponse(
      (response) =>
        response.url().includes('/api/forum/topics') &&
        response.request().method() === 'GET'
    );

    await page.goto('/forum');
    const topicsResponse = await topicsResponsePromise;
    const topics = (await topicsResponse.json()) as Array<{
      title: string;
      appScope: string;
    }>;

    expect(
      topicsResponse.ok(),
      `forum topics request failed: ${topicsResponse.status()} ${topicsResponse.url()}`
    ).toBeTruthy();
    expect(topics.map((topic) => topic.title)).toEqual(
      expect.arrayContaining([
        'Project Execution',
        'Risks, Decisions, and Lessons Learned',
      ])
    );
    expect(
      topics.every((topic) => topic.appScope === 'forgeofwill')
    ).toBeTruthy();
    expect(topics.map((topic) => topic.title)).not.toContain(
      'Community Introductions'
    );
    await expect(page).toHaveURL(/\/forum/);
    await expect(page.getByText('Project Execution')).toBeVisible();
    await expect(
      page.getByText('Risks, Decisions, and Lessons Learned')
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Create New Topic' })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Create New Thread' })
    ).toHaveCount(0);
  });

  test('opens a seeded topic and loads its scoped thread list', async ({
    page,
  }) => {
    await page.goto('/forum');
    const topicCard = page.getByText('Project Execution', { exact: true });
    await expect(topicCard).toBeVisible();

    const threadsResponsePromise = page.waitForResponse(
      (response) =>
        response.url().includes('/api/forum/topic/') &&
        response.url().endsWith('/threads') &&
        response.request().method() === 'GET'
    );
    await topicCard.click();
    const threadsResponse = await threadsResponsePromise;

    expect(threadsResponse.status()).toBe(200);
    await expect(page).toHaveURL(/\/forum\/topic\/[0-9a-f-]+$/);
    await expect(page.getByText('No threads in this topic yet.')).toBeVisible();
  });
});

test('Forge email-verified accounts can start threads and reply', async ({
  page,
}) => {
  const mailbox = process.env['FORGE_TEST_MAILBOX'];
  test.skip(!mailbox, 'Requires an isolated SMTP inbox.');
  test.setTimeout(45_000);
  const email = `forge-forum-verified-${Date.now()}@example.test`;
  await registerForgeAccount(page, email, 'Password123!');
  const headers = {
    Origin: new URL(page.url()).origin,
    'x-ot-appscope': 'forgeofwill',
  };
  const verification = await readForgeEmailLink(
    page,
    mailbox!,
    email,
    '/auth/verify'
  );
  const token = new URLSearchParams(verification.hash.slice(1)).get('token');
  const confirmation = await page.request.post(
    '/api/authentication/email-verification/confirm',
    {
      headers,
      data: { token },
    }
  );
  expect(confirmation.ok()).toBe(true);
  await signInToForge(page, email, 'Password123!');
  await page.goto('/forum');
  await page.getByRole('button', { name: 'Create New Thread' }).click();
  const form = page.locator('lib-create-thread');
  await form.locator('select').first().selectOption({
    label: 'Risks, Decisions, and Lessons Learned',
  });
  const title = `Verified prototype review ${Date.now()}`;
  await form.locator('input[placeholder="Thread Title"]').fill(title);
  await form
    .locator('input[placeholder="Description"]')
    .fill('Review the first paper prototype.');
  await form
    .locator('[contenteditable="true"]')
    .fill('What would make the next step clearer?');
  await form
    .getByRole('button', { name: 'Create Thread', exact: true })
    .click();
  await expect(page).toHaveURL(/\/forum\/thread\//);
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();

  const reply = 'Keep the next action near the top.';
  await page.getByRole('button', { name: 'New Post', exact: true }).click();
  await page
    .locator('lib-compose-forum-post [contenteditable="true"]')
    .fill(reply);
  await page.getByRole('button', { name: 'Post to Forum' }).click();
  await expect(page.getByText(reply, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(reply, { exact: true })).toBeVisible();
});
