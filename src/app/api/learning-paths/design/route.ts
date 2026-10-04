/**
 * /api/learning-paths/design — teacher-side curriculum design (Phase 2).
 *
 * Study-Mate integration. Two modes:
 *
 *   mode "bootstrap" — deterministic, no model. Derives the curriculum from an
 *                      existing classroom's scene sequence. This is also the
 *                      cold-start path for the student loop.
 *   mode "design"    — LLM-assisted. Produces a justified prerequisite DAG,
 *                      validates it, retries once with the issues attached, and
 *                      degrades to a linear order rather than persisting an
 *                      invalid graph.
 *
 * Split by mode because they have different costs and different failure
 * semantics, and a caller asking for the cheap deterministic version should
 * never be billed a model call.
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
import { getRequestSession } from '@/lib/server/auth/session';
import { bootstrapSubjectFromClassroom, getCurriculumGraph } from '@/lib/server/learning-paths-repo';
import { executeCurriculumDesigner } from '@/lib/server/tools/curriculum-designer-tool';
import { getServerClassroom } from '@/lib/server/classroom-repo';
import { learningPathErrorResponse } from '@/lib/server/learning-path-errors';
import type { ClassroomPayload } from '@/lib/types';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  mode: z.enum(['bootstrap', 'design']).default('bootstrap'),
  classroomId: z.string().trim().min(1),
  subjectName: z.string().trim().min(2).max(120).optional(),
  goal: z.string().trim().max(2000).optional(),
  nodeCount: z.number().int().min(3).max(14).optional(),
  uiLanguage: z.enum(['zh-CN', 'en-US', 'es-ES']).default('en-US'),
});

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'learning-path-design', startMs } as const;

  const ip = getClientIp(request);
  // Deliberately tighter than the read routes: `design` makes up to two model
  // calls and is the most expensive thing in this feature.
  const rate = checkRateLimit({ key: 'learning-path-design', identifier: ip, limit: 8, windowMs: 60_000 });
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
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(requestId, 'Invalid payload', 400, 'LEARNING_PATH_INVALID_PAYLOAD', {
      issues: parsed.error.issues,
    }, logContext);
  }

  const data = parsed.data;

  try {
    // Ownership check. A classroom id from the body is a claim, not authority.
    const classroom = await getServerClassroom(data.classroomId, session.uid);
    if (!classroom) {
      return jsonError(requestId, 'Classroom not found', 404, 'CLASSROOM_NOT_FOUND', undefined, logContext);
    }
    const payload = classroom as unknown as ClassroomPayload;

    if (data.mode === 'bootstrap') {
      const result = await bootstrapSubjectFromClassroom(session.uid, payload);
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

      const graph = await getCurriculumGraph(result.subject.id, session.uid);
      return jsonSuccess(requestId, { ...result, graph }, 201, logContext);
    }

    const output = await executeCurriculumDesigner({
      learnerId: session.uid,
      subjectName: data.subjectName ?? payload.subject ?? payload.title ?? 'Untitled subject',
      goal: data.goal ?? '',
      subjectSlug: undefined,
      classroom: payload,
      nodeCount: data.nodeCount,
      uiLanguage: data.uiLanguage,
      persist: true,
    });

    const graph = output.subjectId
      ? await getCurriculumGraph(output.subjectId, session.uid)
      : null;

    return jsonSuccess(requestId, { ...output, graph }, 201, logContext);
  } catch (error) {
    const mapped = learningPathErrorResponse(error);
    if (mapped) {
      return jsonError(requestId, mapped.message, mapped.status, mapped.code, undefined, logContext);
    }
    const message = error instanceof Error ? error.message : 'Curriculum design failed';
    return jsonError(requestId, message, 500, 'CURRICULUM_DESIGN_FAILED', undefined, logContext);
  }
}