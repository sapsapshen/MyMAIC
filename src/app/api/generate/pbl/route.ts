import { NextRequest } from 'next/server';
import { withLearnerProfile } from '@/lib/server/learner-profile';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { callDeepSeekJson } from '@/modules/kernel';
import { getRequestSession } from '@/modules/identity';
import type { PBLSession, PBLRole, PBLMilestone } from '@/lib/types';

const LANG_LABELS: Record<string, string> = {
  'zh-CN': '简体中文',
  'en-US': 'English',
  'es-ES': 'Español',
};

const ROLE_ACCENT_COLORS = [
  '#6366F1', '#F59E0B', '#10B981', '#EF4444',
  '#8B5CF6', '#06B6D4', '#EC4899', '#84CC16',
];

interface GeneratePBLBody {
  theme: string;
  topic: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  classroomId?: string;
  roleCount?: number;
  milestoneCount?: number;
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'generate-pbl', startMs } as const;
  const ip = getClientIp(request);

  const rate = checkRateLimit({
    key: 'generate-pbl',
    identifier: ip,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<GeneratePBLBody>(request);

  // P1-4：画像只认服务端会话。无会话时保持匿名可用，但不读任何人的画像。
  const session = await getRequestSession(request).catch((err: unknown) => {
    // 会话读取失败（DB 抖动等）按匿名处理，不让生成接口整体 500；但必须留痕。
    console.warn('[learner-profile] session read failed', err instanceof Error ? err.message : err);
    return null;
  });
  const profileLearnerId = session?.uid ?? null;

  if (!body?.theme || typeof body.theme !== 'string' || !body.theme.trim()) {
    return jsonError(requestId, 'Missing theme', 400, 'MISSING_THEME', undefined, logContext);
  }
  if (!body?.topic || typeof body.topic !== 'string' || !body.topic.trim()) {
    return jsonError(requestId, 'Missing topic', 400, 'MISSING_TOPIC', undefined, logContext);
  }

  const language = ['zh-CN', 'en-US', 'es-ES'].includes(body.language)
    ? body.language
    : 'en-US';
  const langLabel = LANG_LABELS[language];
  const roleCount = Math.min(Math.max(Number(body.roleCount) || 4, 2), 8);
  const milestoneCount = Math.min(Math.max(Number(body.milestoneCount) || 3, 1), 8);

  const pblSystemPrompt = (
    await withLearnerProfile(
      [`You are a PBL (Project-Based Learning) session designer AI.
Generate a complete PBL session with roles and milestones.
Return ONLY valid JSON (no markdown, no explanation) with this shape:
{
  "title": string,
  "roles": [{ "id": string, "name": string, "persona": string, "responsibilities": string[] }],
  "milestones": [{ "index": number, "title": string, "description": string, "deliverableHint": string }]
}
Use ${langLabel} for all text.`],
      profileLearnerId,
      { language },
    )
  ).join('\n\n');

  try {
    const response = await callDeepSeekJson<{
      title: string;
      roles: Array<{
        id: string;
        name: string;
        persona: string;
        responsibilities: string[];
      }>;
      milestones: Array<{
        index: number;
        title: string;
        description: string;
        deliverableHint: string;
      }>;
    }>([
      {
        role: 'system',
        content: pblSystemPrompt,
      },
      {
        role: 'user',
        content: `Create a PBL session.
Theme: ${body.theme.trim()}
Topic: ${body.topic.trim()}
Language: ${langLabel}
Roles: ${roleCount}
Milestones: ${milestoneCount}`,
      },
    ]);

    const roles: PBLRole[] = (response.roles ?? []).map((r, i) => ({
      id: `role_${i}`,
      name: r.name ?? `Role ${i + 1}`,
      persona: r.persona ?? '',
      responsibilities: Array.isArray(r.responsibilities) ? r.responsibilities : [],
      accentColor: ROLE_ACCENT_COLORS[i % ROLE_ACCENT_COLORS.length],
    }));

    const milestones: PBLMilestone[] = (response.milestones ?? []).map((m) => ({
      id: `milestone_${m.index ?? 0}`,
      index: m.index ?? 0,
      title: m.title ?? `Milestone ${m.index ?? 0}`,
      description: m.description ?? '',
      deliverableHint: m.deliverableHint ?? '',
      status: 'locked' as const,
    }));

    const session: PBLSession = {
      id: `pbl_${Date.now().toString(36)}`,
      classroomId: body.classroomId ?? '',
      title: response.title ?? `${body.theme.trim()} — PBL Project`,
      theme: body.theme.trim(),
      roles,
      milestones,
      currentRoleId: null,
    };

    return jsonSuccess(requestId, session, 200, logContext);
  } catch (err) {
    console.error('[generate-pbl]', err);
    return jsonError(
      requestId,
      'Failed to generate PBL session',
      500,
      'PBL_GENERATION_FAILED',
      { error: err instanceof Error ? err.message : String(err) },
      logContext,
    );
  }
}
