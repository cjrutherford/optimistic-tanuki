import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './playback',
  outputDir: '../../dist/test-results/video-playback',
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { channel: process.env['PLAYWRIGHT_CHANNEL'] || 'chrome' },
});
