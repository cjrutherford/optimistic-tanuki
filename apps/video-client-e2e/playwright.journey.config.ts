import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './journey',
  outputDir: '../../dist/test-results/video-journey',
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 120000,
  use: {
    baseURL: 'http://localhost:8093',
    actionTimeout: 10000,
    channel: process.env['PLAYWRIGHT_CHANNEL'] || 'chrome',
  },
});
