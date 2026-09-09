import { NextRequest } from 'next/server';
import {
  checkRateLimit,
  createRequestId,
  getClientIp,
  jsonError,
  jsonSuccess,
  parseJsonBody,
} from '@/lib/server/api-utils';
import {
  createKnowledgeBase,
  deleteKnowledgeBase,
  listKnowledgeBases,
  addDocumentToKnowledgeBase,
  removeDocumentFromKnowledgeBase,
  loadIndex,
} from '@/lib/server/knowledge-hub';
import { z } from 'zod';

/* ============================================================
   GET  — list knowledge bases or get a specific one
   ============================================================ */
export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'knowledge-base', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'knowledge-base', identifier: ip, limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const { searchParams } = new URL(request.url);
  const baseId = searchParams.get('baseId');

  if (baseId) {
    const index = await loadIndex(baseId);
    if (!index) {
      return jsonError(requestId, 'Knowledge base not found', 404, 'KB_NOT_FOUND', undefined, logContext);
    }
    return jsonSuccess(requestId, { index }, 200, logContext);
  }

  const bases = await listKnowledgeBases();
  return jsonSuccess(requestId, { bases }, 200, logContext);
}

/* ============================================================
   POST — create KB or add document
   ============================================================ */
const createKbSchema = z.object({
  action: z.literal('create'),
  baseId: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
});

const addDocSchema = z.object({
  action: z.literal('add-document'),
  baseId: z.string().min(1),
  docId: z.string().min(1),
  fileName: z.string().min(1),
  text: z.string().min(1),
});

const postSchema = z.union([createKbSchema, addDocSchema]);

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'knowledge-base', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'knowledge-base', identifier: ip, limit: 30, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<unknown>(request);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(requestId, 'Invalid payload', 400, 'KB_INVALID_PAYLOAD', {
      issues: parsed.error.issues,
    }, logContext);
  }

  const data = parsed.data;

  try {
    if (data.action === 'create') {
      const index = await createKnowledgeBase(data.baseId, data.name, data.description);
      return jsonSuccess(requestId, { index }, 201, logContext);
    }

    // add-document
    const index = await addDocumentToKnowledgeBase(data.baseId, data.docId, data.fileName, data.text);
    return jsonSuccess(requestId, { index }, 200, logContext);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return jsonError(requestId, message, 500, 'KB_OPERATION_FAILED', undefined, logContext);
  }
}

/* ============================================================
   DELETE — remove KB or document within KB
   ============================================================ */
const deleteSchema = z.object({
  baseId: z.string().min(1),
  docId: z.string().optional(),
});

export async function DELETE(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'knowledge-base', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'knowledge-base', identifier: ip, limit: 30, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<unknown>(request);
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(requestId, 'Invalid payload', 400, 'KB_INVALID_PAYLOAD', undefined, logContext);
  }

  try {
    if (parsed.data.docId) {
      const index = await removeDocumentFromKnowledgeBase(parsed.data.baseId, parsed.data.docId);
      return jsonSuccess(requestId, { index }, 200, logContext);
    }

    await deleteKnowledgeBase(parsed.data.baseId);
    return jsonSuccess(requestId, { deleted: true }, 200, logContext);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return jsonError(requestId, message, 500, 'KB_OPERATION_FAILED', undefined, logContext);
  }
}
