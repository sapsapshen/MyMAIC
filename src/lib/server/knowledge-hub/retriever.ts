/**
 * Knowledge Hub — Retriever
 *
 * Hybrid retrieval: keyword-based (always) + semantic (optional).
 * Returns ranked chunks with source attribution for agent citations.
 */

import { loadIndex, type KnowledgeIndex } from './indexer';
import { extractKeywords } from './chunker';

// BM25 parameters
const BM25_K1 = 1.2;
const BM25_B = 0.75;

// In-memory index cache with TTL
const INDEX_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const indexCache = new Map<string, { data: KnowledgeIndex; loadedAt: number }>();

async function getCachedIndex(baseId: string): Promise<KnowledgeIndex | null> {
  const cached = indexCache.get(baseId);
  if (cached && Date.now() - cached.loadedAt < INDEX_CACHE_TTL_MS) {
    return cached.data;
  }
  const index = await loadIndex(baseId);
  if (index) {
    indexCache.set(baseId, { data: index, loadedAt: Date.now() });
  } else {
    indexCache.delete(baseId);
  }
  return index;
}

/** Tokenize text into terms (same logic as extractKeywords but returns all tokens). */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fff\s]/g, ' ')
    .split(/[\s，。！？；：、]+/)
    .filter((w) => w.length >= 2);
}

export interface RetrievalResult {
  chunkId: string;
  docId: string;
  fileName: string;
  text: string;
  heading?: string;
  score: number; // combined score
  keywordScore: number;
  semanticScore: number;
}

export interface RetrieveOptions {
  topK?: number;
  keywordWeight?: number; // default 1.0
  semanticWeight?: number; // default 0.0 (disabled unless embedding provider configured)
  filterDocIds?: string[]; // restrict to specific documents
}

/**
 * Keyword-based retrieval using BM25 scoring over the inverted index.
 * BM25: score = IDF * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl/avgdl))
 * IDF = log((N - n + 0.5) / (n + 0.5) + 1)
 */
function retrieveByKeywords(
  index: KnowledgeIndex,
  queryKeywords: string[],
): Map<string, number> {
  const scores = new Map<string, number>();
  const N = index.chunks.length; // total number of chunks
  if (N === 0) return scores;

  // Pre-compute term frequencies and document lengths for all chunks
  const chunkTermFreqs = new Map<string, Map<string, number>>();
  const chunkLengths = new Map<string, number>();
  let totalLength = 0;

  for (const chunk of index.chunks) {
    const tokens = tokenize(chunk.text);
    const freq = new Map<string, number>();
    for (const t of tokens) {
      freq.set(t, (freq.get(t) || 0) + 1);
    }
    chunkTermFreqs.set(chunk.chunkId, freq);
    chunkLengths.set(chunk.chunkId, tokens.length);
    totalLength += tokens.length;
  }

  const avgdl = totalLength / N;

  for (const kw of queryKeywords) {
    const chunkIds = index.invertedIndex[kw] || [];
    const n = chunkIds.length; // chunks containing this term
    if (n === 0) continue;

    // IDF component: log((N - n + 0.5) / (n + 0.5) + 1)
    const idf = Math.log((N - n + 0.5) / (n + 0.5) + 1);

    for (const cid of chunkIds) {
      const freq = chunkTermFreqs.get(cid);
      if (!freq) continue;
      const tf = freq.get(kw) || 0;
      if (tf === 0) continue;

      const dl = chunkLengths.get(cid) || 1;
      // BM25 term score
      const tfNorm = (tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + BM25_B * (dl / avgdl)));
      const termScore = idf * tfNorm;

      scores.set(cid, (scores.get(cid) || 0) + termScore);
    }
  }

  return scores;
}

/**
 * Retrieve relevant chunks from a knowledge base.
 */
export async function retrieveFromKnowledgeBase(
  baseId: string,
  query: string,
  options: RetrieveOptions = {},
): Promise<RetrievalResult[]> {
  const { topK = 5, keywordWeight = 1.0, semanticWeight = 0.0, filterDocIds } = options;

  const index = await getCachedIndex(baseId);
  if (!index || index.chunks.length === 0) {
    return [];
  }

  const queryKeywords = extractKeywords(query, 20);
  const keywordScores = retrieveByKeywords(index, queryKeywords);

  // Build lookup maps
  const docMap = new Map(index.documents.map((d) => [d.docId, d.fileName]));
  const chunkMap = new Map(index.chunks.map((c) => [c.chunkId, c]));

  const candidateChunkIds = filterDocIds
    ? index.chunks.filter((c) => filterDocIds.includes(c.docId)).map((c) => c.chunkId)
    : index.chunks.map((c) => c.chunkId);

  const results: RetrievalResult[] = [];

  for (const cid of candidateChunkIds) {
    const chunk = chunkMap.get(cid);
    if (!chunk) continue;

    const kScore = (keywordScores.get(cid) || 0) / Math.max(queryKeywords.length, 1);

    let sScore = 0;
    if (semanticWeight > 0 && chunk.embedding) {
      // In a full semantic setup we'd compute the query embedding first.
      // Here we treat keyword overlap as a proxy when no query embedding is available.
      // This keeps the architecture slot open for future embedding integration.
      sScore = kScore; // placeholder; replace with real semantic when provider ready
    }

    const combined = keywordWeight * kScore + semanticWeight * sScore;

    if (combined > 0) {
      results.push({
        chunkId: cid,
        docId: chunk.docId,
        fileName: docMap.get(chunk.docId) || 'unknown',
        text: chunk.text,
        heading: chunk.heading,
        score: combined,
        keywordScore: kScore,
        semanticScore: sScore,
      });
    }
  }

  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/**
 * Format retrieval results into a citation-friendly string for prompts.
 */
export function formatRetrievalResultsForPrompt(results: RetrievalResult[]): string {
  if (results.length === 0) return 'No relevant knowledge base entries found.';

  return results
    .map((r, i) => {
      const header = r.heading ? `[${r.fileName} — ${r.heading}]` : `[${r.fileName}]`;
      return `${i + 1}. ${header}\n${r.text}`;
    })
    .join('\n\n');
}
