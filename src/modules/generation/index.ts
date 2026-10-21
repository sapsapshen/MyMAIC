export {
  generateClassroom,
  type ClassroomGenerationEngine,
  type ClassroomGenerationInput,
  type ClassroomGenerationResult,
  type ClassroomGeneratorDeps,
} from './classroom.ts';
export {
  WebSearchUnavailableError,
  performWebSearch,
  parseDuckDuckGoHtml,
  type WebSearchOptions,
} from './sources.ts';
export { analyzePdf, extractPdfText, type PdfExtraction, type PdfSource } from './pdf.ts';
export {
  buildVideoQuery,
  parseVideoDuration,
  scoreVideoRelevance,
  searchExternalVideos,
  searchInternalVideoChunks,
  stripVideoMarkup,
  type VideoSearchOptions,
} from './videos.ts';
export {
  PDF_UPLOAD_MAX_BYTES,
  deletePdfUpload,
  readPdfUpload,
  savePdfUpload,
  type StoredPdf,
  type StoredPdfMeta,
} from './pdf-store.ts';
