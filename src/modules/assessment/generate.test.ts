import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTemplateAssessment, generateAssessmentPlan } from './generate.ts';
import type { LlmClient } from '@/modules/kernel';

function env(values: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { NODE_ENV: 'test', ...values };
}

function fakeLlm(args: { result?: unknown; error?: Error }): Pick<LlmClient, 'json'> {
  return {
    json: (async () => {
      if (args.error) {
        throw args.error;
      }
      return args.result;
    }) as LlmClient['json'],
  };
}

const VALID_LLM_DRAFT = {
  title: '极限与连续 · 现场推理卷',
  items: [
    {
      id: 'step_1',
      index: 0,
      prompt: '只用定义证明极限存在，写出你依赖的前提。',
      expectedArtifact: '黑板推导照片',
      timeLimitMinutes: 8,
      aiPolicy: 'forbidden' as const,
      rubric: ['前提显式'],
      followups: ['换个数列还成立吗？'],
    },
    {
      id: 'step_2',
      index: 1,
      prompt: '指出这份 AI 解答里第一条站不住的推理。',
      expectedArtifact: '标注截图',
      timeLimitMinutes: 7,
      aiPolicy: 'allowed_cite' as const,
      rubric: ['能定位错误'],
      followups: ['你怎么验证？'],
    },
  ],
};

test('LLM 出题成功时保留题目并重排 index', async () => {
  const result = await generateAssessmentPlan(
    { kind: 'in_class_process', topic: '极限与连续', language: 'zh-CN' },
    {
      llm: fakeLlm({ result: VALID_LLM_DRAFT }),
      env: env({ DEEPSEEK_API_KEY: 'sk-test' }),
    },
  );

  assert.equal(result.generatedBy, 'llm');
  assert.deepEqual(result.warnings, []);
  assert.equal(result.title, '极限与连续 · 现场推理卷');
  assert.equal(result.items.length, 2);
  assert.deepEqual(result.items.map((item) => item.index), [0, 1]);
  assert.equal(result.items[1].aiPolicy, 'allowed_cite');
});

test('没有 Key 时落确定性模板并如实写警告', async () => {
  const result = await generateAssessmentPlan(
    { kind: 'draft_chain', topic: '牛顿第二定律', language: 'zh-CN' },
    { llm: fakeLlm({ result: VALID_LLM_DRAFT }), env: env() },
  );

  assert.equal(result.generatedBy, 'template');
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /DEEPSEEK_API_KEY/);
});

test('LLM 调用失败时降级而不是整单报错', async () => {
  const result = await generateAssessmentPlan(
    { kind: 'oral_probe', topic: '三角函数', language: 'zh-CN' },
    {
      llm: fakeLlm({ error: new Error('DeepSeek request failed (500)') }),
      env: env({ DEEPSEEK_API_KEY: 'sk-test' }),
    },
  );

  assert.equal(result.generatedBy, 'template');
  assert.equal(result.items.length, 5);
  assert.match(result.warnings[0], /降级|模板/);
  assert.match(result.warnings[0], /500/);
});

test('LLM 返回不合契约的卷子时同样降级', async () => {
  const result = await generateAssessmentPlan(
    { kind: 'in_class_process', topic: '导数', language: 'zh-CN' },
    { llm: fakeLlm({ result: { title: '', items: [] } }), env: env({ DEEPSEEK_API_KEY: 'sk-test' }) },
  );

  assert.equal(result.generatedBy, 'template');
  assert.ok(result.items.length >= 3);
  assert.match(result.warnings[0], /validation|模板/);
});

test('模板：随堂过程题默认禁 AI，草稿链默认要声明', () => {
  const forbidden = buildTemplateAssessment({ kind: 'in_class_process', topic: '光合作用', language: 'zh-CN' });
  const disclose = buildTemplateAssessment({ kind: 'draft_chain', topic: '光合作用', language: 'zh-CN' });

  assert.equal(forbidden.items.every((item) => item.aiPolicy === 'forbidden'), true);
  assert.equal(disclose.items.every((item) => item.aiPolicy === 'disclose'), true);
});

test('模板：每题限时之和接近教师给的课堂预算', () => {
  const result = buildTemplateAssessment({
    kind: 'draft_chain',
    topic: '二次函数',
    durationMinutes: 40,
    language: 'zh-CN',
  });

  const total = result.items.reduce((sum, item) => sum + item.timeLimitMinutes, 0);
  assert.ok(Math.abs(total - 40) <= 4, `expected ~40, got ${total}`);
});

test('模板：未知语言回落中文而不是抛错', () => {
  const result = buildTemplateAssessment({ kind: 'oral_probe', topic: '分数的意义', language: 'ja-JP' });

  assert.equal(result.items.length, 5);
  assert.match(result.title, /AI 抗性测评/);
});

test('模板：空主题也能出卷，避免 500', () => {
  const result = buildTemplateAssessment({ kind: 'in_class_process', topic: '   ', language: 'zh-CN' });

  assert.ok(result.title.length > 0);
  assert.ok(result.items.length >= 3);
});
