/**
 * Knowledge Hub — Retriever
 *
 * Hybrid retrieval: keyword-based (always) + semantic (optional).
 * Returns ranked chunks with source attribution for agent citations.
 */

import { loadIndex, type KnowledgeIndex } from './indexer';
import { extractKeywords } from './chunker';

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
 * Keyword-based retrieval using the inverted index.
 */
function retrieveByKeywords(
  index: KnowledgeIndex,
  queryKeywords: string[],
): Map<string, number> {
  const scores = new Map<string, number>();

  for (const kw of queryKeywords) {
    const chunkIds = index.invertedIndex[kw] || [];
    for (const cid of chunkIds) {
      scores.set(cid, (scores.get(cid) || 0) + 1);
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

  const index = await loadIndex(baseId);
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
