import assert from 'node:assert/strict';
import test from 'node:test';
import { generateClassroomStreamBodySchema } from './api-route-schemas.ts';

test('classroom stream keeps the verbatim PDF text', () => {
  // Zod strips unknown keys. When `text` was missing from this schema, the
  // upload pipeline extracted and returned it, the client sent it, and this
  // validator silently removed it before the prompt could use it.
  const parsed = generateClassroomStreamBodySchema.parse({
    classroomId: 'classroom-test',
    classroomTitle: '光合作用',
    draft: {
      requirement: '讲光合作用',
      language: 'zh-CN',
      webSearch: false,
      includeVoice: false,
      includeVideoSearch: false,
      includeVideoGeneration: false,
    },
    parsedPdf: {
      documentName: 'leaf.pdf',
      summary: 'summary',
      warnings: [],
      text: '紫罗兰实验 ZQX-927：遮光叶片不产生淀粉。',
    },
  });
  assert.equal(parsed.parsedPdf?.text, '紫罗兰实验 ZQX-927：遮光叶片不产生淀粉。');
});
