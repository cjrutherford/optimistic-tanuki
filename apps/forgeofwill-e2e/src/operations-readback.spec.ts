import { expect, test } from '@playwright/test';
import { registerAndSignIn } from './forge-account.fixture';

test('keeps authenticated project reads consistent under concurrent requests', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const projectTitle = `Concurrent planning ${Date.now()}`;
  await registerAndSignIn(
    page,
    `forge-load-${Date.now()}@example.test`,
    'Password123!'
  );
  const headers = {
    Origin: new URL(page.url()).origin,
    'x-ot-appscope': 'forgeofwill',
  };
  const created = await page.request.post('/api/project-planning/projects', {
    headers,
    data: {
      name: projectTitle,
      description:
        'A synthetic project for a bounded concurrent-read rehearsal.',
      members: [],
      startDate: new Date().toISOString(),
      status: 'PLANNING',
    },
  });
  expect(created.ok(), `Create HTTP ${created.status()}`).toBe(true);
  const project = await created.json();
  const resource = `/api/project-planning/projects/${project.id}`;
  const latencies: number[] = [];
  try {
    await Promise.all(
      Array.from({ length: 5 }, async () => {
        for (let index = 0; index < 20; index += 1) {
          const started = Date.now();
          const response = await page.request.get(resource, {
            headers,
            timeout: 15_000,
          });
          expect(response.status()).toBe(200);
          expect(await response.json()).toMatchObject({
            id: project.id,
            name: projectTitle,
          });
          latencies.push(Date.now() - started);
        }
      })
    );
    latencies.sort((left, right) => left - right);
    const result = {
      projectTitle,
      concurrency: 5,
      successfulReads: latencies.length,
      medianMs: latencies[Math.floor(latencies.length / 2)],
      p95Ms: latencies[Math.ceil(latencies.length * 0.95) - 1],
      maximumMs: latencies[latencies.length - 1],
    };
    expect(result.successfulReads).toBe(100);
    console.log(JSON.stringify(result));
    await test.info().attach('concurrent-project-reads', {
      contentType: 'application/json',
      body: JSON.stringify(result),
    });
  } finally {
    const removed = await page.request.delete(resource, { headers });
    expect(removed.ok()).toBe(true);
  }
});
