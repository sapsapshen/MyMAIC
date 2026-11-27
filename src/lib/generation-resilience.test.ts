/** 生成链路降级路径的离线守卫（不需要数据库 / 网络）。 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSceneActionsFromContent,
  buildSceneContentFromDraft,
  getGenerationStepsForDraft,
  isRetryableStreamError,
  isRetryableStreamStatus,
  mockApiError,
} from './mock.ts';
import type { CourseDraft } from './types.ts';

const draft: CourseDraft = {
  requirement: '用披萨模型讲分数加法',
  language: 'zh-CN',
  webSearch: false,
  includeVoice: false,
  includeVideoSearch: false,
  includeVideoGeneration: false,
};

test('only 429 and 5xx stream responses are retryable', () => {
  assert.equal(isRetryableStreamStatus(429), true);
  assert.equal(isRetryableStreamStatus(500), true);
  assert.equal(isRetryableStreamStatus(503), true);
  for (const status of [400, 401, 402, 403, 404, 302, 200]) {
    assert.equal(isRetryableStreamStatus(status), false, `${status} must not be retried`);
  }
});

test('network failures are retryable, business errors are not', () => {
  assert.equal(isRetryableStreamError(new TypeError('Failed to fetch')), true);
  assert.equal(isRetryableStreamError(new Error('network timeout')), true);
  assert.equal(isRetryableStreamError(new Error('teacher subscription required')), false);
  assert.equal(isRetryableStreamError('generation failed'), false);
});

test('generation steps and API errors are localized in all three languages', () => {
  const fullDraft = { ...draft, pdfName: 'source.pdf', webSearch: true };
  assert.match(getGenerationStepsForDraft(fullDraft, 'zh-CN')[0].title, /解析/);
  assert.match(getGenerationStepsForDraft(fullDraft, 'en-US')[0].title, /Parsing/);
  assert.match(getGenerationStepsForDraft(fullDraft, 'es-ES')[0].title, /Analizando/);
  assert.match(mockApiError('zh-CN', 'creditExhausted'), /额度/);
  assert.match(mockApiError('en-US', 'creditExhausted'), /credit/i);
  assert.match(mockApiError('es-ES', 'creditExhausted'), /creditos/i);
});

test('scene-content / scene-actions degradation produces deterministic payloads', () => {
  const first = buildSceneContentFromDraft(draft, 0);
  const second = buildSceneContentFromDraft(draft, 0);
  assert.deepEqual(first, second, 'fallback payload must be deterministic');
  assert.ok(first.title.length > 0);
  assert.ok(first.beats.length > 0);
  assert.deepEqual(buildSceneActionsFromContent(first), buildSceneActionsFromContent(first));
  assert.ok(buildSceneActionsFromContent(first).actions.length > 0);
});
