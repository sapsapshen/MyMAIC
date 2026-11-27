import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  analyzePdf,
  deletePdfUpload,
  generateClassroom,
  performWebSearch,
  readPdfUpload,
  savePdfUpload,
  searchExternalVideos,
  type ClassroomGeneratorDeps,
} from '@/modules/generation';
import type { LlmClient } from '@/modules/kernel';
import type { CourseDraft, ResearchSource } from '@/lib/types';

function env(values: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { NODE_ENV: 'test', ...values };
}

function draft(overrides: Partial<CourseDraft> = {}): CourseDraft {
  return {
    requirement: '用披萨模型讲分数的加法',
    language: 'zh-CN',
    webSearch: true,
    includeVoice: false,
    includeVideoSearch: true,
    includeVideoGeneration: false,
    ...overrides,
  };
}

function fakeLlm(payload: unknown): Pick<LlmClient, 'json'> {
  return { json: (async () => payload) as LlmClient['json'] };
}

function classroomPlan() {
  return {
    subject: '分数的加法',
    scenes: [
      { title: '披萨导入', summary: '用分披萨引出同分母加法。', beats: ['展示披萨', '提出问题', '明确目标'] },
      { title: '规则讲解', summary: '分母不变，分子相加。', beats: ['解释规则', '示范例题', '核对单位'] },
      { title: '合作练习', summary: '同伴互评巩固。', beats: ['独立尝试', '同伴互评', '教师总结'] },
    ],
    agents: [
      { role: 'teacher', name: '林老师', persona: '擅长用食物模型讲分数。' },
      { role: 'assistant', name: '小助教', persona: '负责补充步骤。' },
      { role: 'student', name: '小问号', persona: '不断追问为什么。' },
    ],
  };
}

function escapePdfText(text: string): string {
  return text.replace(/([\\()])/g, '\\$1');
}

function buildMinimalPdf(text: string): Uint8Array {
  const content = `BT /F1 20 Tf 72 720 Td (${escapePdfText(text)}) Tj ET`;
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new Uint8Array(Buffer.from(pdf, 'latin1'));
}

test('PDF upload, owner isolation, extraction and summary work as one path', async () => {
  const bytes = buildMinimalPdf('Fraction addition lesson. Add the numerators and keep the denominator.');
  const meta = await savePdfUpload('integration-user-a', { name: 'fractions.pdf', bytes });

  try {
    assert.match(meta.id, /^pdf_[0-9a-f-]{36}$/);
    assert.equal(meta.sizeBytes, bytes.byteLength);

    const stored = await readPdfUpload('integration-user-a', meta.id);
    assert.ok(stored);
    assert.deepEqual(Buffer.from(stored.bytes), Buffer.from(bytes));

    assert.equal(await readPdfUpload('integration-user-b', meta.id), null);
    assert.equal(await readPdfUpload('integration-user-a', '../escape'), null);

    const analysis = await analyzePdf(
      { name: stored.meta.name, bytes: stored.bytes },
      { env: env(), language: 'en-US' },
    );
    assert.match(analysis.documentName, /fractions\.pdf/);
    assert.match(analysis.documentName, /1 pages/);
    assert.match(analysis.summary, /Fraction addition lesson/i);
    assert.ok(Array.isArray(analysis.warnings));
  } finally {
    assert.equal(await deletePdfUpload('integration-user-a', meta.id), true);
  }

  assert.equal(await readPdfUpload('integration-user-a', meta.id), null);
  assert.equal(await deletePdfUpload('integration-user-a', meta.id), false);
});

test('an unparseable upload degrades to a warning instead of throwing', async () => {
  const analysis = await analyzePdf(
    { name: 'broken.pdf', bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x00, 0xff]) },
    { env: env() },
  );
  assert.equal(analysis.documentName.startsWith('broken.pdf'), true);
  assert.match(analysis.summary, /could not be parsed|No text could be extracted/i);
  assert.ok(analysis.warnings.length >= 1);
});

