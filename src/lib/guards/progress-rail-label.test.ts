/**
 * Progress-rail label guard.
 *
 * The left workflow rail is a fixed column: a step is a nowrap flex row of
 * [number][gap][label], and the rail clips with `overflow-x: hidden`. So if the
 * rail is narrower than its widest label, the label is cut mid-word with no
 * ellipsis and no warning.
 *
 * That is exactly what shipped: at 120px the rail gave each label 42px, while
 * the en-US label "Classrooms" needs 85.4px, so the rail rendered "Classroom"
 * and es-ES lost the tail of "Explorar" too. Nothing failed — the CSS is valid,
 * the words are just gone. Only a measurement catches it.
 *
 * This guard re-derives the budget from the stylesheets and compares it with
 * the labels in `platform-nav.tsx`, so neither can drift silently:
 *
 *   label budget = rail width
 *                - rail border            (2px)
 *                - rail horizontal padding
 *                - step horizontal padding
 *                - number column + row gap
 *
 * The label widths are measured, not estimated — see MEASURED_LABEL_PX. A new
 * or reworded label fails the second test with instructions, because "is this
 * string wide enough" cannot be answered by reading the string.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SRC = join(HERE, '..', '..');
const CSS = join(SRC, 'app', 'styles');
const NAV = join(SRC, 'components', 'platform-nav.tsx');

const RAIL_OWNER = join(CSS, '111-route-quality-pass.css');
const LANE_OWNER = join(CSS, '112-site-system.css');
const PAGE_OWNER = join(CSS, '115-apple-design-system.css');
const PRACTICE_PAGE = join(SRC, 'app', 'practice', 'page.tsx');

const css = (file: string): string =>
  readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The numeric value of the first `<prop>:` declaration inside a rule block. */
function declaration(stylesheet: string, selector: string, prop: string): number {
  const at = stylesheet.indexOf(selector);
  assert.ok(at >= 0, `selector not found in stylesheet: ${selector}`);
  const open = stylesheet.indexOf('{', at);
  const close = stylesheet.indexOf('}', open);
  assert.ok(open > 0 && close > open, `unterminated rule for ${selector}`);
  const body = stylesheet.slice(open + 1, close);
  const m = new RegExp(`(?:^|[;{\\s])${prop}\\s*:\\s*(-?[\\d.]+)px`).exec(body);
  assert.ok(m, `${prop} not declared as px in ${selector}`);
  return Number(m[1]);
}

/**
 * Horizontal padding of a rule, reading `padding-left` or the `padding`
 * shorthand — these rules use the shorthand, where the second value is the
 * left/right edge (`padding: 10px 8px`).
 */
function horizontalPadding(stylesheet: string, selector: string): number {
  const at = stylesheet.indexOf(selector);
  assert.ok(at >= 0, `selector not found in stylesheet: ${selector}`);
  const open = stylesheet.indexOf('{', at);
  const close = stylesheet.indexOf('}', open);
  const body = stylesheet.slice(open + 1, close);

  const left = /(?:^|[;{\s])padding-left\s*:\s*(-?[\d.]+)px/.exec(body);
  if (left) return Number(left[1]);

  const shorthand = /(?:^|[;{\s])padding\s*:\s*([^;}]+)/.exec(body);
  assert.ok(shorthand, `${selector} declares neither padding-left nor padding`);
  const values = [...shorthand[1].matchAll(/(-?[\d.]+)px/g)].map((m) => Number(m[1]));
  assert.ok(values.length > 0, `${selector} has no px padding`);
  return values.length >= 2 ? values[1] : values[0];
}

/**
 * Horizontal space a label must not steal from:
 *   - rail border      1px each side (chrome.css `.plat-progress__rail`)
 *   - rail padding
 *   - step padding
 *   - the number column and the row gap before the label
 *
 * The number column is `font-size: 15px` (95-platform-ui.css) with
 * `min-width: 1.6em` (112-site-system.css), i.e. 24px, plus `gap: 8px`.
 */
const RAIL_BORDER = 2;
const NUMBER_AND_GAP = 24 + 8;

/** Headroom kept on top of the widest label, for font-stack differences. */
const MIN_SLACK = 8;

/**
 * Measured with Playwright against the running app: the width of each label's
 * text node at 16px / weight 600 / letter-spacing 0.02em, which is what
 * 102-oscar-apple-gaps.css pins the rail's labels to.
 *
 * Re-measure with `node tmp/rail-measure.mjs` after any font, size or
 * letter-spacing change — those all move these numbers.
 */
const MEASURED_LABEL_PX: Record<string, number> = {
  '目标': 32.6,
  '预览': 32.6,
  '课堂': 32.6,
  '辅导': 32.6,
  '探索': 32.6,
  Goal: 34.3,
  Preview: 58.8,
  Classrooms: 85.4,
  Tutor: 39.7,
  Explore: 56.2,
  Meta: 38.7,
  Vista: 37.1,
  Aulas: 41.1,
  'Tutoría': 52.8,
  Explorar: 62.4,
};

/** Every locale's label for every step, read from the component. */
function stepLabels(): string[] {
  const source = readFileSync(NAV, 'utf8');
  const start = source.indexOf('const PROGRESS_STEPS');
  assert.ok(start >= 0, 'PROGRESS_STEPS not found in platform-nav.tsx');
  const end = source.indexOf('export function PlatformNav', start);
  const block = source.slice(start, end > start ? end : undefined);

  const labels: string[] = [];
  const step = /labels:\s*\{\s*'zh-CN':\s*'([^']*)',\s*'en-US':\s*'([^']*)',\s*'es-ES':\s*'([^']*)'\s*\}/g;
  for (const m of block.matchAll(step)) {
    labels.push(m[1], m[2], m[3]);
  }
  return labels;
}

