/*
 * Writes the current substring-collision inventory to the guard's baseline file.
 * Run after deliberately fixing collisions to ratchet the baseline down:
 *
 *   node --experimental-strip-types scripts/refresh-substring-baseline.mts
 *
 * A LOWER count is progress and should be committed. A HIGHER count means new
 * collisions were introduced — revert, or fix them; never refresh to hide them.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SRC = join(HERE, '..', 'src');
const OUT = join(SRC, 'lib', 'guards', 'substring-collision-baseline.json');

const EXCLUDED_DIRS = new Set([
  'hyperframes',
  'remotion-composition',
  'node_modules',
  '.next',
  'tmp',
  '.local',
  'test-results',
  'playwright-report',
]);

function walk(dir, filter, out = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (EXCLUDED_DIRS.has(name)) continue;
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(full, filter, out);
    else if (filter(name)) out.push(full);
  }
  return out;
}

const allCss = walk(join(SRC), (n) => n.endsWith('.css'));
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

const moduleClasses = new Set();
for (const file of allCss.filter((f) => f.endsWith('.module.css'))) {
  const base = file.split(sep).pop().replace(/\.module\.css$/, '').replace(/-/g, '_');
  for (const m of readFileSync(file, 'utf8').matchAll(/\.([A-Za-z_][A-Za-z0-9_-]*)/g)) {
    moduleClasses.add(`${base}_${m[1]}`.replace(/__[A-Za-z0-9]{5,}$/, ''));
  }
}

const collisions = [];
const seen = new Set();
for (const file of allCss.filter((f) => !f.endsWith('.module.css'))) {
  const rel = relative(SRC, file).split(sep).join('/');
  const css = stripComments(readFileSync(file, 'utf8'));
  for (const m of css.matchAll(/\[class\*=["']([^"']+)["']\]/g)) {
    // Distinguish `[class*="x"]` from an attribute selector such as
    // `input[type="search"]`, whose `*` quantifier matches the same pattern.
    // The match starts at `[`, and `class` follows it.
    if (!css.startsWith('class', m.index + 1)) continue;
    const needle = m[1];
    const key = `${rel}::${needle}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const cls of moduleClasses) {
      if (cls.includes(needle)) collisions.push(`${rel}  [class*="${needle}"]  ->  ${cls}`);
    }
  }
}

collisions.sort();

const payload = {
  $comment:
    'Known legacy substring-selector collisions with CSS-module class names. ' +
    'Frozen baseline: the guard fails only on collisions NOT listed here. ' +
    'Shrink it as surfaces are migrated; never grow it.',
  generatedFor: 'src/lib/guards/substring-selector-collision.test.ts',
  count: collisions.length,
  collisions,
};

writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`wrote ${collisions.length} baseline entries -> ${relative(SRC, OUT)}`);
