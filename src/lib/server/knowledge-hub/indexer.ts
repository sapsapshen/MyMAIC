/**
 * Knowledge Hub — Indexer
 *
 * Builds and persists a lightweight keyword-based inverted index.
 * Optional semantic embeddings when an embedding provider is configured.
 * Local-first: everything stored as JSON files in ./data/knowledge_bases/{baseId}/
 */

import { promises as fs } from 'node:fs';
import { dataPath } from '@/lib/server/runtime-paths';
import path from 'node:path';
import { chunkText, extractKeywords } from './chunker';

const KNOWLEDGE_BASE_DIR = dataPath('knowledge_bases');

function toStorageSegment(id: string): string {
  if (!id) {
    throw new Error('Storage identifier is required.');
  }

  return Buffer.from(id, 'utf8').toString('base64url');
}

function toSafeFileName(fileName: string): string {
  return fileName.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
}

function getKnowledgeBaseDir(baseId: string): string {
  return path.join(KNOWLEDGE_BASE_DIR, toStorageSegment(baseId));
}

export interface KnowledgeChunk {
  chunkId: string;
  docId: string;
  text: string;
  heading?: string;
  keywords: string[];
  embedding?: number[];
}

export interface KnowledgeDocument {
  docId: string;
  fileName: string;
  uploadedAt: number;
  chunkCount: number;
}

export interface KnowledgeIndex {
  baseId: string;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
  documents: KnowledgeDocument[];
  chunks: KnowledgeChunk[];
  invertedIndex: Record<string, string[]>; // keyword -> chunkIds
}

async function ensureDir(baseId: string) {
  const dir = getKnowledgeBaseDir(baseId);
  await fs.mkdir(dir, { recursive: true });
  await fs.mkdir(path.join(dir, 'raw'), { recursive: true });
  return dir;
}

function getIndexPath(baseId: string): string {
  return path.join(getKnowledgeBaseDir(baseId), 'index.json');
}

export async function loadIndex(baseId: string): Promise<KnowledgeIndex | null> {
  try {
    const raw = await fs.readFile(getIndexPath(baseId), 'utf-8');
    return JSON.parse(raw) as KnowledgeIndex;
  } catch {
    return null;
  }
}

async function saveIndex(index: KnowledgeIndex): Promise<void> {
  await ensureDir(index.baseId);
  await fs.writeFile(getIndexPath(index.baseId), JSON.stringify(index, null, 2), 'utf-8');
}

export async function createKnowledgeBase(
  baseId: string,
  name: string,
  description?: string,
): Promise<KnowledgeIndex> {
  const now = Date.now();
  const index: KnowledgeIndex = {
    baseId,
    name,
    description,
    createdAt: now,
    updatedAt: now,
    documents: [],
    chunks: [],
    invertedIndex: {},
  };
  await saveIndex(index);
  return index;
}

export async function deleteKnowledgeBase(baseId: string): Promise<void> {
  const dir = getKnowledgeBaseDir(baseId);
  try {
    await fs.rm(dir, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

export async function listKnowledgeBases(): Promise<Array<{ baseId: string; name: string; updatedAt: number; docCount: number }>> {
  try {
    const entries = await fs.readdir(KNOWLEDGE_BASE_DIR, { withFileTypes: true });
    const bases = await Promise.all(
      entries
        .filter((e) => e.isDirectory())
        .map(async (e) => {
          const decoded = Buffer.from(e.name, 'base64url').toString('utf8');
          const baseId = decoded || e.name;
          const idx = await loadIndex(baseId);
          return {
            baseId: idx?.baseId ?? baseId,
            name: idx?.name ?? baseId,
            updatedAt: idx?.updatedAt || 0,
            docCount: idx?.documents.length || 0,
          };
        }),
    );
    return bases.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

/**
 * Add a document to a knowledge base.
 * @param baseId Target knowledge base
 * @param docId Unique document id
 * @param fileName Original file name
 * @param rawText Extracted text content
 * @param rawFileBuffer Optional raw file bytes to persist
 */
export async function addDocumentToKnowledgeBase(
  baseId: string,
  docId: string,
  fileName: string,
  rawText: string,
  rawFileBuffer?: Buffer,
): Promise<KnowledgeIndex> {
  const index = (await loadIndex(baseId)) || (await createKnowledgeBase(baseId, baseId));

  // Remove existing doc with same id
  const existing = index.documents.find((d) => d.docId === docId);
  if (existing) {
    index.chunks = index.chunks.filter((c) => c.docId !== docId);
    index.documents = index.documents.filter((d) => d.docId !== docId);
    // Clean inverted index entries pointing to removed chunks
    for (const keyword of Object.keys(index.invertedIndex)) {
      index.invertedIndex[keyword] = index.invertedIndex[keyword].filter(
        (cid) => !cid.startsWith(`${docId}-chunk-`),
      );
      if (index.invertedIndex[keyword].length === 0) {
        delete index.invertedIndex[keyword];
      }
    }
  }

  // Persist raw file if provided
  if (rawFileBuffer) {
    const rawPath = path.join(
      getKnowledgeBaseDir(baseId),
      'raw',
      `${toStorageSegment(docId)}-${toSafeFileName(fileName)}`,
    );
    await fs.writeFile(rawPath, rawFileBuffer);
  }

  // Chunk and index
  const chunks = chunkText(docId, rawText);
  const knowledgeChunks: KnowledgeChunk[] = [];

  for (const chunk of chunks) {
    const keywords = extractKeywords(chunk.text, 15);
    const kc: KnowledgeChunk = {
      chunkId: chunk.chunkId,
      docId,
      text: chunk.text,
      heading: chunk.heading,
      keywords,
    };
    knowledgeChunks.push(kc);

    // Update inverted index
    for (const kw of keywords) {
      const list = index.invertedIndex[kw] || [];
      if (!list.includes(kc.chunkId)) {
        list.push(kc.chunkId);
      }
      index.invertedIndex[kw] = list;
    }
  }

  index.chunks.push(...knowledgeChunks);
  index.documents.push({
    docId,
    fileName,
    uploadedAt: Date.now(),
    chunkCount: knowledgeChunks.length,
  });
  index.updatedAt = Date.now();

  await saveIndex(index);
  return index;
}

export async function removeDocumentFromKnowledgeBase(baseId: string, docId: string): Promise<KnowledgeIndex | null> {
  const index = await loadIndex(baseId);
  if (!index) return null;

  const doc = index.documents.find((d) => d.docId === docId);
  index.chunks = index.chunks.filter((c) => c.docId !== docId);
  index.documents = index.documents.filter((d) => d.docId !== docId);

  for (const keyword of Object.keys(index.invertedIndex)) {
    index.invertedIndex[keyword] = index.invertedIndex[keyword].filter(
      (cid) => !cid.startsWith(`${docId}-chunk-`),
    );
    if (index.invertedIndex[keyword].length === 0) {
      delete index.invertedIndex[keyword];
    }
  }

  // Clean up raw file if present
  if (doc) {
    const rawDir = path.join(getKnowledgeBaseDir(baseId), 'raw');
    try {
      const rawFiles = await fs.readdir(rawDir);
      const target = rawFiles.find((f) => f.startsWith(`${toStorageSegment(docId)}-`));
      if (target) {
        await fs.unlink(path.join(rawDir, target));
      }
    } catch {
      // ignore cleanup errors
    }
  }

  index.updatedAt = Date.now();
  await saveIndex(index);
  return index;
}
