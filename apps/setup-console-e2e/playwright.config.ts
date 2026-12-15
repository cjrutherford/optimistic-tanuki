import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import { workspaceRoot } from '@nx/devkit';
import { resolvePlaywrightHeadless } from '../../e2e/playwright-headless';
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const baseURL = process.env['BASE_URL'] || 'http://localhost:8099';
const headless = resolvePlaywrightHeadless(!!process.env['CI']);
const accessToken =
  process.env['SETUP_CONSOLE_ACCESS_TOKEN'] || randomBytes(32).toString('hex');
// Worker processes must reuse the parent credential rather than generate another.
process.env['SETUP_CONSOLE_ACCESS_TOKEN'] = accessToken;
const testRoot =
  process.env['SETUP_CONSOLE_E2E_ROOT'] ||
  mkdtempSync(join(tmpdir(), 'ot-setup-e2e-'));
process.env['SETUP_CONSOLE_E2E_ROOT'] = testRoot;

export default defineConfig({
  ...nxE2EPreset(__filename, { testDir: './src' }),
  use: {
    baseURL,
    headless,
    trace: 'on-first-retry',
    httpCredentials: { username: 'setup', password: accessToken },
  },
  webServer: {
    command: 'node dist/apps/setup-console/server/server.mjs',
    // A TCP readiness check does not require exposing an unauthenticated API.
    port: 8099,
    cwd: workspaceRoot,
    env: {
      PORT: '8099',
      SETUP_CONSOLE_COMPILER_PATH: join(testRoot, 'missing-trial-compiler'),
      SETUP_CONSOLE_ADMIN_API_URL: 'http://127.0.0.1:1',
      SETUP_CONSOLE_ENABLED: 'true',
      SETUP_CONSOLE_ACCESS_TOKEN: accessToken,
      SETUP_WORKSPACE_ROOT: testRoot,
      ADMIN_API_DEPLOYMENT_PATH: join(
        testRoot,
        'ops/deployments/production.yaml'
      ),
      ADMIN_API_SECRETS_PATH: join(testRoot, '.secrets'),
    },
  },
  testDir: './src',
  globalTeardown: './global-teardown.ts',
  projects: [
    {
      name: 'Google Chrome',
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    },
  ],
});
