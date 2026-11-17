/**
 * /api/learning-paths — subject-level reads and the student practice loop.
 *
 * Study-Mate integration, Phase 1.
 *
 * Kept as its own route tree rather than more actions on `/api/tutor`, which is
 * already a 14 KB dispatcher with ten actions. These endpoints have a different
 * shape — resource-addressed, learner-scoped, mostly reads — and a different
 * rate-limit profile: browsing a curriculum should not compete with sending a
 * tutor message.
 *
 * Every handler is learner-scoped from the session. `learnerId` is never accepted
 * from the request body, because a client-supplied learner id would let any
 * signed-in user read and mutate another learner's curriculum.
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
import {
  bootstrapSubjectFromClassroom,
  listSubjects,
  summarizeSubjects,
  ensureSubject,
  updateSubjectStatus,
} from '@/lib/server/learning-paths-repo';
import { getServerClassroom } from '@/lib/server/classroom-repo';
import { learningPathErrorResponse } from '@/lib/server/learning-path-errors';
import {
  localizeMisconceptions,
  localizeSubjects,
  localizeSubjectSummaries,
  resolveContentLanguage,
} from '@/lib/server/i18n/localize-learning-content';
import type { ClassroomPayload } from '@/lib/types';

export const dynamic = 'force-dynamic';

// ============================================================
// Request schemas
// ============================================================

const bootstrapSchema = z.object({
  classroomId: z.string().trim().min(1),
});

const createSubjectSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'slug must be lowercase kebab-case ascii'),
  name: z.string().trim().min(2).max(120),
  goal: z.string().trim().max(2000).optional(),
});

const updateStatusSchema = z.object({
  subjectId: z.string().trim().min(1),
  status: z.enum(['in_progress', 'paused', 'completed']),
});

const listMisconceptionsSchema = z.object({
  subjectId: z.string().trim().min(1).optional(),
  includeResolved: z.boolean().optional(),
  limit: z.number().int().min(1).max(200).optional(),
});

// ============================================================
// GET — subject list + dashboard summary
// ============================================================

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'learning-paths-list', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonSuccess(requestId, { subjects: [], summaries: [] }, 200, logContext);
  }

  try {
    const [subjects, summaries] = await Promise.all([
      listSubjects(session.uid),
      summarizeSubjects(session.uid),
    ]);

    // 课程名是用户内容：按页面语言翻译后再出网（枚举/统计不受影响）。
    const language = resolveContentLanguage(request, session.uid, session.language);
    const [localizedSubjects, localizedSummaries] = await Promise.all([
      localizeSubjects(subjects, language),
      localizeSubjectSummaries(summaries, language),
    ]);

    return jsonSuccess(requestId, { subjects: localizedSubjects, summaries: localizedSummaries }, 200, logContext);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to list learning paths';
    return jsonError(requestId, message, 500, 'LEARNING_PATHS_LIST_FAILED', undefined, logContext);
  }
}

// ============================================================
// POST — bootstrap / create / update
// ============================================================

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'learning-paths-mutate', startMs } as const;

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'learning-paths-mutate', identifier: ip, limit: 30, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const body = await parseJsonBody<unknown>(request);
  const action = readAction(body);
  if (!action) {
    return jsonError(requestId, 'Unknown action', 400, 'LEARNING_PATHS_UNKNOWN_ACTION', undefined, logContext);
  }

  try {
    switch (action) {
      case 'bootstrap-from-classroom': {
        const parsed = bootstrapSchema.safeParse(body);
        if (!parsed.success) {
          return jsonError(requestId, 'Invalid payload', 400, 'LEARNING_PATHS_INVALID_PAYLOAD', {
            issues: parsed.error.issues,
          }, logContext);
        }

        // Ownership is checked by reading the classroom scoped to this learner,
        // not by trusting the id in the body.
        const classroom = await getServerClassroom(parsed.data.classroomId, session.uid);
        if (!classroom) {
          return jsonError(requestId, 'Classroom not found', 404, 'CLASSROOM_NOT_FOUND', undefined, logContext);
        }

        const result = await bootstrapSubjectFromClassroom(
          session.uid,
          classroom as unknown as ClassroomPayload,
        );
        if (!result) {
          return jsonError(
            requestId,
            'Learning paths require a configured database',
            503,
            'DATABASE_NOT_CONFIGURED',
            undefined,
            logContext,
          );
        }

        return jsonSuccess(requestId, result, 201, logContext);
      }

      case 'create-subject': {
        const parsed = createSubjectSchema.safeParse(body);
        if (!parsed.success) {
          return jsonError(requestId, 'Invalid payload', 400, 'LEARNING_PATHS_INVALID_PAYLOAD', {
            issues: parsed.error.issues,
          }, logContext);
        }

        const subject = await ensureSubject({
          learnerId: session.uid,
          slug: parsed.data.slug,
          name: parsed.data.name,
          goal: parsed.data.goal,
          source: 'manual',
        });
        if (!subject) {
          return jsonError(
            requestId,
            'Learning paths require a configured database',
            503,
            'DATABASE_NOT_CONFIGURED',
            undefined,
            logContext,
          );
        }
        return jsonSuccess(requestId, { subject }, 201, logContext);
      }

      case 'update-status': {
        const parsed = updateStatusSchema.safeParse(body);
        if (!parsed.success) {
          return jsonError(requestId, 'Invalid payload', 400, 'LEARNING_PATHS_INVALID_PAYLOAD', {
            issues: parsed.error.issues,
          }, logContext);
        }

        const subject = await updateSubjectStatus(parsed.data.subjectId, session.uid, parsed.data.status);
        if (!subject) {
          return jsonError(requestId, 'Subject not found', 404, 'SUBJECT_NOT_FOUND', undefined, logContext);
        }
        return jsonSuccess(requestId, { subject }, 200, logContext);
      }

      case 'list-misconceptions': {
        const parsed = listMisconceptionsSchema.safeParse({ ...body as object, includeResolved: undefined });
        if (!parsed.success) {
          return jsonError(requestId, 'Invalid payload', 400, 'LEARNING_PATHS_INVALID_PAYLOAD', {
            issues: parsed.error.issues,
          }, logContext);
        }

        const { listMisconceptions } = await import('@/lib/server/learning-paths-repo');
        const misconceptions = await listMisconceptions(session.uid, {
          subjectId: parsed.data.subjectId,
          includeResolved: readBoolean(body, 'includeResolved') ?? false,
          limit: readNumber(body, 'limit'),
        });
        const language = resolveContentLanguage(request, session.uid, session.language);
        const localized = await localizeMisconceptions(misconceptions, language);
        return jsonSuccess(requestId, { misconceptions: localized }, 200, logContext);
      }

      default:
        return jsonError(requestId, 'Unknown action', 400, 'LEARNING_PATHS_UNKNOWN_ACTION', undefined, logContext);
    }
  } catch (error) {
    const mapped = learningPathErrorResponse(error);
    if (mapped) return jsonError(requestId, mapped.message, mapped.status, mapped.code, undefined, logContext);
    const message = error instanceof Error ? error.message : 'Operation failed';
    return jsonError(requestId, message, 500, 'LEARNING_PATHS_OPERATION_FAILED', undefined, logContext);
  }
}

// ============================================================
// Body readers
//
// The request body is untyped here because `parseJsonBody` returns `unknown`.
// These narrow once, without pretending the whole payload is trusted.
// ============================================================

function readAction(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const action = (body as Record<string, unknown>).action;
  return typeof action === 'string' ? action : null;
}

function readBoolean(body: unknown, key: string): boolean | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const value = (body as Record<string, unknown>)[key];
  return typeof value === 'boolean' ? value : undefined;
}

function readNumber(body: unknown, key: string): number | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const value = (body as Record<string, unknown>)[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}