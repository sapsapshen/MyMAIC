const { spawn, spawnSync } = require('child_process');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const build = spawnSync(npmCommand, ['run', 'build'], {
  cwd: projectRoot,
  env: { ...process.env, MYMAIC_E2E_BYPASS_AUTH: '1' },
  shell: process.platform === 'win32',
  stdio: 'inherit',
});

if (build.status !== 0) process.exit(build.status || 1);

const nextCli = path.join(path.dirname(require.resolve('next/package.json')), 'dist', 'bin', 'next');
const server = spawn(process.execPath, [nextCli, 'start', '--hostname', '127.0.0.1', '--port', '8892'], {
  cwd: projectRoot,
  env: { ...process.env, MYMAIC_E2E_BYPASS_AUTH: '1' },
  stdio: 'inherit',
});

server.on('exit', (code) => process.exit(code || 0));
