import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export interface StoredPdfMeta {
  id: string;
  ownerUserId: string;
  name: string;
  sizeBytes: number;
  createdAt: number;
}

export interface StoredPdf {
  meta: StoredPdfMeta;
  bytes: Uint8Array;
}

export const PDF_UPLOAD_MAX_BYTES = 25 * 1024 * 1024;
const PDF_UPLOAD_DIR = path.join(process.cwd(), '.tmp', 'pdf-uploads');
const UPLOAD_ID_PATTERN = /^pdf_[0-9a-f-]{36}$/;

function metadataPath(uploadId: string) {
  return path.join(PDF_UPLOAD_DIR, `${uploadId}.json`);
}

function binaryPath(uploadId: string) {
  return path.join(PDF_UPLOAD_DIR, `${uploadId}.pdf`);
}

export async function savePdfUpload(ownerUserId: string, file: { name: string; bytes: Uint8Array }): Promise<StoredPdfMeta> {
  if (file.bytes.byteLength === 0) {
    throw new Error('The uploaded PDF is empty.');
  }
  if (file.bytes.byteLength > PDF_UPLOAD_MAX_BYTES) {
    throw new Error(`The uploaded PDF exceeds the ${(PDF_UPLOAD_MAX_BYTES / (1024 * 1024)).toFixed(0)} MB limit.`);
  }

  const meta: StoredPdfMeta = {
    id: `pdf_${randomUUID()}`,
    ownerUserId,
    name: path.basename(file.name || 'document.pdf').slice(0, 255),
    sizeBytes: file.bytes.byteLength,
    createdAt: Date.now(),
  };

  await fs.mkdir(PDF_UPLOAD_DIR, { recursive: true });
  await fs.writeFile(binaryPath(meta.id), file.bytes);
  await fs.writeFile(metadataPath(meta.id), JSON.stringify(meta), 'utf8');

  void pruneExpiredUploads();
  return meta;
}

export async function readPdfUpload(ownerUserId: string, uploadId: string): Promise<StoredPdf | null> {
  if (!UPLOAD_ID_PATTERN.test(uploadId)) {
    return null;
  }

  try {
    const raw = await fs.readFile(metadataPath(uploadId), 'utf8');
    const meta = JSON.parse(raw) as StoredPdfMeta;
    if (meta.id !== uploadId || meta.ownerUserId !== ownerUserId) {
      return null;
    }
    const bytes = await fs.readFile(binaryPath(uploadId));
    return { meta, bytes: new Uint8Array(bytes) };
  } catch {
    return null;
  }
}

export async function deletePdfUpload(ownerUserId: string, uploadId: string): Promise<boolean> {
  const stored = await readPdfUpload(ownerUserId, uploadId);
  if (!stored) return false;

  await Promise.allSettled([
    fs.unlink(binaryPath(uploadId)),
    fs.unlink(metadataPath(uploadId)),
  ]);
  return true;
}

async function pruneExpiredUploads(maxAgeMs = 7 * 24 * 60 * 60 * 1000) {
  try {
    const entries = await fs.readdir(PDF_UPLOAD_DIR);
    const now = Date.now();
    await Promise.all(entries.filter((entry) => entry.endsWith('.json')).map(async (entry) => {
      const fullPath = path.join(PDF_UPLOAD_DIR, entry);
      const stat = await fs.stat(fullPath).catch(() => null);
      if (!stat || now - stat.mtimeMs <= maxAgeMs) return;
      const uploadId = entry.slice(0, -'.json'.length);
      if (!UPLOAD_ID_PATTERN.test(uploadId)) return;
      await Promise.allSettled([fs.unlink(fullPath), fs.unlink(binaryPath(uploadId))]);
    }));
  } catch {
    // Cleanup is best-effort; a missing directory is fine.
  }
}
