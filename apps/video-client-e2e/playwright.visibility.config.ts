import { defineConfig } from '@playwright/test';
import journey from './playwright.journey.config';
export default defineConfig({
  ...journey,
  testDir: './visibility',
  outputDir: '../../dist/test-results/video-visibility',
});
