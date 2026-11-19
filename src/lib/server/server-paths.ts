import fs from 'node:fs';
import path from 'node:path';

/**
 * Next's standalone server calls `process.chdir(__dirname)` at boot, so `process.cwd()` points
 * at `.next/standalone` in production. The Remotion composition is bundled from source files,
 * and its relative imports (`../../../lib/...`) only resolve against the project's `src` tree.
 * Walk up from the standalone directory to find the real source tree; keep the old cwd-based
 * fallback for layouts (e.g. Docker images) that ship no source tree.
 */
function resolveProjectRoot(): string {
  const cwd = process.cwd();
  const hasComposition = (root: string) =>
    fs.existsSync(path.join(root, 'src', 'components', 'remotion-composition', 'src', 'index.ts'));

  if (hasComposition(cwd)) return cwd;
  const projectRoot = path.resolve(cwd, '..', '..');
  if (hasComposition(projectRoot)) return projectRoot;
  return cwd;
}

const PROJECT_ROOT = resolveProjectRoot();

export const VIDEO_PPT_STORAGE_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), '.tmp', 'video-generation', 'ppt');
export const REMOTION_COMPOSITION_DIR = path.join(/* turbopackIgnore: true */ PROJECT_ROOT, 'src', 'components', 'remotion-composition');
