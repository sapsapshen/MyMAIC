import { NextRequest } from 'next/server';
import { withLearnerProfile } from '@/lib/server/learner-profile';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { callDeepSeekJson } from '@/modules/kernel';
import { getRequestSession } from '@/modules/identity';
import type { InteractiveScene, InteractiveWidget } from '@/lib/types';

const LANG_LABELS: Record<string, string> = {
  'zh-CN': '简体中文',
  'en-US': 'English',
  'es-ES': 'Español',
};

interface GenerateInteractiveBody {
  topic: string;
  title: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  sceneId?: string;
}

function sanitizeHtml(raw: string): string {
  // Allow only a safe subset of HTML/CSS/JS for the sandbox
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/on\w+\s*=/gi, 'data-disabled-')
    .replace(/href\s*=\s*["']javascript:/gi, 'href="#')
    .replace(/<iframe/gi, '<disabled-iframe')
    .replace(/<object/gi, '<disabled-object')
    .replace(/<embed/gi, '<disabled-embed');
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'generate-interactive', startMs } as const;
  const ip = getClientIp(request);

  const rate = checkRateLimit({
    key: 'generate-interactive',
    identifier: ip,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<GenerateInteractiveBody>(request);

  // P1-4：画像只认服务端会话。无会话时保持匿名可用，但不读任何人的画像。
  const session = await getRequestSession(request).catch((err: unknown) => {
    // 会话读取失败（DB 抖动等）按匿名处理，不让生成接口整体 500；但必须留痕。
    console.warn('[learner-profile] session read failed', err instanceof Error ? err.message : err);
    return null;
  });
  const profileLearnerId = session?.uid ?? null;

  if (!body?.topic || typeof body.topic !== 'string' || !body.topic.trim()) {
    return jsonError(requestId, 'Missing topic', 400, 'MISSING_TOPIC', undefined, logContext);
  }
  if (!body?.title || typeof body.title !== 'string') {
    return jsonError(requestId, 'Missing title', 400, 'MISSING_TITLE', undefined, logContext);
  }

  const language = ['zh-CN', 'en-US', 'es-ES'].includes(body.language)
    ? body.language
    : 'en-US';
  const langLabel = LANG_LABELS[language];
  const sceneId = body.sceneId ?? `interactive_${Date.now().toString(36)}`;

  const interactiveSystemPrompt = (
    await withLearnerProfile(
      [`You are an expert educational interactive content designer.
Generate an interactive HTML learning experience for the topic provided.
Return ONLY valid JSON (no markdown, no explanation) with this shape:
{
  "title": string,
  "description": string,
  "htmlContent": string (self-contained HTML/CSS/JS, max 8000 chars, no external scripts or iframes),
  "narration": string (optional, teacher narration script),
  "widgets": [{ "id": string, "kind": string, "label": string, "initialState": string, "validation": string }]
}

Allowed widget kinds: drag-drop, fill-blank, code-block, sequence-builder, slider, toggle.
htmlContent must be standalone — embed all CSS in <style> and all JS in <script>.
Use ${langLabel} for all UI text.`],
      profileLearnerId,
      { language },
    )
  ).join('\n\n');

  try {
    const response = await callDeepSeekJson<{
      title: string;
      description: string;
      htmlContent: string;
      narration?: string;
      widgets: Array<{
        id: string;
        kind: string;
        label: string;
        initialState: string;
        validation?: string;
      }>;
    }>([
      {
        role: 'system',
        content: interactiveSystemPrompt,
      },
      {
        role: 'user',
        content: `Create an interactive learning experience about: ${body.topic.trim()}
Title: ${body.title.trim()}
Language: ${langLabel}`,
      },
    ]);

    const widgets: InteractiveWidget[] = (response.widgets ?? []).map((w) => ({
      id: w.id ?? `w_${Math.random().toString(36).slice(2, 6)}`,
      kind: w.kind as InteractiveWidget['kind'],
      label: w.label ?? '',
      initialState: w.initialState ?? '{}',
      validation: w.validation,
    }));

    const scene: InteractiveScene = {
      id: sceneId,
      title: response.title ?? body.title.trim(),
      description: response.description ?? '',
      htmlContent: sanitizeHtml(response.htmlContent ?? '<p>Interactive content</p>'),
      widgets,
      narration: response.narration,
    };

    return jsonSuccess(requestId, scene, 200, logContext);
  } catch (err) {
    console.error('[generate-interactive]', err);
    return jsonError(
      requestId,
      'Failed to generate interactive content',
      500,
      'INTERACTIVE_GENERATION_FAILED',
      { error: err instanceof Error ? err.message : String(err) },
      logContext,
    );
  }
}
