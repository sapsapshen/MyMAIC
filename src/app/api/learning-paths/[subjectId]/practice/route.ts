/**
 * /api/learning-paths/[subjectId]/practice — the student practice loop.
 *
 * Start  : generate a question bank at the next tier the learner has earned.
 * Submit : grade deterministically, advance mastery, extract misconceptions.
 * Evidence : submit runnable output for L3/L4 verification.
 *
 * All three actions share one route because they are one workflow, and because
 * splitting them across three files would mean duplicating the session check and
 * rate limiting three times.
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
  gradePractice,
  LearningPathError,
  startPractice,
  submitEvidence,
} from '@/lib/server/learning-path-service';
import { learningPathErrorResponse } from '@/lib/server/learning-path-errors';
import { PRACTICE_KINDS, PRACTICE_TIERS } from '@/lib/learning-path/schema';
import type { UiLanguage } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

const languageSchema = z.enum(['zh-CN', 'en-US', 'es-ES']);

const startSchema = z.object({
  action: z.literal('start'),
  nodeId: z.string().trim().min(1),
  tier: z.enum(PRACTICE_TIERS).optional(),
  kind: z.enum(PRACTICE_KINDS).optional(),
  uiLanguage: languageSchema.default('en-US'),
});

const submitSchema = z.object({
  action: z.literal('submit'),
  nodeId: z.string().trim().min(1),
  tier: z.enum(PRACTICE_TIERS),
  kind: z.enum(PRACTICE_KINDS),
  questions: z.array(
    z.object({
      id: z.string().trim().min(1),
      type: z.enum(['single-choice', 'multiple-choice', 'short-answer']),
      question: z.string().trim().min(1),
      options: z.array(z.string()).max(8).optional(),
      correctAnswer: z.union([z.string(), z.array(z.string())]),
      explanation: z.string().optional(),
      points: z.number().int().min(0).max(20).optional(),
    }),
  ).min(1).max(12),
  answers: z.array(
    z.object({
      questionId: z.string().trim().min(1),
      answer: z.union([z.string(), z.array(z.string())]),
    }),
  ).max(12),
  uiLanguage: languageSchema.default('en-US'),
});

const evidenceSchema = z.object({
  action: z.literal('evidence'),
  nodeId: z.string().trim().min(1),
  tier: z.enum(PRACTICE_TIERS),
  kind: z.literal('evidence_check').default('evidence_check'),
  claim: z.string().trim().min(1).max(4000),
  evidence: z.string().trim().min(1).max(20_000),
  uiLanguage: languageSchema.default('en-US'),
});

const practiceBodySchema = z.discriminatedUnion('action', [
  startSchema,
  submitSchema,
  evidenceSchema,
]);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ subjectId: string }> },
) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'learning-path-practice', startMs } as const;

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'learning-path-practice', identifier: ip, limit: 40, windowMs: 60_000 });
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
  const parsed = practiceBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(requestId, 'Invalid payload', 400, 'LEARNING_PATH_INVALID_PAYLOAD', {
      issues: parsed.error.issues,
    }, logContext);
  }

  const data = parsed.data;
  const uiLanguage = data.uiLanguage as UiLanguage;

  try {
    switch (data.action) {
      case 'start': {
        const sessionView = await startPractice({
          learnerId: session.uid,
          subjectId,
          nodeId: data.nodeId,
          tier: data.tier,
          kind: data.kind,
          uiLanguage,
        });
        return jsonSuccess(requestId, sessionView, 200, logContext);
      }

      case 'submit': {
        const graded = await gradePractice({
          learnerId: session.uid,
          subjectId,
          nodeId: data.nodeId,
          tier: data.tier,
          kind: data.kind,
          questions: data.questions,
          answers: data.answers,
          uiLanguage,
        });
        return jsonSuccess(requestId, graded, 200, logContext);
      }

      case 'evidence': {
        const result = await submitEvidence({
          learnerId: session.uid,
          subjectId,
          nodeId: data.nodeId,
          tier: data.tier,
          kind: 'evidence_check',
          claim: data.claim,
          evidence: data.evidence,
          uiLanguage,
        });
        return jsonSuccess(requestId, result, 200, logContext);
      }

      default: {
        const never: never = data;
        throw new LearningPathError('UNKNOWN_ACTION', `Unhandled practice action: ${JSON.stringify(never)}`, 400);
      }
    }
  } catch (error) {
    const mapped = learningPathErrorResponse(error);
    if (mapped) {
      return jsonError(requestId, mapped.message, mapped.status, mapped.code, undefined, logContext);
    }
    const message = error instanceof Error ? error.message : 'Practice request failed';
    return jsonError(requestId, message, 500, 'LEARNING_PATH_PRACTICE_FAILED', undefined, logContext);
  }
}