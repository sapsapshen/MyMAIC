/**
 * Memory Layer — Phase 1
 *
 * Shared exports for learner profiles, agent memories, and session persistence.
 */

export {
  getLearnerProfile,
  saveLearnerProfile,
  createLearnerProfile,
  getOrCreateLearnerProfile,
  updateLearnerProfile,
  analyzeSessionAndUpdateProfile,
} from './learner-profile';

export type { LearnerProfile } from '@/lib/types';

export {
  getAgentMemory,
  saveAgentMemory,
  getOrCreateAgentMemory,
  addAgentObservation,
  updateAgentPersonalizationSnippet,
  type AgentMemory,
  type AgentObservation,
} from './agent-memory';

export {
  loadSession,
  saveSession,
  appendSessionMessage,
  type PersistedSession,
} from './session-store';

export {
  indexProfileKeywords,
  profileMatchesTopic,
  formatProfileForPrompt,
  formatAgentMemoryForPrompt,
} from './profile-indexer';
