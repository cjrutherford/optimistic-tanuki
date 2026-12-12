import { defineConfig, devices } from '@playwright/test';
import { workspaceRoot } from '@nx/devkit';
const port = Number(process.env['STORE_ACCEPTANCE_PORT'] || 18185);
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: './acceptance',
  testMatch: 'cart-acceptance.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30000,
  expect: { timeout: 8000 },
  reporter: [['list']],
  outputDir: '../../dist/.playwright/store-cart-acceptance',
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chrome',
    headless: true,
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    cwd: workspaceRoot,
    command: 'node apps/store-client-e2e/acceptance/server.cjs',
    url: baseURL + '/catalog',
    reuseExistingServer: false,
    timeout: 30000,
    env: { STORE_ACCEPTANCE_PORT: String(port) },
  },
  projects: [
    { name: 'desktop' },
    {
      name: 'mobile',
      use: {
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