test('web research feeds classroom generation with deduplicated citations', async () => {
  const requests: string[] = [];
  const fetchImpl = (async (input: RequestInfo | URL) => {
    requests.push(String(input));
    return new Response(JSON.stringify({
      results: [
        { title: 'Fraction basics', url: 'https://example.edu/fractions', content: 'Add numerators, keep denominators.' },
        { title: 'Fraction basics mirror', url: 'https://example.edu/fractions', content: 'Duplicate URL.' },
        { title: 'Pizza fraction model', url: 'https://example.org/pizza', content: 'A visual model for halves and quarters.' },
      ],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  const research = await performWebSearch(draft(), {
    env: env({ TAVILY_API_KEY: 'tvly-integration' }),
    fetchImpl,
    timeoutMs: 2_000,
  });

  assert.equal(requests.length, 1);
  assert.equal(research.sources.length, 3);
  assert.match(research.context, /Fraction basics/);
  assert.match(research.context, /https:\/\/example\.org\/pizza/);

  const deps: ClassroomGeneratorDeps = {
    env: env({ DEEPSEEK_API_KEY: 'integration-key' }),
    llm: fakeLlm(classroomPlan()),
  };
  const result = await generateClassroom({
    classroomId: 'cls_integration_1',
    classroomTitle: 'Pizza fractions',
    draft: draft(),
    sources: research.sources,
  }, deps);

  assert.equal(result.engine, 'llm');
  assert.equal(result.classroom.scenes.length, 3);
  assert.equal(result.classroom.scenes[0]?.title, '披萨导入');
  assert.equal(result.classroom.agents[0]?.name, '林老师');
  assert.deepEqual(
    result.classroom.sources.map((source: ResearchSource) => source.url),
    ['https://example.edu/fractions', 'https://example.org/pizza'],
  );

  const roundTripped = JSON.parse(JSON.stringify(result.classroom)) as typeof result.classroom;
  assert.equal(roundTripped.id, 'cls_integration_1');
  assert.equal(roundTripped.scenes.length, 3);
});

test('external video search returns ranked, display-ready results', async () => {
  const fetchImpl = (async () => new Response(JSON.stringify({
    code: 0,
    data: {
      result: [
        {
          bvid: 'BV1fractions',
          title: '<em class="keyword">分数</em>加法 披萨模型',
          arcurl: 'https://www.bilibili.com/video/BV1fractions',
          pic: '//i0.hdslb.com/bfs/archive/cover.jpg',
          duration: '12:34',
          author: '数学老师',
        },
        {
          bvid: 'BV2unrelated',
          title: '校园日常',
          arcurl: 'https://www.bilibili.com/video/BV2unrelated',
          pic: '',
          duration: '3:05',
          author: '同学',
        },
      ],
    },
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;

  const results = await searchExternalVideos(draft(), { fetchImpl, limit: 2, timeoutMs: 2_000 });

  assert.equal(results.length, 2);
  assert.equal(results[0]?.id, 'bilibili-BV1fractions');
  assert.equal(results[0]?.title, '分数加法 披萨模型');
  assert.equal(results[0]?.thumbnailUrl, 'https://i0.hdslb.com/bfs/archive/cover.jpg');
  assert.equal(results[0]?.durationSec, 754);
  assert.ok((results[0]?.relevance ?? 0) >= (results[1]?.relevance ?? 0));
});

test('generation stream refunds reserved credits on every failure path and localizes errors', () => {
  const routePath = fileURLToPath(new URL('../../src/app/api/generate-classroom/stream/route.ts', import.meta.url));
  const source = readFileSync(routePath, 'utf8');
  assert.match(source, /finally\s*\{/, 'refund must live in finally so enqueue errors cannot skip it');
  assert.match(source, /refundCredit\(reservedGrantId, payload\.classroomId\)/);
  assert.match(source, /localizedError\(language,/);
  assert.match(source, /language: languageSchema\.optional\(\)/, 'client language must reach the server');
});

test('a failed video provider yields no fabricated cards', async () => {
  const fetchImpl = (async () => new Response('blocked', { status: 403 })) as typeof fetch;
  const results = await searchExternalVideos(draft(), { fetchImpl, timeoutMs: 2_000 });
  assert.deepEqual(results, []);
});
