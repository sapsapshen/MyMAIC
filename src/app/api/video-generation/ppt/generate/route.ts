import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { submitPptGenerationTask } from '@/lib/server/ppt-task-status';
import type { CourseDraft, ProviderSettings } from '@/lib/types';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'video-generation-ppt-generate', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'video-generation-ppt-generate', identifier: ip, limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<{
    draft?: CourseDraft;
    classroomTitle?: string;
    providerSettings?: ProviderSettings;
    requestKey?: string;
  }>(request);

  if (!body?.draft) {
    return jsonError(requestId, 'Missing draft payload', 400, 'MISSING_DRAFT_PAYLOAD', undefined, logContext);
  }

  const classroomTitle = String(body.classroomTitle || '').trim() || 'Generated Classroom Deck';
  const sourceText = body.draft.uploadedPpt?.text?.trim();
  const draft = sourceText
    ? {
        ...body.draft,
        requirement: `${body.draft.requirement}\n\n上传材料原文（以此为准，不要替换成通用教材内容）：\n${sourceText.slice(0, 12000)}`,
      }
    : body.draft;
  const task = await submitPptGenerationTask({
    draft,
    classroomTitle,
    providerSettings: body.providerSettings,
    requestKey: body.requestKey,
  });

  return jsonSuccess(requestId, { task }, 200, logContext);
}
