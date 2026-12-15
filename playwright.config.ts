import { defineConfig, devices } from '@playwright/test';
import { portfolioPreviewPort, siteBase } from './scripts/build/site-base.ts';

const baseURL = `http://127.0.0.1:${portfolioPreviewPort}${siteBase(process.env.PORTFOLIO_BASE)}`;
const executablePath = process.env.PORTFOLIO_CHROME;
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  timeout: 45_000,
  reporter: 'line',
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: 'npx --no-install tsx scripts/build/serve.ts',
    url: baseURL,
    timeout: 30_000,
    reuseExistingServer: false,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          ...(executablePath ? { executablePath } : {}),
          args: ['--enable-unsafe-swiftshader'],
        },
      },
    },
    {
      name: 'firefox',
      testMatch: [
        'compatibility.spec.ts',
        'nursery-loading.spec.ts',
        'visitor.spec.ts',
        'moonkeeper.spec.ts',
        'wind.spec.ts',
        'train.spec.ts',
      ],
      use: devices['Desktop Firefox'],
    },
    {
      name: 'webkit',
      testMatch: [
        'encounters.spec.ts',
        'compatibility.spec.ts',
        'nursery-loading.spec.ts',
        'visitor.spec.ts',
        'moonkeeper.spec.ts',
        'wind.spec.ts',
        'train.spec.ts',
      ],
      use: devices['Desktop Safari'],
    },
  ],
});
