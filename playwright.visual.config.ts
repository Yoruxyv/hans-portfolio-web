import { defineConfig } from '@playwright/test';
import portfolio from './playwright.config.ts';

export default defineConfig({
  ...portfolio,
  testDir: './tests/visual',
  outputDir: 'test-results/visual',
  snapshotPathTemplate: '{testDir}/snapshots/{arg}{ext}',
  updateSnapshots: 'none',
  workers: 1,
  use: {
    ...portfolio.use,
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  },
  projects: [{ name: 'visual-chromium', use: { browserName: 'chromium' } }],
  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      scale: 'css',
      maxDiffPixels: 0,
      threshold: 0.1,
    },
  },
});
