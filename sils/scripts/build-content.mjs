// Compatibility entry point; content/ is the single source of truth.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
if (args.some(arg => arg !== '--check')) {
  console.error('Usage: node scripts/build-content.mjs [--check]');
  process.exit(1);
}
const script = resolve(import.meta.dirname, 'build-content.py');
const candidates = process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python'];
let result;
for (const command of candidates) {
  const commandArgs = command === 'py' ? ['-3', script, ...args] : [script, ...args];
  result = spawnSync(command, commandArgs, { stdio: 'inherit' });
  if (!result.error || result.error.code !== 'ENOENT') break;
}
if (result.error) {
  console.error('Python 3 is required to build chapter content:', result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
