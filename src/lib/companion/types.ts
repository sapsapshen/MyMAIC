/**
 * Study-Mate 学习伴侣 Agent — 前后端共享类型。
 *
 * 前端（StudyCompanionDock）与后端（state.ts / API 路由）都从这里取类型，
 * 避免两侧各写一份而漂移。
 */

export type CompanionEngagement = 'focused' | 'idle' | 'away' | 'returning' | 'offline';
export type CompanionPresenceState = 'online' | 'idle' | 'away' | 'offline';

export type CompanionEventSource =
  | 'heartbeat'
  | 'presence'
  | 'signal'
  | 'nudge'
  | 'evolution'
  | 'runtime';

export interface CompanionEvent {
  id: string;
  learnerId: string;
  seq: number;
  at: number;
  kind: string;
  phase?: string | null;
  source: CompanionEventSource;
  payload: Record<string, unknown>;
  prevHash?: string | null;
  hash: string;
  runId?: string | null;
}

export interface CompanionDueReview {
  id: string;
  topic: string;
  importance: 'low' | 'medium' | 'high';
  occurrenceCount: number;
}

export interface CompanionSuggestedAction {
  kind: 'practice' | 'review' | 'rest' | 'explore';
  nodeId?: string | null;
  label: string;
}

export interface CompanionNudge {
  text: string;
  kind: string;
  guidanceHash: string;
  /** 生成方式：template = 规则模板；llm = 模型改写；fallback = 模型失败后回退 */
  generator: 'template' | 'llm' | 'fallback';
}

/**
 * nudge 的语义类型：`nudge.ts` 的规则模板产出的 `kind`。
 *
 * 运行日志用它做"语言中性的摘要"——提示文案是一句话，只在它的生成语言与
 * 页面语言一致时才直接显示；否则显示这里对应的标签，避免英文页面里冒出中文。
 */
export type CompanionNudgeKind =
  | 'rest'
  | 'returning'
  | 'review'
  | 'practice'
  | 'continue'
  | 'invite';

export interface LearningState {
  learnerId: string;
  at: number;
  engagement: CompanionEngagement;
  presence: {
    route: string | null;
    visibility: 'visible' | 'hidden' | null;
    lastSeenAt: number | null;
    dwellMs: number;
  };
  subjectId: string | null;
  subjectName: string | null;
  nodeId: string | null;
  nodeTitle: string | null;
  weakestNodeId: string | null;
  weakestNodeTitle: string | null;
  dueReview: CompanionDueReview[];
  momentum: number;
  sessionMinutes: number;
  streak: number;
  suggestedAction: CompanionSuggestedAction;
  nudge: CompanionNudge | null;
}

/** 进化阶段（写入 companion_events.phase） */
export type EvolutionPhase = 'observe' | 'evaluate' | 'accept' | 'rollback' | 'inject';
