const { defineConfig, devices } = require('playwright/test');
const mentorRegressionPort = 8891;

module.exports = defineConfig({
  testDir: './tests/playwright',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${mentorRegressionPort}`,
    trace: 'on-first-retry',
    launchOptions: {
      args: [
        '--no-sandbox',
        '--disable-gpu',
        '--disable-software-rasterizer',
        '--disable-crash-reporter',
        '--disable-breakpad',
        '--disable-extensions',
        '--disable-component-update',
        '--disable-features=CrashpadHandler',
      ],
    },
  },
  webServer: {
    command: `npx next start --hostname 127.0.0.1 --port ${mentorRegressionPort}`,
    url: `http://127.0.0.1:${mentorRegressionPort}/mentor`,
    reuseExistingServer: false,
    timeout: 300000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
