import path from 'node:path';

/**
 * Runtime JSON state (sessions, profiles, tutor sessions, the companion ledger) must live
 * outside the build output.
 *
 * `output: 'standalone'` ships a `server.js` that calls `process.chdir(__dirname)`, so at
 * runtime `process.cwd()` is `.next/standalone` — anything written under `cwd/data` is
 * deleted the next time `next build` regenerates that directory. MYMAIC_DATA_DIR points at
 * `/data/mymaic/.runtime/data` instead, which no build touches.
 */
const DEFAULT_DATA_DIR = path.join(process.cwd(), 'data');

export const DATA_DIR = process.env.MYMAIC_DATA_DIR?.trim() || DEFAULT_DATA_DIR;

export function dataPath(...segments: string[]) {
  return path.join(DATA_DIR, ...segments);
}
