import { defineConfig } from '@playwright/test';
import journey from './playwright.journey.config';
export default defineConfig({
  ...journey,
  testDir: './operations',
  outputDir: '../../dist/test-results/video-operations',
});
