import { expect, test } from '@playwright/test';
import { registerAndSignIn } from './forge-account.fixture';

test('cancels an earlier project suggestion when the user switches projects', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await registerAndSignIn(
    page,
    `forge-navigation-${Date.now()}@example.test`,
    'Password123!'
  );
  const headers = {
    Origin: new URL(page.url()).origin,
    'x-ot-appscope': 'forgeofwill',
  };
  const projects = [];
  for (const name of ['Garden planning', 'Workshop planning']) {
    const response = await page.request.post('/api/project-planning/projects', {
      headers,
      data: {
        name,
        description: 'A synthetic project for navigation race acceptance.',
        members: [],
        startDate: new Date().toISOString(),
        status: 'PLANNING',
      },
    });
    expect(response.ok()).toBe(true);
    projects.push(await response.json());
  }
  const [garden, workshop] = projects;
  let releaseResponse!: () => void;
  const responseGate = new Promise<void>((resolve) => {
    releaseResponse = resolve;
  });
  const suggestionPath = `/api/project-planning/projects/${garden.id}/ai-proposals`;
  await page.route(`**${suggestionPath}`, async (route) => {
    await responseGate;
    await route
      .fulfill({
        json: {
          changes: [
            {
              id: 'old-proposal',
              operation: 'task.create',
              status: 'PENDING',
              payload: { title: 'Prepare the garden soil' },
            },
          ],
        },
      })
      .catch(() => undefined);
  });
  try {
    await page.goto(`/projects?project=${garden.id}`);
    const requested = page.waitForRequest((request) =>
      request.url().endsWith(suggestionPath)
    );
    await page.getByRole('button', { name: 'Ask for suggestions' }).click();
    await requested;
    await expect(
      page.getByRole('button', { name: 'Reading the project…' })
    ).toBeDisabled();
    const cancelled = page.waitForEvent('requestfailed', {
      predicate: (request) => request.url().endsWith(suggestionPath),
    });
    await page.getByLabel('Project', { exact: true }).selectOption(workshop.id);
    await cancelled;
    releaseResponse();
    await expect(
      page.getByRole('heading', { name: `Project Overview: ${workshop.name}` })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Ask for suggestions' })
    ).toBeEnabled();
    await expect(
      page.getByText('Prepare the garden soil', { exact: true })
    ).toHaveCount(0);
  } finally {
    releaseResponse();
    for (const project of projects) {
      const removed = await page.request.delete(
        `/api/project-planning/projects/${project.id}`,
        { headers }
      );
      expect(removed.ok()).toBe(true);
    }
  }
});
