import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Ensure the process temp directory exists before creating temp entries.
 *
 * TMPDIR/TMP/TEMP may point at an app-managed directory (e.g.
 * `/data/mymaic/.runtime/system-tmp` on the production server) that can be
 * wiped by a fresh deploy. `fs.mkdtemp` requires the parent to exist, so
 * create it recursively first — no-op when it already exists.
 */
// Resolve the env overrides explicitly instead of relying on os.tmpdir() alone:
// @vercel/nft evaluates os.tmpdir() at build time and turns the recursive mkdir
// into a glob over the machine's entire temp directory (which can be unreadable).
function resolveSystemTmpDir(): string {
  const configured = process.env.TMPDIR?.trim() || process.env.TMP?.trim() || process.env.TEMP?.trim();
  return configured || os.tmpdir();
}

export async function ensureSystemTmpDir(): Promise<string> {
  const base = resolveSystemTmpDir();
  await fs.mkdir(base, { recursive: true });
  return base;
}

/** mkdtemp under the ensured system temp dir. */
export async function makeSystemTmpDir(prefix: string): Promise<string> {
  const base = await ensureSystemTmpDir();
  return fs.mkdtemp(path.join(base, prefix));
}
