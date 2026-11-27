export type GenerationStepId =
  | 'pdf-analysis'
  | 'web-search'
  | 'agent-generation'
  | 'outline'
  | 'slide-content'
  | 'actions';

export interface GenerationStep {
  id: GenerationStepId;
  title: string;
  description: string;
}

export interface CourseDraft {
  requirement: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  webSearch: boolean;
  includeVoice: boolean;
  includeVideoSearch: boolean;
  includeVideoGeneration: boolean;
  promptHints?: {
    presetId: string;
    classroomPrompt: string;
    videoPrompt: string;
  };
  pdfName?: string;
  pdfSizeBytes?: number;
  pdfUploadId?: string;
  uploadedPpt?: {
    sourceUrl: string;
    sourceName?: string;
    sourceDeckId?: string;
  };
  agentConfig?: {
    mode: 'preset' | 'auto';
    selectedIds: string[];
    maxDiscussionRounds: number;
  };
}

export interface GeneratedScene {
  id: string;
  title: string;
  summary: string;
  beats: string[];
  visual?: SceneVisualPack;
}

export interface SceneVisualCard {
  id: string;
  title: string;
  caption: string;
  imagePrompt: string;
  gradient: string;
  accentColor: string;
}

export interface SceneVisualPack {
  mode: 'guided' | 'explore';
  headline: string;
  artDirection: string;
  atmosphere: string;
  imagePrompt: string;
  palette: string[];
  cards: SceneVisualCard[];
  exploreQuestions: string[];
}

export interface GeneratedAgent {
  id: string;
  name: string;
  role: 'teacher' | 'assistant' | 'student';
  persona: string;
  accentColor: string;
}

// ============================================================
// Quiz System Types
// ============================================================

export type QuizQuestionType = 'single-choice' | 'multiple-choice' | 'short-answer';

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  question: string;
  options?: string[];
  correctAnswer: string | string[];
  explanation?: string;
  points: number;
}

export interface QuizScene {
  id: string;
  title: string;
  questions: QuizQuestion[];
}

export interface QuizAnswer {
  questionId: string;
  answer: string | string[];
  isCorrect?: boolean;
  pointsEarned?: number;
}

export interface QuizResult {
  score: number;
  totalPoints: number;
  percentage: number;
  answers: QuizAnswer[];
  feedback: string;
}

export interface TranscriptionResult {
  transcript: string;
  provider: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
}

export type ASRProviderId = 'mock' | 'openai-whisper';

export type TTSProviderId = 'mock' | 'minimum-local' | 'edge-tts';

export type TtsStabilityPresetId = 'balanced' | 'stable' | 'fast' | 'custom';

export type VideoGenerationProviderId = 'local-ppt-slideshow';
export type VideoGenerationActiveEngineId =
  | 'local-workspace'
  | 'deck-snapshot'
  | 'local-compositor'
  | 'edge-tts'
  | 'remotion';
export type VideoGenerationRenderEngineId = 'remotion';

export interface ASRProviderSettings {
  providerId: ASRProviderId;
  openaiApiKey: string;
  openaiBaseUrl: string;
  openaiModel: string;
  timeoutMs: number;
}

export interface TTSProviderSettings {
  providerId: TTSProviderId;
  openaiApiKey: string;
  openaiBaseUrl: string;
  openaiModel: string;
  openaiVoice: string;
  timeoutMs: number;
  tuningPreset: TtsStabilityPresetId;
  device: 'auto' | 'cuda' | 'cpu';
  mirror: 'huggingface' | 'hf-mirror';
  nfe: number;
  guidanceMethod: 'cfg' | 'apg';
  guidanceStrength: number;
  seed: number;
}

export interface VideoProviderSettings {
  generationProvider: VideoGenerationProviderId;
  openaiApiKey: string;
  openaiBaseUrl: string;
  openaiModel: string;
  timeoutMs: number;
}

export interface ProviderSettings {
  asr: ASRProviderSettings;
  tts: TTSProviderSettings;
  video: VideoProviderSettings;
}

export interface ProviderSecrets {
  asr: {
    openaiApiKey: string;
  };
  tts: {
    openaiApiKey: string;
  };
  video: {
    openaiApiKey: string;
  };
}

export interface ResearchSource {
  id: string;
  title: string;
  url: string;
  kind: 'web' | 'video';
}

