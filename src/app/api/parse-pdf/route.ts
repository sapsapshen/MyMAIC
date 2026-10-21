import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { mapZodIssues, parsePdfBodySchema, type ParsePdfBody } from '@/lib/server/api-route-schemas';
import { getRequestSession } from '@/modules/identity';
import { parsePdfDocument } from '@/lib/server/content-pipeline';

export const runtime = 'nodejs';

function pdfErrorStatus(message: string) {
  if (message.startsWith('PDF_UPLOAD_FORBIDDEN')) return { status: 401, code: 'PDF_UPLOAD_FORBIDDEN' };
  if (message.startsWith('PDF_UPLOAD_NOT_FOUND')) return { status: 404, code: 'PDF_UPLOAD_NOT_FOUND' };
  return { status: 400, code: 'PDF_UPLOAD_REQUIRED' };
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'parse-pdf', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'parse-pdf', identifier: ip, limit: 40, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<ParsePdfBody>(request);
  const parsedBody = parsePdfBodySchema.safeParse(body || {});
  if (!parsedBody.success) {
    return jsonError(
      requestId,
      'Invalid parse-pdf request payload.',
      400,
      'PARSE_PDF_INVALID_PAYLOAD',
      { issues: mapZodIssues(parsedBody.error.issues) },
      logContext,
    );
  }

  const session = await getRequestSession(request);
  if (parsedBody.data.draft.pdfName && !session) {
    return jsonError(requestId, 'Sign in to parse an attached PDF.', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  try {
    const result = await parsePdfDocument(parsedBody.data.draft, { userId: session?.uid });
    return jsonSuccess(requestId, result, 200, logContext);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'PDF parsing failed unexpectedly.';
    const { status, code } = pdfErrorStatus(message);
    return jsonError(requestId, message, status, code, undefined, logContext);
  }
}
