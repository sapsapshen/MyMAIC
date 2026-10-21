import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { PDF_UPLOAD_MAX_BYTES, savePdfUpload } from '@/modules/generation';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'uploads-pdf', startMs } as const;
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Sign in to upload a PDF.', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'uploads-pdf', identifier: ip, limit: 20, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError(requestId, 'Expected multipart/form-data with a PDF file.', 400, 'PDF_UPLOAD_INVALID_FORM', undefined, logContext);
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return jsonError(requestId, 'The "file" field is required.', 400, 'PDF_UPLOAD_MISSING_FILE', undefined, logContext);
  }

  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf) {
    return jsonError(requestId, 'Only PDF files are supported.', 400, 'PDF_UPLOAD_INVALID_TYPE', undefined, logContext);
  }
  if (file.size > PDF_UPLOAD_MAX_BYTES) {
    return jsonError(
      requestId,
      `PDF exceeds the ${(PDF_UPLOAD_MAX_BYTES / (1024 * 1024)).toFixed(0)} MB limit.`,
      413,
      'PDF_UPLOAD_TOO_LARGE',
      undefined,
      logContext,
    );
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const meta = await savePdfUpload(session.uid, { name: file.name, bytes });
    return jsonSuccess(requestId, {
      uploadId: meta.id,
      name: meta.name,
      sizeBytes: meta.sizeBytes,
    }, 201, logContext);
  } catch (error) {
    return jsonError(
      requestId,
      error instanceof Error ? error.message : 'PDF upload failed.',
      500,
      'PDF_UPLOAD_FAILED',
      undefined,
      logContext,
    );
  }
}