export interface ExternalVideoResult {
  id: string;
  title: string;
  platform: string;
  url: string;
  durationSec: number;
  relevance: number;
  thumbnailUrl?: string;
  author?: string;
}

export interface InternalVideoChunkResult {
  id: string;
  libraryVideoId: string;
  title: string;
  startSec: number;
  endSec: number;
  summary: string;
  relevance: number;
}

export interface VideoGenerationTask {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  progress: number;
  stage?: string;
  stageMessage?: string;
  mode: VideoGenerationProviderId;
  activeEngine: VideoGenerationActiveEngineId;
  renderEngine: VideoGenerationRenderEngineId;
  prompt: string;
  outputUrl?: string;
  createdAt: number;
  updatedAt: number;
  error?: string;
}

export interface PdfAnalysisResult {
  documentName: string;
  summary: string;
  warnings: string[];
}

export interface WebSearchResult {
  context: string;
  sources: ResearchSource[];
}

export interface SceneContentResult {
  title: string;
  summary: string;
  beats: string[];
}

export interface SceneActionResult {
  actions: string[];
}

export interface ClassroomChatMessage {
  id: string;
  role: 'teacher' | 'assistant' | 'student';
  speaker: string;
  text: string;
  createdAt: number;
  /** Pedagogical quality tier (TIER_1=excellent, TIER_2=acceptable, TIER_3=poor) */
  scoreTier?: 'TIER_1' | 'TIER_2' | 'TIER_3';
  /** Human-readable explanation of the quality score */
  scoreExplanation?: string;
  /** Actionable next-step suggestion for the learner */
  suggestedAction?: string;
}

export interface ClassroomTraceReply {
  agentId: string;
  role: 'teacher' | 'assistant' | 'student';
  speaker: string;
  text: string;
  supportCard?: {
    now: string;
    next: string;
    sayBack?: string;
    caregiverNote?: string;
  };
  /** Pedagogical quality tier (TIER_1=excellent, TIER_2=acceptable, TIER_3=poor) */
  tier?: 'TIER_1' | 'TIER_2' | 'TIER_3';
  /** Human-readable explanation of the quality score */
  scoreExplanation?: string;
  /** Actionable next-step suggestion for the learner */
  suggestedAction?: string;
}

export type AgentTraceEventType =
  | 'text'
  | 'thinking'
  | 'tool_use'
  | 'tool_result'
  | 'error'
  | 'completed'
  | 'failed';

export interface AgentTraceEvent {
  id: string;
  runId: string;
  classroomId: string;
  sceneId?: string;
  turnId: string;
  agentId: string;
  agentRole: 'teacher' | 'assistant' | 'student';
  seq: number;
  type: AgentTraceEventType;
  createdAt: number;
  content?: string;
  tool?: string;
  input?: Record<string, unknown>;
  output?: string;
  error?: string;
}

export interface AgentRun {
  id: string;
  classroomId: string;
  sceneId?: string;
  turnId: string;
  agentId: string;
  role: 'teacher' | 'assistant' | 'student';
  speaker: string;
  status: 'running' | 'completed' | 'failed';
  createdAt: number;
  updatedAt: number;
  events: AgentTraceEvent[];
}

export interface ClassroomInteractionTurn {
  id: string;
  classroomId: string;
  sceneId?: string;
  sceneTitle?: string;
  studentMessageId: string;
  runIds: string[];
  createdAt: number;
}

export interface ClassroomInteractionSession {
  version: 1;
  transcript: ClassroomChatMessage[];
  turns: ClassroomInteractionTurn[];
  runs: AgentRun[];
  updatedAt: number;
}

export interface ClassroomPayload {
  id: string;
  title: string;
  subject: string;
  updatedAt: number;
  sceneCount: number;
  scenes: GeneratedScene[];
  agents: GeneratedAgent[];
  sources: ResearchSource[];
  /** Configured number of roundtable discussion rounds (from the practice page). */
  maxDiscussionRounds?: number;
  interaction?: ClassroomInteractionSession;
  generatedVideo?: GeneratedClassroomVideo;
  /**
   * The deck this classroom was built from. Stored with the classroom so the stage and playback
   * still have slides on another device or after the browser's local cache is gone.
   */
  pptPreview?: PptPreviewSnapshot | null;
  /**
   * The render task this classroom's video comes from. Kept even before the render finishes so any
   * device can poll it and write the result back, instead of only the tab that submitted it.
   */
  videoTaskId?: string;
  generation?: {
    engine: 'llm' | 'deck' | 'deterministic';
    warnings: string[];
    generatedAt: number;
  };
}

