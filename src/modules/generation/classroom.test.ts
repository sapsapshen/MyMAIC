import assert from 'node:assert/strict';
import test from 'node:test';
import { generateClassroom, type ClassroomGeneratorDeps } from './classroom.ts';
import type { LlmClient } from '@/modules/kernel';
import type { CourseDraft, ResearchSource } from '@/lib/types';

function draft(overrides: Partial<CourseDraft> = {}): CourseDraft {
  return {
    requirement: '用披萨模型讲分数的加法',
    language: 'zh-CN',
    webSearch: true,
    includeVoice: false,
    includeVideoSearch: false,
    includeVideoGeneration: false,
    ...overrides,
  };
}

function env(values: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { NODE_ENV: 'test', ...values };
}

function fakeLlm(payload: unknown): Pick<LlmClient, 'json'> {
  return { json: (async () => payload) as LlmClient['json'] };
}

const sources: ResearchSource[] = [
  { id: 'web-1', title: '可靠来源', url: 'https://example.edu/fractions', kind: 'web' },
  { id: 'web-dupe', title: '重复来源', url: 'https://example.edu/fractions', kind: 'web' },
];

function llmPlan() {
  return {
    subject: '分数的加法',
    scenes: [
      { title: '导入', summary: '从披萨情境进入。', beats: ['展示披萨', '提出问题', '明确目标'] },
      { title: '讲解', summary: '同分母加法规则。', beats: ['解释分母不变', '分子相加', '示范例题'] },
      { title: '练习', summary: '引导练习。', beats: ['学生尝试', '同伴互评', '教师总结'] },
    ],
    agents: [
      { role: 'teacher', name: '林老师', persona: '擅长用食物模型讲分数。' },
      { role: 'assistant', name: '小助教', persona: '负责补充步骤。' },
      { role: 'student', name: '小问号', persona: '不断追问为什么。' },
    ],
  };
}

test('LLM path builds scenes and agents from the validated plan', async () => {
  const steps: string[] = [];
  const deps: ClassroomGeneratorDeps = {
    env: env({ DEEPSEEK_API_KEY: 'test-key' }),
    llm: fakeLlm(llmPlan()),
    onStep: (step) => steps.push(step),
  };

  const result = await generateClassroom({
    classroomId: 'cls_1',
    classroomTitle: '分数加法',
    draft: draft(),
    sources,
  }, deps);

  assert.equal(result.engine, 'llm');
  assert.equal(result.classroom.scenes.length, 3);
  assert.equal(result.classroom.scenes[0]?.title, '导入');
  assert.equal(result.classroom.agents[0]?.name, '林老师');
  assert.equal(result.classroom.subject, '分数的加法');
  assert.deepEqual(result.classroom.sources.map((source) => source.url), ['https://example.edu/fractions']);
  assert.equal(result.classroom.generation?.engine, 'llm');
  assert.deepEqual(steps, ['agent-generation', 'outline', 'slide-content', 'actions']);
});

test('invalid LLM output falls back to the deterministic template with a warning', async () => {
  const result = await generateClassroom({
    classroomId: 'cls_2',
    classroomTitle: '分数加法',
    draft: draft(),
    sources,
  }, {
    env: env({ DEEPSEEK_API_KEY: 'test-key' }),
    llm: fakeLlm({ scenes: [] }),
  });

  assert.equal(result.engine, 'deterministic');
  assert.ok(result.warnings.some((warning) => warning.includes('failed')));
  assert.equal(result.classroom.scenes.length, 4);
  assert.deepEqual(result.classroom.sources, sources.slice(0, 1));
  assert.equal(result.classroom.generation?.engine, 'deterministic');
});

test('missing API key falls back without inventing research sources', async () => {
  const result = await generateClassroom({
    classroomId: 'cls_3',
    classroomTitle: '分数加法',
    draft: draft(),
  }, { env: env() });

  assert.equal(result.engine, 'deterministic');
  assert.ok(result.warnings.some((warning) => warning.includes('DEEPSEEK_API_KEY')));
  assert.ok(result.warnings.some((warning) => warning.includes('no sources')));
  assert.deepEqual(result.classroom.sources, []);
});

test('a PDF deck uses the slide outline as the classroom scenes', async () => {
  const result = await generateClassroom({
    classroomId: 'cls_4',
    classroomTitle: '分数加法',
    draft: draft({ webSearch: false }),
    sources: [],
    pptPreview: {
      title: 'fractions.pptx',
      language: 'zh-CN',
      slides: [
        { title: '第一页', bullets: ['要点 A', '要点 B'], narration: '讲解第一页' },
        { title: '第二页', bullets: ['要点 C'], narration: '讲解第二页' },
      ],
    },
  }, { env: env() });

  assert.equal(result.engine, 'deck');
  assert.equal(result.classroom.scenes.length, 2);
  assert.equal(result.classroom.scenes[0]?.title, '第一页');
  assert.equal(result.classroom.scenes[1]?.summary, '讲解第二页');
  assert.deepEqual(result.classroom.sources, []);
});

test('warns when a PDF was attached but no parsed content is available', async () => {
  const result = await generateClassroom({
    classroomId: 'cls_5',
    classroomTitle: '分数加法',
    draft: draft({ webSearch: false, pdfName: 'notes.pdf' }),
  }, { env: env() });

  assert.ok(result.warnings.some((warning) => warning.includes('PDF')));
});
