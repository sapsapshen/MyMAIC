const { createRequire } = require('module');
const path = require('path');

const playwrightNodeModulesRoot = process.env.PLAYWRIGHT_NODE_MODULES;

if (!playwrightNodeModulesRoot) {
  throw new Error('PLAYWRIGHT_NODE_MODULES is required to load the Playwright test runner.');
}

const playwrightRequire = createRequire(path.join(playwrightNodeModulesRoot, '@playwright', 'test', 'package.json'));
const { defineConfig, devices } = playwrightRequire('@playwright/test');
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
  },
  webServer: {
    command: `MYMAIC_E2E_BYPASS_AUTH=1 sh -c "npm run build && npx next start --hostname 127.0.0.1 --port ${mentorRegressionPort}"`,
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