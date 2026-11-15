import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { GET as healthGet } from '@/app/api/health/route';
import { POST as uploadPdf } from '@/app/api/uploads/pdf/route';
import { POST as generateClassroomStream } from '@/app/api/generate-classroom/stream/route';
import { GET as companionStream } from '@/app/api/companion/stream/route';
import { DELETE as knowledgeBaseDelete, GET as knowledgeBaseGet, POST as knowledgeBasePost } from '@/app/api/knowledge-base/route';
import { retrieveFromKnowledgeBase } from '@/lib/server/knowledge-hub';

const BASE_URL = 'http://localhost:8881';

function jsonRequest(path: string, method: string, body: unknown): NextRequest {
  return new NextRequest(`${BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

test('health endpoint reports capabilities without authentication', async () => {
  const response = await healthGet(new NextRequest(`${BASE_URL}/api/health`));
  assert.equal(response.status, 200);

  const payload = await readJson(response);
  assert.equal(payload.status, 'ok');
  assert.equal(typeof payload.requestId, 'string');
  const capabilities = payload.capabilities as {
    asr: { selectedProvider: string; serverTranscriptionConfigured: boolean };
    tts: { selectedProvider: string };
    video: { externalSearch: boolean; internalSearch: boolean; generation: boolean };
  };
  assert.equal(typeof capabilities.asr.selectedProvider, 'string');
  assert.equal(typeof capabilities.asr.serverTranscriptionConfigured, 'boolean');
  assert.equal(typeof capabilities.tts.selectedProvider, 'string');
  assert.equal(capabilities.video.externalSearch, true);
  assert.equal(capabilities.video.internalSearch, true);
  assert.equal(capabilities.video.generation, true);

  // The health payload is anonymous. It may say whether a provider is
  // configured; it must never enumerate local paths, usernames or model dirs.
  const serialized = JSON.stringify(payload);
  for (const privateField of [
    'edgeTtsCommand',
    'gttsCommand',
    'pythonCommand',
    'cliPath',
    'modelDir',
    'openaiBaseUrl',
    'baseUrl',
  ]) {
    assert.equal(serialized.includes(privateField), false, `health leaked ${privateField}`);
  }
});

test('protected routes reject anonymous requests with documented error codes', async () => {
  const upload = await uploadPdf(new NextRequest(`${BASE_URL}/api/uploads/pdf`, { method: 'POST' }));
  assert.equal(upload.status, 401);
  const uploadBody = await readJson(upload);
  assert.equal(uploadBody.code, 'AUTH_REQUIRED');
  assert.equal(typeof uploadBody.requestId, 'string');

  const generation = await generateClassroomStream(new NextRequest(`${BASE_URL}/api/generate-classroom/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  }));
  assert.equal(generation.status, 403);
  const generationBody = await readJson(generation);
  assert.equal(generationBody.code, 'AUTH_TEACHER_REQUIRED');

  const companion = await companionStream(new NextRequest(`${BASE_URL}/api/companion/stream`));
  assert.equal(companion.status, 401);
  assert.match(companion.headers.get('content-type') ?? '', /text\/event-stream/);
  const companionBody = await companion.text();
  assert.match(companionBody, /event: error/);
  assert.match(companionBody, /AUTH_REQUIRED/);
});

test('knowledge base route round-trips create, add, list, retrieve, remove, delete', async () => {
  const baseId = `kb_integration_${randomUUID()}`;
  const documentText = [
    '# Photosynthesis',
    '',
    'Photosynthesis converts light energy into chemical energy inside chloroplasts. Chlorophyll absorbs light, and the Calvin cycle fixes carbon dioxide into glucose for the plant.',
    '',
    '# Cellular Respiration',
    '',
    'Cellular respiration releases energy from glucose in the mitochondria. Glycolysis happens in the cytoplasm and produces pyruvate before the citric acid cycle begins.',
  ].join('\n');

  try {
    const create = await knowledgeBasePost(jsonRequest('/api/knowledge-base', 'POST', {
      action: 'create',
      baseId,
      name: 'Integration Biology',
      description: 'integration test base',
    }));
    assert.equal(create.status, 201);
    const created = await readJson(create);
    assert.equal((created.index as { baseId: string }).baseId, baseId);

    const add = await knowledgeBasePost(jsonRequest('/api/knowledge-base', 'POST', {
      action: 'add-document',
      baseId,
      docId: 'doc-photosynthesis',
      fileName: 'photosynthesis.md',
      text: documentText,
    }));
    assert.equal(add.status, 200);
    const addedIndex = (await readJson(add)).index as { documents: Array<{ docId: string }>; chunks: unknown[] };
    assert.equal(addedIndex.documents.length, 1);
    assert.ok(addedIndex.chunks.length >= 1);

    const list = await knowledgeBaseGet(new NextRequest(`${BASE_URL}/api/knowledge-base`));
    assert.equal(list.status, 200);
    const bases = (await readJson(list)).bases as Array<{ baseId: string; name: string; docCount: number }>;
    const listed = bases.find((base) => base.baseId === baseId);
    assert.ok(listed);
    assert.equal(listed.name, 'Integration Biology');
    assert.equal(listed.docCount, 1);

    const detail = await knowledgeBaseGet(new NextRequest(`${BASE_URL}/api/knowledge-base?baseId=${encodeURIComponent(baseId)}`));
    assert.equal(detail.status, 200);
    const detailIndex = (await readJson(detail)).index as { documents: Array<{ fileName: string }> };
    assert.equal(detailIndex.documents[0]?.fileName, 'photosynthesis.md');

    const hits = await retrieveFromKnowledgeBase(baseId, 'chloroplast light energy', { topK: 2 });
    assert.ok(hits.length >= 1);
    assert.equal(hits[0]?.docId, 'doc-photosynthesis');
    assert.match(hits[0]?.text ?? '', /chloroplast/i);

    const remove = await knowledgeBaseDelete(jsonRequest('/api/knowledge-base', 'DELETE', {
      baseId,
      docId: 'doc-photosynthesis',
    }));
    assert.equal(remove.status, 200);
    assert.equal((await retrieveFromKnowledgeBase(baseId, 'chloroplast light energy')).length, 0);
  } finally {
    const deleted = await knowledgeBaseDelete(jsonRequest('/api/knowledge-base', 'DELETE', { baseId }));
    assert.equal(deleted.status, 200);
  }

  const missing = await knowledgeBaseGet(new NextRequest(`${BASE_URL}/api/knowledge-base?baseId=${encodeURIComponent(baseId)}`));
  assert.equal(missing.status, 404);
  assert.equal((await readJson(missing)).code, 'KB_NOT_FOUND');
});

test('knowledge base route rejects malformed payloads', async () => {
  const response = await knowledgeBasePost(jsonRequest('/api/knowledge-base', 'POST', {
    action: 'add-document',
    baseId: '',
  }));
  assert.equal(response.status, 400);
  assert.equal((await readJson(response)).code, 'KB_INVALID_PAYLOAD');
});
