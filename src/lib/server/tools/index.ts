/**
 * Tool Loader — Phase 0
 *
 * Import this module once at application bootstrap to ensure all tools
 * are registered in the ToolRegistry.
 *
 * Side-effect: each imported tool file calls registerTool() on module load.
 */

// Search tools
import './web-search-tool';
import './video-search-tool';

// Parse tools
import './pdf-parse-tool';

// Knowledge tools
import './knowledge-retrieval-tool';

// Study-Mate integration (Phase 2)
import './curriculum-designer-tool';

// Media tools
import './tts-tool';
import './asr-tool';

// Re-export schemas for type-safe usage in Capabilities
export { WebSearchToolInputSchema, type WebSearchToolInput } from './web-search-tool';
export {
  ExternalVideoSearchInputSchema,
  InternalVideoSearchInputSchema,
  type ExternalVideoSearchInput,
  type InternalVideoSearchInput,
} from './video-search-tool';
export { PdfParseToolInputSchema, type PdfParseToolInput } from './pdf-parse-tool';
export { TtsToolInputSchema, type TtsToolInput } from './tts-tool';
export { AsrToolInputSchema, type AsrToolInput } from './asr-tool';
export { KnowledgeRetrievalInputSchema, type KnowledgeRetrievalInput } from './knowledge-retrieval-tool';
export {
  CurriculumDesignerInputSchema,
  executeCurriculumDesigner,
  type CurriculumDesignerInput,
  type CurriculumDesignerOutput,
} from './curriculum-designer-tool';