export interface DemoClassroom {
  id: string;
  title: string;
  subject: string;
  updatedAt: number;
  sceneCount: number;
}

export interface GeneratedClassroomVideo {
  classroomId: string;
  classroomTitle: string;
  outputUrl: string;
  mode?: VideoGenerationProviderId;
  renderEngine?: VideoGenerationRenderEngineId;
  taskId?: string;
  updatedAt: number;
}

export interface GeneratedPptDeck {
  id: string | null;
  outputUrl: string;
  slideCount: number | null;
  source: 'uploaded' | 'generated';
  sourceName?: string;
}

export type PptGenerationStage = 'init' | 'llm' | 'pptx' | 'preview' | 'done';

export interface PptGenerationTask {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  progress: number;
  stage: PptGenerationStage;
  message: string;
  createdAt: number;
  updatedAt: number;
  error?: string;
  result?: {
    ppt: GeneratedPptDeck;
    preview: PptPreviewSnapshot | null;
    videoTaskId?: string;
  };
}

export interface PptPreviewSnapshot {
  title: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  slides: Array<{
    kind?: 'cover' | 'chapter' | 'content' | 'recap';
    chapterTitle?: string;
    title: string;
    bullets: string[];
    narration: string;
    visualDirection?: string;
    layoutHint?: SlideLayoutHint;
    highlightStat?: string;
    visual?: SlideVisual;
  }>;
}

/** 内容页版式提示：渲染器据此切换 cards / timeline / compare / chart-table 四种构图。 */
export type SlideLayoutHint = 'cards' | 'timeline' | 'compare' | 'chart-table';

export type SlideVisual =
  | {
      type: 'chart';
      chartType: 'bar' | 'line' | 'pie';
      title?: string;
      categories: string[];
      series: Array<{ name: string; values: number[] }>;
    }
  | {
      type: 'table';
      title?: string;
      headers: string[];
      rows: string[][];
    }
  | {
      type: 'diagram';
      variant: 'process' | 'compare' | 'cards';
      title?: string;
      items: Array<{ label: string; detail?: string }>;
    }
  | { type: 'none' };

export interface GenerationSession {
  id: string;
  draft: CourseDraft;
  classroomId: string;
  classroomTitle: string;
  providerSettings?: ProviderSettings;
  pptGenerationTaskId?: string;
  pptDeck?: GeneratedPptDeck;
  pptPreview?: PptPreviewSnapshot | null;
  scenes?: GeneratedScene[];
  parsedPdf?: PdfAnalysisResult;
  research?: WebSearchResult;
  externalVideos?: ExternalVideoResult[];
  internalVideoChunks?: InternalVideoChunkResult[];
  videoGenerationTaskId?: string;
}

export interface GenerationStepEvent {
  type: 'step';
  stepId: GenerationStepId;
  statusMessage: string;
}

export interface GenerationDoneEvent {
  type: 'done';
  classroom: ClassroomPayload;
}

export interface GenerationErrorEvent {
  type: 'error';
  message: string;
}

// ============================================================
// Interactive Scene Types (Phase 3)
// ============================================================

export type InteractiveWidgetKind =
  | 'drag-drop'
  | 'fill-blank'
  | 'code-block'
  | 'sequence-builder'
  | 'slider'
  | 'toggle';

export interface InteractiveWidget {
  id: string;
  kind: InteractiveWidgetKind;
  label: string;
  /** JSON-encoded initial state for the widget */
  initialState: string;
  /** JSON schema or freeform hint text */
  validation?: string;
}

export interface InteractiveScene {
  id: string;
  title: string;
  description: string;
  /** HTML/JS/CSS snippet rendered inside a shadow DOM sandbox */
  htmlContent: string;
  /** Widget descriptors referenced by the HTML content */
  widgets: InteractiveWidget[];
  /** Narrator script to show alongside the interactive */
  narration?: string;
}

// ============================================================
// PBL Project-Based Learning Types (Phase 3)
// ============================================================

