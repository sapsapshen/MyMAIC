export type ConflictTag =
  | 'model-overtrust'
  | 'single-path-bias'
  | 'speed-bias'
  | 'engagement-illusion';

const CONFLICT_TAGS = new Set<ConflictTag>([
  'model-overtrust',
  'single-path-bias',
  'speed-bias',
  'engagement-illusion',
]);

export function isConflictTag(value: unknown): value is ConflictTag {
  return typeof value === 'string' && CONFLICT_TAGS.has(value as ConflictTag);
}

export type ClassroomLoopStage = 'entered' | 'engaged' | 'validated';
export type BlindspotHealingVerdict = 'pending' | 'progress' | 'corrected' | 'followup';
export type ExploreRecommendationKey =
  | 'enter-classroom'
  | 'ask-for-evidence'
  | 'consolidate-with-mentor'
  | 'slow-down-and-support';

export const EXPLORE_FINGERPRINT_STORAGE_KEY = 'mymaic:explore-fingerprint';

export interface ExploreClassroomStatus {
  stage: ClassroomLoopStage;
  sceneTitle: string;
  questionCount: number;
  supportSignalCount: number;
  updatedAt: number;
}

export interface ExploreHealingStatus {
  verdict: BlindspotHealingVerdict;
  recommendationKey: ExploreRecommendationKey;
  updatedAt: number;
}

export interface ExploreFingerprintSummary {
  scenarioId: string;
  scenarioTopic: string;
  blindspots: ConflictTag[];
  mentorPrompt: string;
  linkedClassroomId: string | null;
  classroomStatus?: ExploreClassroomStatus;
  healingStatus?: ExploreHealingStatus;
}

export interface StoredExploreFingerprint extends ExploreFingerprintSummary {
  selectedOptions: Record<string, string>;
  counterHypothesis: string;
  updatedAt: number;
}

export function deriveExploreHealingStatus(
  classroomStatus?: ExploreClassroomStatus | null,
): ExploreHealingStatus {
  const updatedAt = Date.now();
  if (!classroomStatus) {
    return {
      verdict: 'pending',
      recommendationKey: 'enter-classroom',
      updatedAt,
    };
  }

  const supportHeavy = classroomStatus.supportSignalCount >= Math.max(2, classroomStatus.questionCount + 1);
  if (supportHeavy) {
    return {
      verdict: 'followup',
      recommendationKey: 'slow-down-and-support',
      updatedAt,
    };
  }

  if (classroomStatus.stage === 'validated') {
    return {
      verdict: 'corrected',
      recommendationKey: 'consolidate-with-mentor',
      updatedAt,
    };
  }

  if (classroomStatus.stage === 'engaged') {
    return {
      verdict: 'progress',
      recommendationKey: 'ask-for-evidence',
      updatedAt,
    };
  }

  return {
    verdict: 'pending',
    recommendationKey: 'enter-classroom',
    updatedAt,
  };
}

export function isSameClassroomStatus(
  current?: ExploreClassroomStatus | null,
  next?: ExploreClassroomStatus | null,
): boolean {
  return (
    (current?.stage ?? null) === (next?.stage ?? null)
    && (current?.sceneTitle ?? '') === (next?.sceneTitle ?? '')
    && (current?.questionCount ?? 0) === (next?.questionCount ?? 0)
    && (current?.supportSignalCount ?? 0) === (next?.supportSignalCount ?? 0)
  );
}

export function isSameHealingStatus(
  current?: ExploreHealingStatus | null,
  next?: ExploreHealingStatus | null,
): boolean {
  return (
    (current?.verdict ?? null) === (next?.verdict ?? null)
    && (current?.recommendationKey ?? null) === (next?.recommendationKey ?? null)
  );
}
