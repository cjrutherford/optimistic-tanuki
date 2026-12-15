import { test, expect } from '@playwright/test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { workspaceRoot } from '@nx/devkit';

test.describe.serial('Fresh local Setup Console', () => {
  test('requires authentication before exposing setup APIs', async ({
    baseURL,
  }) => {
    // Playwright request contexts inherit configured httpCredentials. Use Node
    // fetch to make a genuinely anonymous request instead of reusing those defaults.
    expect((await fetch(new URL('/api/setup/secrets', baseURL))).status).toBe(
      401
    );
    expect(
      (
        await fetch(new URL('/api/setup/state', baseURL), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status
    ).toBe(401);
  });

  test('starts an empty installation at step zero', async ({ request }) => {
    const status = await request.get('/api/setup/status');
    expect(status.ok()).toBeTruthy();
    expect(await status.json()).toMatchObject({
      configured: false,
      phase: 'setup',
      wizardStep: 0,
    });
    const state = await request.get('/api/setup/state');
    expect(await state.json()).toEqual({ success: false, data: null });
  });

  test('opens the actual fresh wizard with authenticated browser requests', async ({
    page,
  }) => {
    const serverErrors: string[] = [];
    page.on('response', (response) => {
      if (response.status() >= 500) serverErrors.push(response.url());
    });
    await page.goto('/');
    await expect(
      page.getByText('Environment & Platform Identity', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('Reconnecting to setup server...', { exact: true })
    ).not.toBeVisible();
    expect(serverErrors).toEqual([]);
    await page.screenshot({
      path: 'dist/.playwright/setup-console-fresh.png',
      fullPage: true,
    });
  });

  test('authors all seven pages with Core Compose defaults and preserves later opt-ins', async ({
    page,
    request,
  }) => {
    const advance = async (step: number) => {
      await expect(page.locator('.step-guide-eyebrow')).toHaveText(
        'Step ' + step
      );
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
    };
    await page.goto('/');
    await advance(1);
    await advance(2);
    await expect(page.locator('.step-guide-eyebrow')).toHaveText('Step 3');
    const read = async () =>
      (await (await request.get('/api/setup/state')).json()).data;
    const saved = await read();
    expect(
      saved.apps.map((app: { appId: string }) => app.appId).sort()
    ).toEqual(['owner-console']);
    expect(saved.oauth).toMatchObject({
      enabled: false,
      bridgeAppId: 'owner-console',
    });
    expect(saved.environment.services.sort()).toEqual([
      'authentication',
      'gateway',
      'owner-console',
      'permissions',
      'profile',
    ]);
    await advance(3);
    await advance(4);
    await expect(page.locator('.step-guide-eyebrow')).toHaveText('Step 5');
    const pass = 'Fixture-only-' + Date.now() + '!';
    for (const [id, value] of Object.entries({
      operatorName: 'Trial Operator',
      operatorEmail: 'trial@example.invalid',
      operatorPassword: pass,
      operatorPasswordConfirm: pass,
    })) {
      await page.locator('#' + id + ' input').fill(value);
    }
    await page.getByRole('button', { name: 'Save & Continue' }).click();
    await advance(6);
    await expect(page.locator('.step-guide-eyebrow')).toHaveText('Step 7');
    expect((await read()).wizard.currentStep).toBe(6);
    expect(
      (await (await request.get('/api/setup/operator')).json()).saved
    ).toBe(true);
    await page
      .getByRole('button', { name: 'Deploy & Launch Platform' })
      .click();
    await expect(
      page.getByText('admin-env binary not found', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Retry from build' })
    ).toBeEnabled();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await advance(6);
    await expect(
      page.getByRole('button', { name: 'Deploy & Launch Platform' })
    ).toBeEnabled();
    const reloaded = page.waitForResponse(
      (r) =>
        r.url().includes('/api/setup/state') && r.request().method() === 'GET'
    );
    await page.reload();
    await reloaded;
    await advance(1);
    await page
      .locator('label.service-item')
      .filter({ hasText: 'Signal House' })
      .click();
    await advance(2);
    await expect(page.locator('.step-guide-eyebrow')).toHaveText('Step 3');
    const restored = page.waitForResponse(
      (r) =>
        r.url().includes('/api/setup/state') && r.request().method() === 'GET'
    );
    await page.reload();
    await restored;
    await advance(1);
    await advance(2);
    await expect(page.locator('.step-guide-eyebrow')).toHaveText('Step 3');
    expect(
      (await read()).apps.map((app: { appId: string }) => app.appId).sort()
    ).toEqual(['owner-console', 'video-platform']);
  });

  test('returns 404 for unsupported APIs without handing consumed bodies to SSR', async ({
    request,
  }) => {
    expect(
      (
        await request.post('/api/optional-telemetry', {
          data: { fixture: true },
        })
      ).status()
    ).toBe(404);
    expect((await request.get('/api/registry/apps')).status()).toBe(404);
  });

  test('saves and reloads a real isolated configuration', async ({
    request,
  }) => {
    const config = {
      version: 'v1alpha1',
      environment: {
        name: 'production',
        namespace: 'p01-fixture',
        targets: ['compose'],
        composeMode: 'build',
        provider: 'local',
        imageOwner: '',
        defaultTag: 'latest',
        infra: [],
        capabilities: [],
        services: [],
      },
      services: [],
      apps: [],
      wizard: { currentStep: 1 },
    };
    const saved = await request.put('/api/setup/state', { data: config });
    expect(saved.ok()).toBeTruthy();
    expect(await saved.json()).toMatchObject({ success: true });
    const loaded = await request.get('/api/setup/state');
    expect(await loaded.json()).toMatchObject({
      success: true,
      data: {
        version: 'v1alpha1',
        environment: { namespace: 'p01-fixture' },
        wizard: { currentStep: 1 },
      },
    });
  });

  test('blocks Kubernetes and mixed targets before any Compose or activation action', async ({
    request,
  }) => {
    const config = (await (await request.get('/api/setup/state')).json()).data;
    for (const targets of [['k8s'], ['compose', 'k8s']]) {
      const response = await request.put('/api/setup/state', {
        data: { ...config, environment: { ...config.environment, targets } },
      });
      expect(response.ok()).toBeTruthy();
      for (const phase of [
        'build',
        'infra',
        'db',
        'deploy',
        'deploy-all',
        'activate',
      ]) {
        const denied = await request.post('/api/setup/' + phase, { data: {} });
        expect(denied.status()).toBe(409);
        expect(await denied.json()).toMatchObject({
          success: false,
          message: 'Setup Console launches Docker Compose only.',
        });
      }
    }
  });

  test('denies cross-origin mutations even with valid credentials', async ({
    request,
  }) => {
    const response = await request.put('/api/setup/secrets', {
      headers: { Origin: 'https://attacker.example' },
      data: { forbidden: 'fixture' },
    });
    expect(response.status()).toBe(403);
  });
});

test('first-install, disposable Docker deployment, reconfigure, credential rotation and stop', async () => {
  test.setTimeout(120000);
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [join(workspaceRoot, 'apps/setup-console-e2e/acceptance/lifecycle.cjs')],
    { cwd: workspaceRoot, timeout: 90000, maxBuffer: 1024 * 1024 }
  );
  expect(stdout.match(/^PASS /gm)).toHaveLength(7);
});
