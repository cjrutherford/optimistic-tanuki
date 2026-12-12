import { defineConfig, devices } from '@playwright/test';
import { workspaceRoot } from '@nx/devkit';
export default defineConfig({
  testDir: './acceptance',
  testMatch: 'homepage.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 30000,
  expect: { timeout: 8000 },
  reporter: [['list']],
  outputDir: '../../dist/.playwright/daylight-homepage',
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chrome',
    baseURL: 'http://127.0.0.1:19384',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node dist/apps/local-hub/server/server.mjs',
    cwd: workspaceRoot,
    url: 'http://127.0.0.1:19384/favicon.ico',
    reuseExistingServer: false,
    timeout: 30000,
    env: {
      PORT: '19384',
      GATEWAY_URL: 'http://127.0.0.1:9',
      GATEWAY_WS_URL: 'http://127.0.0.1:9',
      SSR_ALLOWED_HOSTS: '127.0.0.1,localhost',
    },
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
