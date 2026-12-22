import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { registerAndSignIn } from './forge-account.fixture';

test('announces authenticated task controls and reminder feedback through Orca', async ({
  page,
}) => {
  test.skip(
    process.env['FORGE_SCREEN_READER'] !== 'true',
    'Requires an isolated Orca session.'
  );
  test.setTimeout(90_000);
  const keyboard = process.env['FORGE_SCREEN_READER_KEYBOARD'];
  expect(keyboard).toBeTruthy();
  const nativeKeys = (...keys: string[]) => {
    execFileSync(keyboard!, [
      'key',
      '--clearmodifiers',
      '--delay',
      '150',
      ...keys,
    ]);
  };
  const speechLog = process.env['FORGE_SCREEN_READER_LOG'];
  expect(speechLog).toBeTruthy();
  const announced = async (text: string) => {
    await expect
      .poll(
        () => {
          try {
            return readFileSync(speechLog!, 'utf8')
              .split('\n')
              .some(
                (line) => line.includes('SPEECH OUTPUT:') && line.includes(text)
              );
          } catch {
            return false;
          }
        },
        { message: `Orca announces ${text}`, timeout: 12_000 }
      )
      .toBe(true);
  };
  await registerAndSignIn(
    page,
    `forge-screen-reader-${Date.now()}@example.test`,
    'Password123!'
  );
  const headers = {
    Origin: new URL(page.url()).origin,
    'x-ot-appscope': 'forgeofwill',
  };
  const created = await page.request.post('/api/project-planning/projects', {
    headers,
    data: {
      name: 'Accessible garden',
      description: 'Plan the next small step for a community garden.',
      members: [],
      startDate: new Date().toISOString(),
      status: 'PLANNING',
    },
  });
  expect(created.ok()).toBe(true);
  const project = await created.json();
  try {
    const taskResponse = await page.request.post(
      '/api/project-planning/tasks',
      {
        headers,
        data: {
          projectId: project.id,
          title: 'Sketch the garden beds',
          description: 'Draw three garden beds on paper.',
          status: 'TODO',
          priority: 'MEDIUM',
        },
      }
    );
    expect(taskResponse.ok()).toBe(true);
    const task = await taskResponse.json();
    await page.goto(`/projects?project=${project.id}&task=${task.id}`);
    const status = page.getByLabel('Task status', { exact: true });
    const window = execFileSync(
      keyboard!,
      ['search', '--onlyvisible', '--class', 'google-chrome'],
      { encoding: 'utf8' }
    )
      .trim()
      .split('\n')[0];
    execFileSync(keyboard!, ['windowfocus', '--sync', window]);
    await page.getByLabel('Assignee', { exact: true }).focus();
    await announced('Assignee');
    nativeKeys('shift+Tab');
    await expect(status).toBeFocused();
    await announced('Task status');
    nativeKeys('Down');
    await expect(status).toHaveValue('IN_PROGRESS');
    await expect(status).toBeFocused();
    await announced('In progress');
    const reminder = page.getByLabel('Remind me at (local time)');
    await reminder.focus();
    await announced('Remind me at');
    await reminder.fill('2030-05-03T10:00');
    await page.getByRole('button', { name: 'Email me a reminder' }).focus();
    await announced('Email me a reminder');
    nativeKeys('Return');
    await expect(
      page
        .locator('app-task-reminder')
        .getByText('Email scheduled for', { exact: false })
    ).toBeVisible();
    await announced('Email scheduled for');
    await page
      .getByRole('button', { name: 'Cancel reminder', exact: true })
      .focus();
    await announced('Cancel reminder');
    nativeKeys('Return');
    await expect(
      page.getByRole('button', { name: 'Cancel reminder', exact: true })
    ).toHaveCount(0);
  } finally {
    const removed = await page.request.delete(
      `/api/project-planning/projects/${project.id}`,
      { headers }
    );
    expect(removed.ok()).toBe(true);
  }
});
