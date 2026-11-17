/**
 * Companion 模块出口。
 *
 * 所有跨模块引用统一从这里取，避免深层相对路径散落。
 */

export {
  appendEvent,
  tailLedger,
  tailSystemLedger,
  verifyChain,
  ledgerRootDir,
  SYSTEM_LEARNER,
  type ChainVerifyResult,
} from './ledger.ts';
export { publish, subscribe, subscriberCount } from '@/modules/companion';
export {
  recordPresence,
  getPresence,
  listPresence,
  listActiveLearners,
  restorePresence,
  RETURNING_GAP_MS,
  type PresenceRecord,
} from './presence.ts';
export { deriveLearningState, peekEngagement } from './state.ts';
export { planNudge, injectGuidance, COMPANION_AGENT_ID } from './nudge.ts';
export { checkEvolution, readEvolutionState } from './evolution-watch.ts';
export {
  startCompanionHeartbeat,
  ensureCompanionStarted,
  companionHeartbeatRunning,
} from './heartbeat.ts';
