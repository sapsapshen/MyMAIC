/**
 * Substring-selector collision guard.
 *
 * The legacy stylesheets select with substring attribute selectors
 * (`[class*="alert"]`, `[class*="dashboard"]`, `[class*="stat"]`). CSS Modules
 * names classes `<file>_<name>__<hash>`, so a substring written for one legacy
 * element also matches every module class in that file �?and silently repaints
 * it. Real damage found in the 2026-10-09 sweep:
 *
 *   - `[class*="dashboard"]` painted `--color-bg` onto all 27 `dashboard_*`
 *     module classes, which made every chart bar the same colour as the page
 *     and erased the activity chart entirely.
 *   - `[class*="dash"] :is(.stat-card, [class*="stat"])` wrapped each of a stat
 *     card's icon, value and label in its own bordered pill.
 *   - `[class*="alert"]` matched Lucide's `lucide-circle-alert` class, giving a
 *     20px icon `padding: 16px 20px` and a border �?it rendered 42x34.
 *
 * The previous sweep fixed these instances one at a time and left the pattern
 * in place, so they recurred. This test makes the pattern itself the failure.
 *
 * Two rules, both enforced below:
 *   1. A legacy (non-module) stylesheet must not substring-match a CSS-module
 *      class name.
 *   2. A legacy stylesheet must not substring-match a third-party class prefix
 *      the app renders, above all `lucide-`.
 *
 * Both allow an explicit opt-out for the rare legitimate case.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, type Stats } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SRC = join(HERE, '..', '..');
const CSS_ROOT = join(SRC, 'app', 'styles');
const MODULE_ROOT = join(SRC, 'components');

/**
 * Directories that carry no app chrome and must not be scanned: vendored code,
 * build output, and the `tmp/` tree (which holds stylesheet backups and audit
 * scratch files �?scanning those reports collisions that cannot reach a browser).
 */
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

/**
 * Third-party class prefixes the app renders. Lucide emits `lucide-<kebab-name>`
 * on every icon, so any legacy substring that is a word-fragment of an icon name
 * will capture the icon and repaint it.
 */
const THIRD_PARTY_PREFIXES = ['lucide-'];

/**
 * The icon components the app actually imports, read from the source rather
 * than a hardcoded list �?a hardcoded list goes stale and silently stops
 * protecting. Only the kebab-cased DOM class matters for matching, so the
 * PascalCase import name is lowercased to the form Lucide renders.
 */
function lucideIconNames(): string[] {
  const names = new Set<string>();
  for (const file of walk(join(SRC), (n: string) => n.endsWith('.tsx'))) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]lucide-react['"]/g)) {
      for (const raw of (m[1] ?? '').split(',')) {
        const name = raw.trim().split(/\s+as\s+/)[0]?.trim() ?? '';
        if (!/^[A-Z][A-Za-z0-9]*$/.test(name)) continue;
        // Lucide's DOM class is the kebab-cased name: CircleAlert ->
        // lucide-circle-alert.
        names.add(name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase());
      }
    }
  }
  return [...names];
}

