/**
 * Pre-paint theme gate.
 *
 * Almost the entire chrome cascade is written as `html[data-theme] …`
 * (104-reference-theme-alignment.css pins `.plat-progress` with
 * `position: fixed !important`, 115 sets the nav height, and so on). When the
 * attribute was only applied by ThemeProvider's effect, the first paint used
 * the *un-themed* cascade and the themed rules landed after hydration: on
 * /classroom the header went 72px → 53px and `#main-content` jumped from
 * y=386 to y=53 — a 333px reflow that measured CLS 0.35 in dev and in the
 * production build alike.
 *
 * The fix has two halves, and both are silently breakable:
 *   1. SSR must emit `data-theme` so the un-themed cascade never paints.
 *   2. A *blocking* inline script must correct it from storage before first
 *      paint, otherwise a returning `charter-navy` user still repaints.
 *
 * These tests pin both halves, and pin them against the theme store's own
 * storage key and valid ids so a rename there cannot drift past this gate.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SRC = join(HERE, '..', '..');

const LAYOUT = readFileSync(join(SRC, 'app', 'layout.tsx'), 'utf8');
const PROVIDER = readFileSync(join(SRC, 'components', 'theme-provider.tsx'), 'utf8');
const STORE = readFileSync(join(SRC, 'lib', 'store', 'theme.ts'), 'utf8');

const storageKey = /name:\s*'([^']+)'/.exec(STORE)?.[1] ?? '';
const validIds = [...STORE.matchAll(/'([a-z-]+)'\s*(?:,|])/g)]
  .map((m) => m[1])
  .filter((v) => /theme|light|navy|campus|charter/.test(v));
const defaultId = /DEFAULT_THEME_ID: ThemeId = '([^']+)'/.exec(STORE)?.[1] ?? '';

test('the theme store exposes a key and a default the layout can be checked against', () => {
  // Without these the assertions below would pass vacuously.
  assert.ok(storageKey.length > 0, 'no persist key found in the theme store');
  assert.ok(defaultId.length > 0, 'no DEFAULT_THEME_ID found in the theme store');
  assert.match(PROVIDER, /setAttribute\('data-theme'/, 'ThemeProvider no longer applies the theme');
});

test('SSR emits data-theme so the un-themed cascade cannot paint', () => {
  const htmlTag = /<html[^>]*>/.exec(LAYOUT)?.[0] ?? '';
  assert.match(
    htmlTag,
    new RegExp(`data-theme=["']${defaultId}["']`),
    `<html> must render data-theme="${defaultId}" — chrome rules are gated on html[data-theme],\n` +
      `so an attribute-less first paint lays out the header and progress rail differently.\n` +
      `Rendered tag: ${htmlTag || '(no <html> element found)'}`,
  );
});

test('a blocking inline script corrects the theme before first paint', () => {
  const script = /<script\s+dangerouslySetInnerHTML=\{\{\s*__html:\s*`([^`]+)`/.exec(LAYOUT)?.[1] ?? '';
  assert.ok(script.length > 0, 'no inline theme script rendered in layout.tsx');
  const scriptTag = /<script[^>]*>/.exec(LAYOUT)?.[0] ?? '';
  assert.ok(
    !/\basync\b|\bdefer\b/.test(scriptTag) && !/\basync\b|\bdefer\b/.test(script),
    'the theme script must stay blocking; async/defer lets the un-themed frame paint',
  );
  assert.ok(
    script.includes(`localStorage.getItem('${storageKey}')`),
    `the inline script must read the store's own key (${storageKey}); it reads: ${script}`,
  );
  assert.ok(
    script.includes(`'${defaultId}'`),
    `the inline script must fall back to ${defaultId} for any unknown persisted value`,
  );
  for (const id of validIds) {
    assert.ok(script.includes(`'${id}'`), `the inline script must know theme id "${id}"`);
  }
});

test('the inline script runs before ThemeProvider mounts', () => {
  const scriptAt = LAYOUT.indexOf('dangerouslySetInnerHTML');
  const providerAt = LAYOUT.indexOf('<ThemeProvider');
  assert.ok(scriptAt > 0 && providerAt > 0, 'expected both an inline script and <ThemeProvider> in layout.tsx');
  assert.ok(
    scriptAt < providerAt,
    'the theme script must be emitted before <ThemeProvider> so hydration never sees a different attribute',
  );
});
