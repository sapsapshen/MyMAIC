/**
 * 内容翻译的纯逻辑回归。
 *
 * 覆盖三类真实会踩的坑：
 *   1. 目标语言是 zh-CN 时乱翻（源即中文，翻译是恒等变换）；
 *   2. 把已经是拉丁文本的课程名"英译西"（多余改写）；
 *   3. 模型回的下标越界 / 缺项导致译文错位（宁可回退原文也不要串位）。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContentTranslationPrompt,
  contentFingerprint,
  needsContentTranslation,
  parseContentTranslationResponse,
} from './content-language.ts';

// ============================================================
// needsContentTranslation
// ============================================================

test('Chinese content needs translating into a non-Chinese page language', () => {
  assert.equal(needsContentTranslation('AI 课堂', 'en-US'), true);
  assert.equal(needsContentTranslation('多模态智能体协作课', 'es-ES'), true);
});

test('Chinese content is left alone on a Chinese page', () => {
  assert.equal(needsContentTranslation('AI 课堂', 'zh-CN'), false);
});

test('Latin-only content is never translated', () => {
  // An English classroom title must not be "translated" into Spanish.
  assert.equal(needsContentTranslation('Intro to Linear Algebra', 'es-ES'), false);
  assert.equal(needsContentTranslation('GPT-4 fine-tuning', 'en-US'), false);
});

test('blank content is a no-op regardless of language', () => {
  assert.equal(needsContentTranslation('', 'en-US'), false);
  assert.equal(needsContentTranslation('   ', 'en-US'), false);
  assert.equal(needsContentTranslation(null, 'en-US'), false);
  assert.equal(needsContentTranslation(undefined, 'en-US'), false);
});

// ============================================================
// contentFingerprint
// ============================================================

test('the fingerprint is stable, 32 chars, and content-specific', () => {
  const a = contentFingerprint('AI 课堂');
  assert.equal(a, contentFingerprint('AI 课堂'), 'same text → same fingerprint');
  assert.equal(a.length, 32);
  assert.notEqual(a, contentFingerprint('AI 課堂'), 'different text → different fingerprint');
});

// ============================================================
// buildContentTranslationPrompt
// ============================================================

test('the prompt names the target language and carries one item per input', () => {
  const { system, user } = buildContentTranslationPrompt(['AI 课堂', '线性代数'], 'en-US');
  assert.match(system, /English/);
  assert.match(system, /Simplified Chinese/);

  const parsed = JSON.parse(user) as { items: Array<{ index: number; text: string }> };
  assert.equal(parsed.items.length, 2);
  assert.deepEqual(parsed.items[0], { index: 0, text: 'AI 课堂' });
  assert.deepEqual(parsed.items[1], { index: 1, text: '线性代数' });
});

test('Spanish is requested as Spanish, not English', () => {
  const { system } = buildContentTranslationPrompt(['AI 课堂'], 'es-ES');
  assert.match(system, /into Spanish/);
});

// ============================================================
// parseContentTranslationResponse
// ============================================================

test('shape A: {index,text} entries land at their index', () => {
  const out = parseContentTranslationResponse(
    { translations: [{ index: 1, text: 'Linear algebra' }, { index: 0, text: 'AI Classroom' }] },
    2,
  );
  assert.deepEqual(out, ['AI Classroom', 'Linear algebra']);
});

test('shape B: a plain string array is position-aligned', () => {
  const out = parseContentTranslationResponse(
    { translations: ['AI Classroom', 'Linear algebra'] },
    2,
  );
  assert.deepEqual(out, ['AI Classroom', 'Linear algebra']);
});

test('a missing entry stays null instead of shifting the others', () => {
  const out = parseContentTranslationResponse(
    { translations: [{ index: 1, text: 'Linear algebra' }] },
    2,
  );
  assert.deepEqual(out, [null, 'Linear algebra']);
});

test('an out-of-range index is dropped, never written out of bounds', () => {
  const out = parseContentTranslationResponse(
    { translations: [{ index: 0, text: 'ok' }, { index: 5, text: 'stray' }] },
    1,
  );
  assert.deepEqual(out, ['ok']);
});

test('a malformed payload returns null so the caller can fall back to the source', () => {
  assert.equal(parseContentTranslationResponse({ nope: true }, 2), null);
  assert.equal(parseContentTranslationResponse(null, 2), null);
  assert.equal(parseContentTranslationResponse('a string', 2), null);
});

test('an empty request is an empty result, not a failure', () => {
  assert.deepEqual(parseContentTranslationResponse({ translations: [] }, 0), []);
});