const railCss = css(RAIL_OWNER);
const railWidth = declaration(railCss, 'html[data-theme] .plat-progress {', 'width');
const railPaddingX = horizontalPadding(railCss, 'html[data-theme] .plat-progress__rail {') * 2;
const stepPaddingX = horizontalPadding(railCss, 'html[data-theme] .plat-progress__step {') * 2;

const lane = declaration(css(LANE_OWNER), ':has(.plat-progress:not([hidden])) {', '--plat-progress-lane');

const labels = stepLabels();
const widest = labels.reduce(
  (a, l) => (MEASURED_LABEL_PX[l] > MEASURED_LABEL_PX[a] ? l : a),
  labels[0] ?? '',
);
const widestPx = MEASURED_LABEL_PX[widest] ?? 0;

const budget = railWidth - RAIL_BORDER - railPaddingX - stepPaddingX - NUMBER_AND_GAP;

test('the guard actually reads the rail out of the stylesheets', () => {
  // Without these the assertions below would pass vacuously.
  assert.ok(railWidth > 0, `rail width parsed as ${railWidth}`);
  assert.ok(lane > 0, `lane parsed as ${lane}`);
  assert.ok(labels.length >= 15, `expected 5 steps x 3 locales, found ${labels.length} labels`);
  assert.ok(widestPx > 0, `no measured width for the widest label "${widest}"`);
});

test('every step label has a measured width', () => {
  const missing = labels.filter((l) => !(l in MEASURED_LABEL_PX));
  assert.equal(
    missing.length,
    0,
    `Step labels have no measured width, so nothing can tell whether they fit:\n` +
      `${[...new Set(missing)].map((l) => `  "${l}"`).join('\n')}\n\n` +
      `Measure them against the running app (node tmp/rail-measure.mjs, then read\n` +
      `the labelWidth column) and add them to MEASURED_LABEL_PX. A label's width\n` +
      `cannot be guessed from its characters: "Tutor" (39.7px) and "Aulas"\n` +
      `(41.1px) are the same length but not the same width.\n`,
  );
});

