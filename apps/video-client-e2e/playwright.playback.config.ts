import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './playback',
  outputDir: '../../dist/test-results/video-playback',
  workers: 1,
  retries: 0,
  reporter: 'list',
  projects: [
    {
      name: 'chrome',
      use: {
        browserName: 'chromium',
        channel: process.env['PLAYWRIGHT_CHANNEL'] || 'chrome',
      },
    },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