function walk(dir: string, filter: (name: string) => boolean, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (EXCLUDED_DIRS.has(name)) continue;
    const full = join(dir, name);
    let st: Stats;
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

const allCss: string[] = walk(join(SRC), (n: string) => n.endsWith('.css'));

/** Strip comments �?these files document the very selectors being hunted. */
const stripComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');

/**
 * CSS Modules hashes the file's basename into the class it exports:
 * `foo-bar.module.css` �?`foo_bar_name__hash`. Mirror that so the guard
 * reasons about the class names that actually reach the DOM.
 */
function moduleClassNames(): Map<string, string> {
  const names = new Map<string, string>();
  for (const file of allCss.filter((f) => f.endsWith('.module.css'))) {
    const base = (file.split(sep).pop() ?? file).replace(/\.module\.css$/, '').replace(/-/g, '_');
    const css = readFileSync(file, 'utf8');
    for (const m of css.matchAll(/\.([A-Za-z_][A-Za-z0-9_-]*)/g)) {
      // The class that reaches the DOM is `<base>_<name>__<hash>`. The hash is
      // build-specific and irrelevant to a substring collision, but stripping it
      // is only safe when it is genuinely a trailing hash segment �?so require a
      // separator before it rather than trimming any long alphanumeric tail
      // (which would also eat legitimate names like `statValue`).
      const full = `${base}_${m[1]}`;
      const stable = full.replace(/__[A-Za-z0-9]{5,}$/, '');
      if (!names.has(stable)) names.set(stable, relative(SRC, file));
    }
  }
  return names;
}

/**
 * Every substring attribute selector declared outside a CSS module.
 *
 * Parsed per line rather than per rule: these files are minified into
 * single-line rules with nested `:is(...)` groups, and a brace-matching
 * regex mis-parses them. A substring selector is dangerous based on its own
 * text, so scanning for the occurrence and then reading backwards to the start
 * of its selector is both simpler and harder to get wrong.
 */
function legacySubstringSelectors() {
  const found = [];
  for (const file of allCss.filter((f) => !f.endsWith('.module.css'))) {
    const rel = relative(SRC, file).split(sep).join('/');
    const css = stripComments(readFileSync(file, 'utf8'));

    for (const m of css.matchAll(/\[class\*=["']([^"']+)["']\]/g)) {
      // The match begins at `[`, and `class` sits immediately after it. That is
      // what distinguishes a class substring from an attribute selector such as
      // `input[type="search"]`, whose `*` quantifier matches the same pattern.
      if (!css.startsWith('class', m.index + 1)) continue;

      /*
       * Recover the full compound selector this occurrence belongs to.
       *
       * These files are minified into long single-line rules. Boundaries are
       * `{`, `}` and `;` ONLY �?never `,`. A comma appears inside functional
       * pseudo-classes (`:is(a, b, c)`), so stopping at one truncates
       * `... :is([class*="card"], [class*="panel"], �?:not(svg *)` down to
       * `:is([class*="card"]` and loses the guard sitting at the end of the list.
       */
      const before = css.slice(0, m.index);
      const after = css.slice(m.index + m[0].length);

      const back = Math.max(
        before.lastIndexOf('{'),
        before.lastIndexOf('}'),
        before.lastIndexOf(';'),
      );
      const fwdMatch = /[{};]/.exec(after);
      const fwd = fwdMatch ? m.index + m[0].length + fwdMatch.index : css.length;

      const selector = css.slice(back + 1, fwd).trim();

      found.push({
        file: rel,
        selector,
        needle: m[1],
        // The BEM modifier form (`[class*="alert--"]`) is safe by
        // construction: a hashed module class never carries `--`.
        isModifierForm: m[1].endsWith('-'),
        // A `:not([class*="x"])` occurrence EXCLUDES rather than targets �?it
        // narrows the rule away from x, so it can never capture anything.
        isExclusion: /:not\(\s*$/.test(before.slice(Math.max(0, before.length - 40))),
        // Icon exclusions. `:not(svg *)` excludes the icon and its internals;
        // `:not(button)` / `:not(a)` exclude icons inside controls, which is
        // where they nearly always live.
        excludesSvg:
          /:not\(\s*svg[^)]*\)/.test(selector) ||
          /:not\(\s*(button|a)\s*\)/.test(selector),
      });
    }
  }
  return found;
}

/**
 * Selectors deliberately kept as substrings. Each needs a reason, because the
 * default answer to "can this be an exact class?" is yes.
 */
const ALLOWED: Array<{ needle: string; reason: string }> = [
  { needle: 'planCard', reason: 'legacy pricing plan card; module uses pricing_planCard' },
  { needle: 'methodCard', reason: 'legacy pricing method card' },
  { needle: 'accountSigned', reason: 'legacy pricing signed-in/out toggle' },
  { needle: 'pricing_shell', reason: 'legacy pricing shell wrapper; no module equivalent' },
];

const ALLOWED_NEEDLES = new Set(ALLOWED.map((a) => a.needle));

const moduleClasses = moduleClassNames();
const selectors = legacySubstringSelectors();

/**
 * Frozen inventory of collisions that predate this guard.
 *
 * The 2026-10-09 sweep found ~300 live collisions across five surfaces. Fixing
 * all of them is multi-session work, so the guard freezes the current set: any
 * collision NOT listed here fails, so the count can only go down. Ratchet it
 * down with `node --experimental-strip-types scripts/refresh-substring-baseline.mts`
 * after deliberately fixing a surface �?never to silence a new one.
 */
interface Baseline {
  count: number;
  collisions: string[];
}

let baseline: Baseline = { count: 0, collisions: [] };
try {
  baseline = JSON.parse(
    readFileSync(join(HERE, 'substring-collision-baseline.json'), 'utf8'),
  ) as Baseline;
} catch {
  // No baseline yet: the first assertion below reports the corpus, the second
  // reports every collision. Acceptable for a first run.
}

test('the guard actually enumerates the corpus it claims to', () => {
  // Without these the assertions below would pass vacuously.
  assert.ok(moduleClasses.size > 50, `expected CSS-module classes, found ${moduleClasses.size}`);
  assert.ok(selectors.length > 20, `expected legacy substring selectors, found ${selectors.length}`);
  assert.ok(allCss.some((f) => f.endsWith('.module.css')), 'no CSS modules discovered');
  assert.ok(
    baseline.collisions.length === baseline.count,
    `baseline count (${baseline.count}) disagrees with its own list (${baseline.collisions.length})`,
  );
});

test('no NEW legacy substring selector captures a CSS-module class', () => {
  const known = new Set(baseline.collisions);
  const fresh = [];

  for (const { file, needle } of selectors) {
    if (ALLOWED_NEEDLES.has(needle)) continue;

    for (const [cls, owner] of moduleClasses) {
      if (!cls.includes(needle)) continue;
      const key = `${file}  [class*="${needle}"]  ->  ${cls}`;
      if (known.has(key)) continue;
      fresh.push(`${key}   (declared in ${owner})`);
    }
  }

  assert.equal(
    fresh.length,
    0,
    `New legacy substring selectors are repainting CSS-module classes.\n` +
      `CSS Modules hash as <file>_<name>, so a substring written for one legacy\n` +
      `element silently matches every module class in that file �?a 20px chart\n` +
      `bar once rendered the same colour as the page and vanished.\n` +
      `Replace with the exact class, or (if genuinely unavoidable) add it to\n` +
      `ALLOWED with a reason, then refresh the baseline.\n\n` +
      `${fresh.join('\n')}\n`,
  );
});

test('no legacy substring selector captures a third-party icon class', () => {
  const collisions = [];
  const icons = lucideIconNames();

  assert.ok(icons.length > 20, `expected the app's lucide imports, found ${icons.length}`);

  for (const { file, selector, needle, excludesSvg, isExclusion } of selectors) {
    if (ALLOWED_NEEDLES.has(needle)) continue;
    if (needle.length < 3) continue;
    // `:not(svg *)` / `:not(button)` is the sanctioned exclusion: the icon
    // element and everything inside it cannot match.
    if (excludesSvg) continue;
    // A `:not([class*="x"])` occurrence narrows a rule AWAY from x. It cannot
    // capture anything, so it is not a collision.
    if (isExclusion) continue;

    for (const icon of icons) {
      for (const prefix of THIRD_PARTY_PREFIXES) {
        const domClass = `${prefix}${icon}`;
        if (domClass.includes(needle)) {
          collisions.push(
            `${file}  [class*="${needle}"]  reaches  ${domClass}\n      in: ${selector.slice(0, 120)}`,
          );
        }
      }
    }
  }

  assert.equal(
    collisions.length,
    0,
    `Legacy substring selectors capture third-party icon classes.\n` +
      `Lucide emits \`lucide-<kebab-name>\`, so [class*="alert"] matches\n` +
      `\`lucide-circle-alert\` and repaints a 20px icon as a padded callout.\n` +
      `Either exclude icons �?\`:not(svg *)\` �?or name the exact class.\n\n` +
      `${collisions.join('\n')}\n`,
  );
});

test('every ALLOWED entry states a reason', () => {
  for (const entry of ALLOWED) {
    assert.ok(entry.reason && entry.reason.length > 10, `ALLOWED "${entry.needle}" needs a reason`);
    // The needle must still exist in the stylesheets. Deliberately a text
    // search rather than a parsed-selector check: these files carry selectors
    // inside `:is(...)` groups whose exact form this guard does not model, and
    // a guard that mis-reports its own allowlist is worse than no staleness
    // check at all.
    const stillPresent = allCss
      .filter((f) => !f.endsWith('.module.css'))
      .some((f) => stripComments(readFileSync(f, 'utf8')).includes(`[class*="${entry.needle}"]`));
    assert.ok(
      stillPresent,
      `ALLOWED "${entry.needle}" no longer appears in any stylesheet �?remove it`,
    );
  }
});

void CSS_ROOT;
void MODULE_ROOT;
