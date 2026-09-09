const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const mode = process.argv[2] || 'test';
const extraArgs = process.argv.slice(3);

const playwrightPackageRoot = path.dirname(require.resolve('playwright/package.json'));
const playwrightCliPath = path.join(playwrightPackageRoot, 'cli.js');
const browsersPath = path.join(projectRoot, '.playwright-browsers');
const npmCliPath = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');

fs.mkdirSync(browsersPath, { recursive: true });

const env = {
  ...process.env,
  PLAYWRIGHT_BROWSERS_PATH: browsersPath,
  ...(mode === 'test' ? { MYMAIC_E2E_BYPASS_AUTH: '1' } : {}),
};

if (mode === 'test') {
  const buildResult = spawnSync(
    fs.existsSync(npmCliPath) ? process.execPath : (process.platform === 'win32' ? 'cmd.exe' : 'npm'),
    fs.existsSync(npmCliPath) ? [npmCliPath, 'run', 'build'] : (process.platform === 'win32' ? ['/d', '/s', '/c', 'npm run build'] : ['run', 'build']),
    { cwd: projectRoot, env, stdio: 'inherit' },
  );

  if (buildResult.status !== 0) {
    process.exit(typeof buildResult.status === 'number' ? buildResult.status : 1);
  }
}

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
