import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { extractPptxText } from '@/lib/server/pptx-text';

// The standalone server chdirs into .next/standalone, so process.cwd() points into the
// build output and a rebuild would wipe uploads. MYMAIC_VIDEO_TMP_DIR is the configured
// runtime location: /data/mymaic/.runtime/video-generation.
const VIDEO_GENERATION_DIR = process.env.MYMAIC_VIDEO_TMP_DIR?.trim()
  || path.join(process.cwd(), '.tmp', 'video-generation');
const VIDEO_PPT_DIR = path.join(VIDEO_GENERATION_DIR, 'ppt');
const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;

function sanitizeFileSegment(value: string) {
  return value
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

function createDeckId(fileName: string) {
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const base = sanitizeFileSegment(baseName) || 'uploaded-deck';
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${base}`;
}

function getExt(fileName: string) {
  const ext = path.extname(fileName || '').toLowerCase();
  if (ext === '.ppt' || ext === '.pptx') return ext;
  return '';
}

function getMimeType(ext: string) {
  if (ext === '.ppt') return 'application/vnd.ms-powerpoint';
  return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
}

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  const startMs = Date.now();
  const logContext = { request, routeKey: 'video-generation-ppt-upload', startMs } as const;

  // Auth required: this endpoint writes a file to disk before any validation, so an
  // anonymous caller must be rejected before the body is read.
  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const formData = await request.formData();
  const maybeFile = formData.get('file');

  if (!(maybeFile instanceof File)) {
    return jsonError(requestId, 'Missing PPT file', 400, 'VIDEO_PPT_UPLOAD_MISSING_FILE', undefined, logContext);
  }

  const file = maybeFile;
  const ext = getExt(file.name);

  if (!ext) {
    return jsonError(
      requestId,
      'Only .ppt and .pptx are supported',
      400,
      'VIDEO_PPT_UPLOAD_INVALID_EXTENSION',
      undefined,
      logContext,
    );
  }

  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return jsonError(
      requestId,
      'PPT file size must be between 1 byte and 30MB',
      400,
      'VIDEO_PPT_UPLOAD_INVALID_SIZE',
      { maxBytes: MAX_UPLOAD_BYTES },
      logContext,
    );
  }

  const deckId = createDeckId(file.name);
  const filePath = path.join(VIDEO_PPT_DIR, `${deckId}${ext}`);

  await mkdir(VIDEO_PPT_DIR, { recursive: true });
  const bytes = Buffer.from(await file.arrayBuffer());
  await writeFile(filePath, bytes);

  // Read the deck now, while the bytes are in hand. Generation happens in a
  // separate request that only has the URL, and a URL cannot be taught from.
  let textPreview = '';
  if (ext === '.pptx') {
    textPreview = await extractPptxText(bytes).catch((error) => {
      console.warn('[ppt-upload] text extraction failed', error instanceof Error ? error.message : error);
      return '';
    });
  }

  return jsonSuccess(
    requestId,
    {
      deckId,
      sourceName: file.name,
      textPreview,
      outputUrl: `/api/video-generation/ppt/${deckId}`,
      mimeType: getMimeType(ext),
      sizeBytes: file.size,
    },
    200,
    logContext,
  );
}
