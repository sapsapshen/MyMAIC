// 让 node 能直接加载仓库 src/ 下的 TS，并把 '@/xxx' 解析成 src/xxx(.ts|/index.ts)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC = path.resolve(process.env.QA_REPO_ROOT || '/data/mymaic', 'src') + path.sep;

export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) {
    const base = path.join(SRC, specifier.slice(2));
    const candidates = [base + '.ts', base + '.tsx', path.join(base, 'index.ts'), base];
    for (const candidate of candidates) {
      try {
        if (fs.statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      } catch { /* keep looking */ }
    }
  }
  return next(specifier, context);
}
