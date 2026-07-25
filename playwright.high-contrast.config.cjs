const { defineConfig, devices } = require('playwright/test');
const highContrastPort = 8892;

module.exports = defineConfig({
  testDir: './tests/playwright',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${highContrastPort}`,
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'node scripts/high-contrast-server.cjs',
    url: `http://127.0.0.1:${highContrastPort}/`,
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
