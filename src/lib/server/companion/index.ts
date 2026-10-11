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
} from './ledger';
export { publish, subscribe, subscriberCount } from './bus';
export {
  recordPresence,
  getPresence,
  listPresence,
  listActiveLearners,
  restorePresence,
  RETURNING_GAP_MS,
  type PresenceRecord,
} from './presence';
export { deriveLearningState, peekEngagement } from './state';
export { planNudge, injectGuidance, COMPANION_AGENT_ID } from './nudge';
export { checkEvolution, readEvolutionState } from './evolution-watch';
export {
  startCompanionHeartbeat,
  ensureCompanionStarted,
  companionHeartbeatRunning,
} from './heartbeat';
