/**
 * Status-tone seam guard.
 *
 * Bug this exists to prevent: `labels.ts` names each rung of the mastery ladder
 * as a plain string (`lp-tone-learning`) and consumers spliced it into
 * className. The rules lived in a `*.module.css`, so the build emitted them
 * hashed (`.learning-path_lp-tone-learning__FfR_6`) while the DOM carried the
 * raw name. Nothing matched, all six rungs rendered in inherited ink, and the
 * colour-coding was invisible �?a defect a painted-colour count could not see,
 * because the ink it fell back to was already in the page's palette.
 *
 * `./tones.ts` now binds the vocabulary to real class names. These tests are
 * deliberately source-level rather than import-level: a Node unit test cannot
 * load a CSS module or resolve the `@/` alias, and a test that cannot run is
 * worse than no test. Each assertion here reads the files instead, which pins
 * the same invariant �?the data seam, the stylesheet and the call sites all
 * name the same six rungs �?without executing anything.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { NODE_STATUSES } from '../../lib/learning-path/schema.ts';
import { NODE_STATUS_TONE } from '../../lib/learning-path/labels.ts';

const HERE = fileURLToPath(new URL('.', import.meta.url));
// The guarded code lives with the feature, not here.
const FEATURE = join(HERE, '..', '..', 'components', 'learning-path');
const read = (name: string) => readFileSync(join(FEATURE, name), 'utf8');

const TONES_TS = read('tones.ts');
const MODULE_CSS = read('learning-path.module.css');
const LABELS_TS = readFileSync(join(HERE, '..', 'learning-path', 'labels.ts'), 'utf8');
// These files document the exact bug being guarded against, so a bare text
// match would hit the prose rather than the code. Strip comments first.
const MODULE_CSS_CODE = MODULE_CSS.replace(/\/\*[\s\S]*?\*\//g, '');

test('labels.ts names every rung of the ladder', () => {
  for (const status of NODE_STATUSES) {
    assert.ok(
      NODE_STATUS_TONE[status],
      `labels.ts lost its tone name for "${status}" �?the data seam drifted from the enum`,
    );
  }
});

test('the stylesheet declares a tone class for every rung', () => {
  // tones.ts must reference a CSS-module class per enum member. Match on the
  // status key so a renamed or missing mapping is caught here.
  for (const status of NODE_STATUSES) {
    const m = TONES_TS.match(new RegExp(`\\b${status}:\\s*styles\\.(\\w+)`));
    assert.ok(m, `tones.ts has no mapping for "${status}"`);
    const className = m[1];

    assert.ok(
      new RegExp(`\\.${className}\\s*\\{`).test(MODULE_CSS),
      `tones.ts maps "${status}" to styles.${className}, but learning-path.module.css declares no .${className} rule �?` +
        `the class would resolve to undefined and the rung would fall back to inherited ink`,
    );
  }
});

test('every rung has its own class', () => {
  const classes = NODE_STATUSES.map((s) => {
    const m = TONES_TS.match(new RegExp(`\\b${s}:\\s*styles\\.(\\w+)`));
    return m?.[1] ?? s;
  });
  assert.equal(
    new Set(classes).size,
    classes.length,
    `two rungs share a class: ${classes.join(', ')} �?the ladder cannot be read positionally`,
  );
});

test('the seam resolves CSS-module classes, never raw strings', () => {
  assert.ok(
    /styles\./.test(TONES_TS),
    'tones.ts no longer reads class names off the styles object',
  );
  // The original bug shape: handing a raw data string to className.
  assert.ok(
    !/:global\(/.test(MODULE_CSS_CODE),
    'tone rules use :global(), which fails the CSS Modules purity check and re-opens the mismatch',
  );
});

test('no component applies the raw tone string to the DOM', () => {
  // The regression is specifically "a component calls nodeStatusTone() instead
  // of nodeStatusToneClass()", which would put an unhashed name in className.
  const offenders: string[] = [];

  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === 'hyperframes') continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.tsx$/.test(name)) continue;

      const src = readFileSync(full, 'utf8');
      const calls = src.match(/\bnodeStatusTone\(/g) ?? [];
      if (calls.length > 0) {
        offenders.push(`${full.replace(`${FEATURE}/`, 'learning-path/')}: ${calls.length} call(s)`);
      }
    }
  };

  walk(FEATURE);

  assert.deepEqual(
    offenders,
    [],
    `These apply an unhashed class string to the DOM:\n${offenders.join('\n')}\n` +
      `Use nodeStatusToneClass() from './tones' so the applied name is the emitted one.`,
  );
});

test('labels.ts still exposes the canonical string vocabulary', () => {
  // The data seam is intentionally kept: it documents the ladder's names and
  // labels.test.ts asserts their shape. Only the DOM application moved.
  assert.ok(/NODE_STATUS_TONE/.test(LABELS_TS));
  for (const name of Object.values(NODE_STATUS_TONE)) {
    assert.match(name, /^lp-tone-[a-z-]+$/);
  }
});
