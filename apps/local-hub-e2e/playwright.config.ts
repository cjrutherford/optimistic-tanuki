import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';

const mobile = process.env['RR06_MOBILE'] === 'true';
const baseURL = process.env['BASE_URL'] || 'http://localhost:8087';
const skipServer =
  process.env['CI'] === 'true' ||
  process.env['E2E_DOCKER'] === 'true' ||
  process.env['SKIP_SERVER'] === 'true';

export default defineConfig({
  ...nxE2EPreset(__filename, { testDir: './src' }),
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    // No video: rendering one needs the ffmpeg binary, which the `ci`
    // configuration's `skipInstall` does not download, so every page test died
    // in `browserContext.newPage` with "Executable doesn't exist at
    // .../ffmpeg-linux". The trace and failure screenshot carry what a failure
    // needs.
    actionTimeout: 10000,
    navigationTimeout: 30000,
  },
  outputDir: './test-results',
  timeout: 60000,
  expect: {
    timeout: 10000,
  },
  webServer: skipServer
    ? undefined
    : {
        command: 'node ./node_modules/nx/bin/nx.js run local-hub:serve',
        url: 'http://localhost:4200',
        reuseExistingServer: !process.env['CI'],
        timeout: 120000,
      },
  projects: [
    {
      name: mobile ? 'mobile-chrome' : 'chromium',
      use: {
        ...devices[mobile ? 'Pixel 5' : 'Desktop Chrome'],
        channel: 'chrome',
        launchOptions: {
          args: [
            // Live authentication relies on Chrome sending the real Origin.
            ...(process.env['RR03_LIVE_STACK'] === 'true' ||
            process.env['RR06_LIVE_STACK'] === 'true'
              ? []
              : ['--disable-web-security']),
            // Seeded towns use picsum.photos placeholder images. When that site
            // stalls, page loads never reach "load" and whole suites time out
            // (seen 2026-11-13). Failing the lookup at once lets pages finish
            // loading; no test asserts on those images. Applies to every
            // context, including ones a spec creates with browser.newContext.
            '--host-resolver-rules=MAP picsum.photos ~NOTFOUND, MAP *.picsum.photos ~NOTFOUND',
          ],
        },
      },
    },
  ],
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  workers: process.env['CI'] ? 1 : undefined,
});
