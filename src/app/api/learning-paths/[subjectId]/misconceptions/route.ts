/**
 * /api/learning-paths/[subjectId]/misconceptions — the learner's ledger.
 *
 * Study-Mate integration, Phase 1. Ports `progress.yaml misconceptions[]`.
 */

import { NextRequest } from 'next/server';
import { z } from 'zod';
import {
  checkRateLimit,
  createRequestId,
  getClientIp,
  jsonError,
  jsonSuccess,
  parseJsonBody,
} from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { listMisconceptions, resolveMisconception } from '@/lib/server/learning-paths-repo';
import { deriveLedgerInsights, prioritizeMisconceptions } from '@/lib/learning-path/ledger';
import { learningPathErrorResponse } from '@/lib/server/learning-path-errors';
import {
  localizeMisconceptions,
  resolveContentLanguage,
} from '@/lib/server/i18n/localize-learning-content';

export const dynamic = 'force-dynamic';

const listSchema = z.object({
  action: z.literal('list').default('list'),
  includeResolved: z.boolean().optional().default(false),
  limit: z.number().int().min(1).max(200).optional().default(50),
});

const resolveSchema = z.object({
  action: z.literal('resolve'),
  id: z.string().trim().min(1),
  resolved: z.boolean().optional().default(true),
});

const bodySchema = z.discriminatedUnion('action', [listSchema, resolveSchema]);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ subjectId: string }> },
) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'learning-path-misconceptions', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const { subjectId } = await context.params;

  try {
    const includeResolved = request.nextUrl.searchParams.get('includeResolved') === 'true';
    const misconceptions = await listMisconceptions(session.uid, {
      subjectId,
      includeResolved,
      limit: 100,
    });

    // 错题主题是用户内容：按页面语言翻译后再出网。
    const language = resolveContentLanguage(request, session.uid, session.language);
    const localized = await localizeMisconceptions(misconceptions, language);

    return jsonSuccess(
      requestId,
      {
        misconceptions: localized,
        prioritized: prioritizeMisconceptions(localized),
        insights: deriveLedgerInsights(localized),
      },
      200,
      logContext,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load misconceptions';
    return jsonError(requestId, message, 500, 'MISCONCEPTIONS_LIST_FAILED', undefined, logContext);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ subjectId: string }> },
) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'learning-path-misconception-mutate', startMs } as const;

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'misconception-mutate', identifier: ip, limit: 40, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const { subjectId } = await context.params;
  const body = await parseJsonBody<unknown>(request);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(requestId, 'Invalid payload', 400, 'MISCONCEPTION_INVALID_PAYLOAD', {
      issues: parsed.error.issues,
    }, logContext);
  }

  try {
    if (parsed.data.action === 'list') {
      const misconceptions = await listMisconceptions(session.uid, {
        subjectId,
        includeResolved: parsed.data.includeResolved,
        limit: parsed.data.limit,
      });
      const language = resolveContentLanguage(request, session.uid, session.language);
      const localized = await localizeMisconceptions(misconceptions, language);
      return jsonSuccess(requestId, { misconceptions: localized }, 200, logContext);
    }

    // resolveMisconception scopes on learner_id, so an id belonging to another
    // learner simply matches no row and 404s.
    const updated = await resolveMisconception(
      parsed.data.id,
      session.uid,
      parsed.data.resolved,
    );
    if (!updated) {
      return jsonError(requestId, 'Misconception not found', 404, 'MISCONCEPTION_NOT_FOUND', undefined, logContext);
    }

    const remaining = await listMisconceptions(session.uid, { subjectId });
    const language = resolveContentLanguage(request, session.uid, session.language);
    const [localizedUpdated, localizedRemaining] = await Promise.all([
      localizeMisconceptions([updated], language),
      localizeMisconceptions(remaining, language),
    ]);
    return jsonSuccess(
      requestId,
      {
        misconception: localizedUpdated[0] ?? updated,
        remaining: localizedRemaining,
        insights: deriveLedgerInsights(localizedRemaining),
      },
      200,
      logContext,
    );
  } catch (error) {
    const mapped = learningPathErrorResponse(error);
    if (mapped) return jsonError(requestId, mapped.message, mapped.status, mapped.code, undefined, logContext);
    const message = error instanceof Error ? error.message : 'Failed to update misconception';
    return jsonError(requestId, message, 500, 'MISCONCEPTION_UPDATE_FAILED', undefined, logContext);
  }
}