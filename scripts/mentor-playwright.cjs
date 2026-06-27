const { execSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const mode = process.argv[2] || 'test';
const extraArgs = process.argv.slice(3);

function resolvePlaywrightNodeModulesRoot() {
  return execSync(
    "npm exec --yes --package=@playwright/test@1.51.1 -- node -e \"const firstPath = (process.env.PATH || '').split(':')[0] || ''; process.stdout.write(firstPath.replace(/\\/\\.bin$/, ''))\"",
    {
      cwd: projectRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
      shell: '/bin/bash',
    },
  ).trim();
}

const playwrightNodeModulesRoot = resolvePlaywrightNodeModulesRoot();
const playwrightPackageRoot = path.join(playwrightNodeModulesRoot, '@playwright', 'test');
const playwrightCliPath = path.join(playwrightPackageRoot, 'cli.js');
const browsersPath = path.join(projectRoot, '.playwright-browsers');

fs.mkdirSync(browsersPath, { recursive: true });

const env = {
  ...process.env,
  PLAYWRIGHT_NODE_MODULES: playwrightNodeModulesRoot,
  PLAYWRIGHT_BROWSERS_PATH: browsersPath,
  ...(mode === 'test' ? { MYMAIC_E2E_BYPASS_AUTH: '1' } : {}),
};

const cliArgs = mode === 'install'
  ? ['install', 'chromium', ...extraArgs]
  : ['test', 'tests/playwright/mentor.regression.spec.cjs', '--config=playwright.config.cjs', ...extraArgs];

const result = spawnSync(process.execPath, [playwrightCliPath, ...cliArgs], {
  cwd: projectRoot,
  env,
  stdio: 'inherit',
});

if (typeof result.status === 'number') {
  process.exit(result.status);
}

process.exit(1);