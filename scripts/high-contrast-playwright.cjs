const { spawnSync } = require('child_process');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const playwrightCliPath = path.join(path.dirname(require.resolve('playwright/package.json')), 'cli.js');

const result = spawnSync(
  process.execPath,
  [
    playwrightCliPath,
    'test',
    'tests/playwright/high-contrast.spec.mjs',
    '--config=playwright.high-contrast.config.cjs',
    ...process.argv.slice(2),
  ],
  {
    cwd: projectRoot,
    env: {
      ...process.env,
      MYMAIC_E2E_BYPASS_AUTH: '1',
    },
    stdio: 'inherit',
  },
);

process.exit(typeof result.status === 'number' ? result.status : 1);
