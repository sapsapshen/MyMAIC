/**
 * 页面语言 → 伴侣接口语言参数。
 *
 * 这是"右下角文案跟随页面语言"的第一道闸门：页面语言是浏览器里的自由文本，
 * 服务端拿到的却是 URL 查询串，任何越界值都必须落到会话语言而不是透传。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPANION_LANGUAGES,
  companionLanguageQuery,
  isCompanionLanguage,
  resolveCompanionLanguage,
} from './language.ts';

test('accepts exactly the three UI languages', () => {
  assert.deepEqual([...COMPANION_LANGUAGES], ['zh-CN', 'en-US', 'es-ES']);
  for (const language of COMPANION_LANGUAGES) {
    assert.equal(isCompanionLanguage(language), true, language);
    assert.equal(resolveCompanionLanguage(language, 'zh-CN'), language);
  }
});

test('rejects anything that is not an exact language tag', () => {
  for (const value of [
    null,
    undefined,
    '',
    'zh',
    'zh-cn', // case matters: the client always sends the canonical tag
    'zh-CN ',
    'en-US;q=0.9',
    'zh-CN,en-US',
    'fr-FR',
    '../../etc/passwd',
  ]) {
    assert.equal(isCompanionLanguage(value), false, String(value));
    assert.equal(
      resolveCompanionLanguage(value as string | null | undefined, 'es-ES'),
      'es-ES',
      `fallback not applied for ${String(value)}`,
    );
  }
});

test('falls back to zh-CN when no fallback is given', () => {
  assert.equal(resolveCompanionLanguage('nope'), 'zh-CN');
  assert.equal(resolveCompanionLanguage(null), 'zh-CN');
});

test('the query helper always produces a parseable language param', () => {
  for (const language of COMPANION_LANGUAGES) {
    const query = companionLanguageQuery(language);
    assert.equal(query, `language=${language}`);
    assert.equal(resolveCompanionLanguage(new URLSearchParams(query).get('language')), language);
  }
});
