/**
 * Knowledge Hub — Phase 2
 *
 * Exports for document chunking, indexing, and retrieval.
 */

export {
  chunkText,
  extractKeywords,
  type TextChunk,
  type ChunkerOptions,
} from './chunker';

export {
  loadIndex,
  createKnowledgeBase,
  deleteKnowledgeBase,
  listKnowledgeBases,
  addDocumentToKnowledgeBase,
  removeDocumentFromKnowledgeBase,
  type KnowledgeIndex,
  type KnowledgeChunk,
  type KnowledgeDocument,
} from './indexer';

export {
  retrieveFromKnowledgeBase,
  formatRetrievalResultsForPrompt,
  type RetrievalResult,
  type RetrieveOptions,
} from './retriever';
