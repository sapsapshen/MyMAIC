import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const picker = readFileSync(`${ROOT}src/components/learning-domain-picker.tsx`, 'utf-8');

test('selected domain chips override the global aria-pressed text fill', () => {
  assert.match(picker, /WebkitTextFillColor/, 'inline text fill must beat the global aria-pressed rule');
  assert.doesNotMatch(picker, /WebkitTextFillColor:[^,]*var\(--c-primary/, 'theme primary equals the active background');
  assert.match(picker, /background: active \? '#176b4d'/, 'active background stays high-contrast green');
  assert.match(picker, /WebkitTextFillColor: active \? '#ffffff'/, 'selected label must be white');
});
