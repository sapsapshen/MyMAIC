export interface ChatLine {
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

export interface SupportScript {
  id: string;
  label: string;
  text: string;
}

export interface SupportNeed {
  id: string;
  label: string;
  text: string;
}

export interface SupportEvent {
  id: string;
  label: string;
  createdAt: number;
}

export interface TeacherSupportCard {
  now: string;
  next: string;
  sayBack?: string;
  caregiverNote?: string;
}

export interface ScenePlaybackAction {
  id: string;
  role: 'teacher' | 'assistant' | 'student';
  actor: string;
  label: string;
  detail: string;
}

export interface LessonVisualFrame {
  src: string;
  alt: string;
  label: string;
  hint: string;
}

export interface VoiceAsrState {
  isRecording: boolean;
  isSupported: boolean;
  error: string | null;
}

export interface VoiceRecorderState {
  isRecording: boolean;
  isSupported: boolean;
  error: string | null;
}

export interface VoiceTtsState {
  isSpeaking: boolean;
  isSupported: boolean;
  stop: () => void;
}

export interface SupportSnapshot {
  questionsAsked: number;
  supportSignals: number;
  latestNeed: string;
}

export interface SupportTurnSummary {
  title: string;
  description: string;
}
