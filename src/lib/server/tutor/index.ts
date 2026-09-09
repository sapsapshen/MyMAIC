/**
 * TutorBot — Phase 3 Public API
 */

export {
  createTutorSession,
  loadTutorSession,
  addTutorMessage,
  runTutorReply,
  generateCoWriterDraft,
  polishCoWriterDraft,
  generateStudentNavigatorArtifacts,
  listTutorSessions,
  type TutorSession,
  type TutorMessage,
  type TutorCapability,
  type CoWriterOutputType,
  type AsyncDebatePlan,
  type AsyncDebateRolePlan,
  type AsyncDebateRoundPlan,
  type ConceptRelationshipMap,
  type ConceptRelationshipNode,
  type ConceptRelationshipEdge,
  type StudentNavigatorArtifacts,
  type TutorReplyInput,
  type TutorReplyResult,
} from './tutor-bot';

export {
  TUTOR_CAPABILITIES,
  getCapabilityDescriptor,
  listCapabilities,
  analyzeQuizResults,
  generateLearningInsights,
  recommendCapability,
  generateStudyPlan,
  type CapabilityDescriptor,
  type LearningInsightsInput,
  type LearningInsightsResult,
} from './tutor-capabilities';

export {
  startDiagnosis,
  evaluateAnswer,
  getDiagnosisSummary,
  type DiagnosticQuestion,
  type DiagnosisSession,
} from './weakness-diagnoser';

export {
  generateReviewQuiz,
  scoreReviewQuiz,
  type ReviewQuiz,
} from './review-quiz-generator';