export type PBLEmilestoneStatus = 'locked' | 'active' | 'submitted' | 'approved';

export interface PBLRole {
  id: string;
  name: string;
  persona: string;
  responsibilities: string[];
  accentColor: string;
}

export interface PBLMilestone {
  id: string;
  index: number;
  title: string;
  description: string;
  deliverableHint: string;
  status: PBLEmilestoneStatus;
  submittedContent?: string;
  feedback?: string;
}

export interface PBLSession {
  id: string;
  classroomId: string;
  title: string;
  theme: string;
  roles: PBLRole[];
  milestones: PBLMilestone[];
  currentRoleId: string | null;
}

// ============================================================
// Guided Learning & Co-Writer Types (Phase 4)
// ============================================================

export type LearningPathNodeType = 'content' | 'checkpoint' | 'quiz' | 'branch';
export type LearningPathNodeStatus = 'locked' | 'available' | 'completed';

export interface LearningPathNode {
  nodeId: string;
  sceneId?: string;
  type: LearningPathNodeType;
  title: string;
  status: LearningPathNodeStatus;
  checkQuestion?: string;
  branches?: Array<{ condition: string; targetNodeId: string }>;
}

export interface LearningPath {
  classroomId: string;
  nodes: LearningPathNode[];
  currentNodeId?: string;
}

export type CoWriterAction = 'simplify' | 'expand' | 'translate' | 'visualize' | 'research';

export interface CoWriterEdit {
  id: string;
  originalText: string;
  editedText: string;
  action: CoWriterAction;
  applied: boolean;
  timestamp: number;
}

export interface SceneContentPatch {
  sceneId: string;
  edits: CoWriterEdit[];
  isUserEdited: boolean;
}

// ============================================================
// Analytics & Learning Profile Types (Teacher Paid Features)
// ============================================================

export interface ConceptMastery {
  concept: string;
  score: number; // 0-100
  lastUpdated: number;
  sessionCount: number;
}

export interface SessionRecord {
  sessionId: string;
  classroomId: string;
  timestamp: number;
  interactionCount: number;
  conceptsCovered: string[];
  engagementScore: number; // 0-100 heuristic
  questionsAsked: number;
  supportSignals: number;
}

export interface LearnerProfile {
  id: string;
  createdAt: number;
  updatedAt: number;
  masteredConcepts: string[];
  weakConcepts: string[];
  preferredStyle: 'step-by-step' | 'overview-first' | 'analogy-driven' | 'practice-heavy';
  avgSessionDurationMin: number;
  totalClassroomsCompleted: number;
  memorySummary: string;
  // Analytics extensions
  sessions: SessionRecord[];
  conceptMastery: ConceptMastery[];
  engagementTrend: number[]; // last 10 session engagement scores
  totalInteractions: number;
  lastSessionAt: number;
}

export interface StudentAnalytics {
  learnerId: string;
  displayName: string;
  masteryAverage: number;
  engagementAverage: number;
  sessionCount: number;
  weakConcepts: string[];
  strongConcepts: string[];
  lastActiveAt: number;
}

export interface ClassConceptHeatmap {
  concept: string;
  classAverage: number;
  studentScores: Record<string, number>; // learnerId -> score
}

export interface ClassAnalytics {
  classroomId: string;
  generatedAt: number;
  totalStudents: number;
  classAverageMastery: number;
  classAverageEngagement: number;
  totalInteractions: number;
  weakConcepts: Array<{ concept: string; classAverage: number; studentCount: number }>;
  strongConcepts: Array<{ concept: string; classAverage: number; studentCount: number }>;
  studentProfiles: StudentAnalytics[];
  conceptHeatmap: ClassConceptHeatmap[];
  engagementTrend: Array<{ timestamp: number; averageScore: number }>;
}

// ============================================================
// Differentiated Lesson Plan Types
// ============================================================

export interface LessonTier {
  tier: 'base' | 'standard' | 'advanced';
  label: string;
  description: string;
  objectives: string[];
  activities: string[];
  assessmentHints: string[];
  estimatedDurationMin: number;
}

export interface DifferentiatedLessonPlan {
  classroomId: string;
  sceneId?: string;
  concept: string;
  tiers: LessonTier[];
  generatedAt: number;
}