test('the rail is wide enough for its widest label in every locale', () => {
  assert.ok(
    budget >= widestPx,
    `The rail gives a label ${budget}px but its widest label "${widest}" measures\n` +
      `${widestPx}px at 16px/600/0.02em, so ${(widestPx - budget).toFixed(1)}px of it is\n` +
      `clipped: the rail is a nowrap row inside \`overflow-x: hidden\`, so the text\n` +
      `is cut mid-word with no ellipsis. Widen the rail in 111-route-quality-pass.css\n` +
      `(and the reserved gutters in 112-site-system.css / 115-apple-design-system.css\n` +
      `with it, or the card starts covering page copy).\n\n` +
      `  rail width        ${railWidth}px\n` +
      `- rail border       ${RAIL_BORDER}px\n` +
      `- rail padding      ${railPaddingX}px\n` +
      `- step padding      ${stepPaddingX}px\n` +
      `- number + gap      ${NUMBER_AND_GAP}px\n` +
      `= label budget      ${budget}px   (worst label "${widest}" = ${widestPx}px)\n`,
  );
  assert.ok(
    widestPx + MIN_SLACK <= budget,
    `"${widest}" only has ${(budget - widestPx).toFixed(1)}px of slack (want >= ${MIN_SLACK}px).\n` +
      `The budget fits here on Windows but the same string is wider under macOS's\n` +
      `font stack, so a rail tuned to 0px slack re-breaks on other machines.\n`,
  );
});

test('the reserved lane is at least as wide as the rail', () => {
  // The rail is fixed at left: 6px, so its right edge is railWidth + 6 and the
  // lane has to clear that or the rail sits on top of page copy.
  assert.ok(
    lane >= railWidth + 6,
    `--plat-progress-lane is ${lane}px but the rail ends at ${railWidth + 6}px ` +
      `(left offset 6px + width ${railWidth}px), so the padded content starts ` +
      `under the rail card.\n`,
  );
});

test('the rail stays within the width that was verified against page layouts', () => {
  // Measured across 9 viewports (1920->1120) x 12 routes: 176px clear every
  // page's copy, 180px starts clipping /practice and /mentor. Re-run
  // `node tmp/rail-sweep.mjs` before raising this ceiling.
  const VERIFIED_MAX = 176;
  assert.ok(
    railWidth <= VERIFIED_MAX,
    `The rail is ${railWidth}px, past the ${VERIFIED_MAX}px width that was measured\n` +
      `not to collide with page copy (at 180px /practice's "角色：" and /mentor's\n` +
      `"会话轨迹" end up under the card). Re-run the sweep before raising this.\n`,
  );
});

/**
 * The per-page inset used to be a 140px literal copied into five places: four
 * rules across two stylesheets and one inline <style> in the practice page.
 * Widening the rail meant updating all five, and the inline copy was missed --
 * /practice alone kept a 3px clearance while every other page had 20px+. One
 * declaration, referenced everywhere, is the fix for that class of bug.
 */
test('the rail inset is declared once and referenced, never re-hardcoded', () => {
  const laneSheet = css(LANE_OWNER);
  const declarations = [...laneSheet.matchAll(/--plat-progress-inset:\s*(-?[\d.]+)px/g)];
  assert.equal(
    declarations.length,
    1,
    `--plat-progress-inset is declared ${declarations.length} times in 112-site-system.css; ` +
      `it must have exactly one source of truth.\n`,
  );
  const inset = Number(declarations[0]?.[1] ?? 0);
  assert.ok(inset > 0, 'inset parsed as 0');

  const references = [LANE_OWNER, PAGE_OWNER].reduce(
    (n, file) => n + (css(file).match(/var\(--plat-progress-inset/g) ?? []).length,
    0,
  );
  assert.ok(
    references >= 4,
    `Only ${references} rule(s) use var(--plat-progress-inset); the four page insets ` +
      `(practice, explore/settings/pricing/dashboard/mentor, and the settings margin) ` +
      `should all reference it.\n`,
  );

  // The practice page's inset lives in a JSX string, so it is the one copy a
  // stylesheet-only search misses. Require the variable, not a literal.
  const practice = readFileSync(PRACTICE_PAGE, 'utf8');
  assert.ok(
    practice.includes('var(--plat-progress-inset'),
    `src/app/practice/page.tsx still positions .app-shell--practice without\n` +
      `var(--plat-progress-inset). Its inline <style> uses !important, so it wins\n` +
      `over the stylesheet and silently re-breaks this page on its own.\n`,
  );
  assert.ok(
    !/\.app-shell--practice\s*\{[^}]*padding-left:\s*\d+px/.test(practice),
    `src/app/practice/page.tsx hardcodes a px padding-left for .app-shell--practice; ` +
      `use var(--plat-progress-inset) instead.\n`,
  );
});
