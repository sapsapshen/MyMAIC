/**
 * Shared error mapping for the learning-path routes.
 *
 * The service layer throws typed errors (`LearningPathError`, `PracticeAttemptError`,
 * `EvidenceCheckError`) with codes chosen to be meaningful to a client. Handlers
 * must not blanket-catch them into a 500, because the difference between
 * "TIER_LOCKED" and "the database is unreachable" is the difference between a
 * useful UI message and a dead end.
 */

import { EvidenceCheckError } from '@/lib/server/tutor/evidence-check-capability';
import { LearningPathError } from '@/lib/server/learning-path-service';
import { PracticeAttemptError } from '@/lib/learning-path/mastery';
import { ToolExecutionError } from '@/lib/server/tool-registry';

export interface MappedApiError {
  code: string;
  message: string;
  status: number;
}

/**
 * Codes that describe a client mistake and should be surfaced verbatim.
 *
 * Kept as an explicit list rather than trusting any `error.code`, so a new
 * internal code can never accidentally become a 4xx with a leaked message.
 */
const PASSTHROUGH_CODES = new Set([
  'SUBJECT_NOT_FOUND',
  'NODE_NOT_FOUND',
  'TIER_LOCKED',
  'NO_TIER_AVAILABLE',
  'KIND_UNAVAILABLE_AT_TIER',
  'EVIDENCE_TOO_EARLY',
  'CLAIM_REQUIRED',
  'EVIDENCE_REQUIRED',
  'EVIDENCE_TOO_SHORT',
  'NOTE_REQUIRED',
  'ZERO_DELTA_ON_PASS',
]);

export function learningPathErrorResponse(error: unknown): MappedApiError | null {
  if (error instanceof LearningPathError) {
    return { code: error.code, message: error.message, status: error.status };
  }

  if (error instanceof EvidenceCheckError) {
    const status = PASSTHROUGH_CODES.has(error.code) ? 422 : 500;
    return { code: error.code, message: error.message, status };
  }

  if (error instanceof PracticeAttemptError) {
    const status = PASSTHROUGH_CODES.has(error.code) ? 422 : 500;
    return { code: error.code, message: error.message, status };
  }

  // Tool registry failures already carry a `retryable` flag worth honouring:
  // a timeout is a 503 the client should retry, not a 500.
  if (error instanceof ToolExecutionError) {
    return {
      code: error.code,
      message: error.retryable ? 'Upstream tool failed; retry shortly.' : error.message,
      status: error.retryable ? 503 : 500,
    };
  }

  return null;
}