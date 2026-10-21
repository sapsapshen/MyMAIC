// Resolve the tsconfig "@/*" alias for `node --test`, which has no bundler.
import { statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC_ROOT = path.resolve(process.cwd(), 'src');
const EXTENSIONS = ['.ts', '.tsx', '.js', '.mjs', '.json'];
const INDEX_FILES = ['index.ts', 'index.tsx', 'index.js', 'index.mjs'];

function isFile(candidate) {
  try {
    return statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function resolveFile(basePath) {
  if (isFile(basePath)) return basePath;
  for (const extension of EXTENSIONS) {
    if (isFile(`${basePath}${extension}`)) return `${basePath}${extension}`;
  }
  for (const indexFile of INDEX_FILES) {
    const candidate = path.join(basePath, indexFile);
    if (isFile(candidate)) return candidate;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const resolved = resolveFile(path.join(SRC_ROOT, specifier.slice(2)));
    if (resolved) {
      return { url: pathToFileURL(resolved).href, shortCircuit: true };
    }
  }

  if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL) {
    const base = new URL(specifier, context.parentURL);
    if (base.protocol === 'file:') {
      const resolved = resolveFile(fileURLToPath(base));
      if (resolved) {
        return { url: pathToFileURL(resolved).href, shortCircuit: true };
      }
    }
  }

  // `next/server` is a CJS shim and Next ships no "exports" map, so Node's
  // ESM resolver refuses the extensionless subpath without this fallback.
  if (specifier.startsWith('next/')) {
    const candidate = path.resolve(process.cwd(), 'node_modules', 'next', `${specifier.slice('next/'.length)}.js`);
    if (isFile(candidate)) {
      return { url: pathToFileURL(candidate).href, shortCircuit: true };
    }
  }

  return nextResolve(specifier, context);
}
