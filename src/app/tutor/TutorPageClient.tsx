'use client';

import { Suspense, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BookOpen,
  Compass,
  History,
  MessageSquare,
  Network,
  Plus,
} from 'lucide-react';
import {
  deriveExploreHealingStatus,
  EXPLORE_FINGERPRINT_STORAGE_KEY,
  isConflictTag,
  type ExploreRecommendationKey,
  type ExploreFingerprintSummary,
} from '@/lib/explore-fingerprint';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { loadClassroomSnapshot, loadRecentClassrooms, saveClassroomSnapshot, saveRecentClassroom } from '@/lib/storage';
import type { ClassroomPayload, GeneratedAgent } from '@/lib/types';
import styles from './tutor.module.css';

import {
  CAPABILITY_OPTIONS,
  DISPLAY_SERIF_STYLE,
  type CapabilityOptionValue,
  type TutorLanguage,
  getTutorContent,
} from './tutor-config';
import {
  TutorBootstrapStatus,
  TutorQuizPreviewPanel,
  TutorSessionsPanel,
} from './tutor-support-panels';
import { TutorSessionView } from './TutorSessionView';
import { openCompanion } from '@/lib/companion/events';

interface TutorMessage {
  id: string;
  role: 'user' | 'tutor' | 'system' | 'teacher' | 'assistant' | 'student';
  text: string;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

interface TutorSession {
  sessionId: string;
  learnerId: string;
  linkedClassroomId?: string;
  createdAt: number;
  updatedAt: number;
  messages: TutorMessage[];
  activeCapabilities: CapabilityOptionValue[];
}

interface ReviewQuizPreview {
  concept: string;
  questions: Array<{
    id: string;
    question: string;
  }>;
}

interface ReviewQuizQuestion {
  id: string;
  type: 'single-choice' | 'multiple-choice' | 'short-answer';
  question: string;
  options?: string[];
  correctAnswer: string | string[];
  explanation?: string;
  points: number;
}

interface ReviewQuizState {
  quizId: string;
  learnerId: string;
  concept: string;
  questions: ReviewQuizQuestion[];
  createdAt: number;
}

interface ReviewQuizScore {
  score: number;
  totalPoints: number;
  percentage: number;
  weakAreas: string[];
}

interface DiagnosisQuestionState {
  id: string;
  concept: string;
  question: string;
  options?: string[];
  correctAnswer?: string;
  explanation: string;
  hint: string;
}

interface DiagnosisSessionState {
  learnerId: string;
  concept: string;
  questions: DiagnosisQuestionState[];
  currentIndex: number;
  answers: Array<{ questionId: string; correct: boolean }>;
}

interface DiagnosisFeedbackState {
  correct: boolean;
  explanation: string;
  hint: string;
  nextQuestion?: DiagnosisQuestionState;
}

interface DiagnosisSummaryState {
  concept: string;
  total: number;
  correct: number;
  masteryLevel: 'weak' | 'developing' | 'strong';
}

interface LearningInsightsState {
  readinessLevel: 'support' | 'core' | 'stretch';
  readinessLabel: string;
  summary: string;
  evidence: string[];
  focusConcepts: string[];
  classSignals: string[];
  differentiatedPlan: Array<{
    tier: 'support' | 'core' | 'stretch';
    title: string;
    objective: string;
    teacherMoves: string[];
    learnerTask: string;
    triggerPrompt: string;
  }>;
  recommendedAction: {
    type: 'chat' | 'quiz' | 'cowriter';
    label: string;
    prompt: string;
  };
  target?: {
    learnerId: string;
    classroomId?: string | null;
    sessionId?: string | null;
  };
}

interface NavigatorDebateRole {
  id: string;
  name: string;
  stance: string;
  professionalLens: string;
  mustDefend: string;
  mustChallenge: string;
  deliverable: string;
}

interface NavigatorDebateRound {
  id: string;
  title: string;
  objective: string;
  studentPrompt: string;
  aiChallengePrompt: string;
  deliverable: string;
}

interface StudentNavigatorArtifactsState {
  debatePlan: {
    title: string;
    scenario: string;
    professionalContext: string;
    learnerOutcome: string;
    roles: NavigatorDebateRole[];
    rounds: NavigatorDebateRound[];
    rubric: string[];
    asyncCadence: string[];
  };
  conceptMap: {
    focusQuestion: string;
    nodes: Array<{
      id: string;
      label: string;
      kind: 'concept' | 'stakeholder' | 'constraint' | 'evidence' | 'decision';
      summary: string;
    }>;
    edges: Array<{
      source: string;
      target: string;
      label: string;
      whyItMatters: string;
    }>;
    inquiryMoves: string[];
    challengeQuestion: string;
  };
}

interface GuidedActionStep {
  title: string;
  detail: string;
}

type PendingAction =
  | 'bootstrap'
  | 'create'
  | 'send'
  | 'learning-insights'
  | 'quiz'
  | 'quiz-score'
  | 'diagnosis-start'
  | 'diagnosis-submit'
  | 'knowledge-ask'
  | 'navigator-ask'
  | 'navigator-generate'
  | 'cowriter-generate'
  | 'cowriter-polish'
  | null;
type WorkspaceView = 'chat' | 'navigator' | 'guided-learning' | 'knowledge' | 'memory' | 'cowriter';
type CoWriterOutputType = 'summary-article' | 'topic-report' | 'knowledge-graph' | 'revision-notes' | 'glossary' | 'question-bank';
type RecentClassroomSuggestion = {
  classroomId: string;
  learnerId: string;
  title: string;
  subject?: string;
  updatedAt: number;
  participantRoles: GeneratedAgent['role'][];
  source: 'storage' | 'session';
};

const STANDALONE_LEARNER_PREFIX = 'standalone-';

const CO_WRITER_CONTEXT_PREVIEW_LIMIT = 4200;
const NAVIGATOR_CONTEXT_PREVIEW_LIMIT = 7600;
const DEFAULT_COWRITER_OUTPUT_TYPE: CoWriterOutputType = 'summary-article';

function isStandaloneLearnerId(value: string | undefined): boolean {
  return Boolean(value && value.startsWith(STANDALONE_LEARNER_PREFIX));
}

function isStandaloneSession(session: TutorSession | null | undefined): boolean {
  return Boolean(session && !session.linkedClassroomId && isStandaloneLearnerId(session.learnerId));
}

function buildStandaloneLearnerId(): string {
  return `${STANDALONE_LEARNER_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildTutorAssessmentStorageKey(sessionId: string | undefined, learnerId: string, classroomId = ''): string {
  if (sessionId) {
    return `tutor-assessment:${sessionId}`;
  }

  if (learnerId && classroomId) {
    return `tutor-assessment:learner:${learnerId}:classroom:${classroomId}`;
  }

  if (learnerId) {
    return `tutor-assessment:learner:${learnerId}`;
  }

  if (classroomId) {
    return `tutor-assessment:classroom:${classroomId}`;
  }

  return '';
}

function buildTutorWorkspaceStorageKey(sessionId: string | undefined, learnerId: string, classroomId = ''): string {
  if (sessionId) {
    return `tutor-workspace:${sessionId}`;
  }

  if (learnerId && classroomId) {
    return `tutor-workspace:learner:${learnerId}:classroom:${classroomId}`;
  }

  if (learnerId) {
    return `tutor-workspace:learner:${learnerId}`;
  }

  if (classroomId) {
    return `tutor-workspace:classroom:${classroomId}`;
  }

  return '';
}

function matchesLearningInsightsTarget(
  target: LearningInsightsState['target'] | undefined,
  learnerId: string,
  classroomId: string,
): boolean {
  if (!target) {
    return true;
  }

  const expectedTargetId = learnerId || classroomId;
  const actualTargetId = target.learnerId || target.classroomId || '';

  return actualTargetId === expectedTargetId && (target.classroomId || null) === (classroomId || null);
}

function isOpaqueSuggestionTitle(title: string, classroomId: string, learnerId: string): boolean {
  if (!title.trim()) {
    return true;
  }

  return title === learnerId || title === `${classroomId} · ${learnerId}` || title === classroomId;
}

function mergeRecentClassroomSuggestion(
  existing: RecentClassroomSuggestion,
  incoming: RecentClassroomSuggestion,
): RecentClassroomSuggestion {
  const preferIncoming = incoming.updatedAt >= existing.updatedAt;
  const base = preferIncoming ? incoming : existing;
  const incomingTitleIsOpaque = isOpaqueSuggestionTitle(incoming.title, incoming.classroomId, incoming.learnerId);
  const existingTitleIsOpaque = isOpaqueSuggestionTitle(existing.title, existing.classroomId, existing.learnerId);
  const mergedTitle = incomingTitleIsOpaque && !existingTitleIsOpaque
    ? existing.title
    : existingTitleIsOpaque && !incomingTitleIsOpaque
      ? incoming.title
      : (preferIncoming ? incoming.title : existing.title);

  return {
    ...base,
    learnerId: preferIncoming ? incoming.learnerId || existing.learnerId : existing.learnerId || incoming.learnerId,
    title: mergedTitle,
    subject: incoming.subject || existing.subject,
    participantRoles: incoming.participantRoles.length > 0 ? incoming.participantRoles : existing.participantRoles,
    updatedAt: Math.max(existing.updatedAt, incoming.updatedAt),
    source: preferIncoming ? incoming.source : existing.source,
    classroomId: existing.classroomId,
  };
}

function buildCoWriterContextDigest(
  classroom: ClassroomPayload | null,
  activeSession: TutorSession | null,
  language: TutorLanguage,
  maxLength = CO_WRITER_CONTEXT_PREVIEW_LIMIT,
): string {
  const sections: string[] = [];

  if (classroom) {
    sections.push(
      [
        `Classroom: ${classroom.title}`,
        classroom.subject ? `Subject: ${classroom.subject}` : '',
        classroom.updatedAt ? `Updated: ${new Date(classroom.updatedAt).toISOString()}` : '',
      ].filter(Boolean).join('\n'),
    );

    if (classroom.agents.length > 0) {
      sections.push([
        'Participants:',
        ...classroom.agents.map((agent) => `- ${agent.name} (${agent.role}): ${agent.persona}`),
      ].join('\n'));
    }

    if (classroom.scenes.length > 0) {
      sections.push([
        'Slides and scene beats:',
        ...classroom.scenes.slice(0, 8).map((scene, index) => [
          `${index + 1}. ${scene.title}`,
          scene.summary ? `   Summary: ${scene.summary}` : '',
          ...(scene.beats.slice(0, 4).map((beat) => `   - ${beat}`)),
        ].filter(Boolean).join('\n')),
      ].join('\n'));
    }

    if (classroom.sources.length > 0) {
      sections.push([
        'Reference sources:',
        ...classroom.sources.slice(0, 8).map((source) => `- [${source.kind}] ${source.title} (${source.url})`),
      ].join('\n'));
    }

    if (classroom.interaction?.transcript?.length) {
      sections.push([
        'Classroom discussion transcript:',
        ...classroom.interaction.transcript.slice(-14).map((turn) => `${turn.speaker} (${turn.role}): ${turn.text}`),
      ].join('\n'));
    }
  }

  const conversationalMessages = (activeSession?.messages || []).filter((message) => message.role !== 'system');
  if (conversationalMessages.length > 0) {
    sections.push([
      language === 'en-US'
        ? 'Current Mentor Pal dialogue:'
        : language === 'es-ES'
          ? 'Dialogo actual con Mentor Pal:'
          : '当前 Mentor Pal 对话：',
      ...conversationalMessages.slice(-14).map((message) => {
        const speaker = typeof message.metadata?.speaker === 'string'
          ? message.metadata.speaker
          : message.role === 'user'
            ? 'Learner'
            : message.role === 'tutor'
              ? 'Mentor Pal'
              : message.role;
        return `${speaker}: ${message.text}`;
      }),
    ].join('\n'));
  }

  return sections.join('\n\n').slice(0, maxLength);
}

const ROLE_LABELS: Record<TutorLanguage, Record<GeneratedAgent['role'], string>> = {
  'zh-CN': { teacher: '教师', assistant: '助教', student: '学生' },
  'en-US': { teacher: 'Teacher', assistant: 'Assistant', student: 'Student' },
  'es-ES': { teacher: 'Profesor', assistant: 'Asistente', student: 'Estudiante' },
};

function isCapabilityOptionValue(value: string): value is CapabilityOptionValue {
  return CAPABILITY_OPTIONS.some((option) => option.value === value);
}

function normalizeTutorSession(rawSession: TutorSession): TutorSession {
  const capabilityList = Array.isArray(rawSession.activeCapabilities)
    ? rawSession.activeCapabilities
    : [];
  const normalizedCapabilities = capabilityList.filter(isCapabilityOptionValue);

  return {
    ...rawSession,
    activeCapabilities: normalizedCapabilities.length > 0 ? normalizedCapabilities : ['post-class-qna'],
  };
}

const WORKSPACE_VIEW_ICONS: Record<WorkspaceView, typeof MessageSquare> = {
  chat: MessageSquare,
  navigator: Network,
  'guided-learning': Compass,
  knowledge: BookOpen,
  memory: History,
  cowriter: MessageSquare,
};

const PRIMARY_CAPABILITY_BY_WORKSPACE: Record<Exclude<WorkspaceView, 'memory'>, CapabilityOptionValue> = {
  chat: 'post-class-qna',
  navigator: 'socratic-dialogue',
  'guided-learning': 'weakness-diagnosis',
  knowledge: 'deep-research',
  cowriter: 'deep-research',
};

function getWorkspaceCapability(workspaceView: WorkspaceView, activeSession: TutorSession | null): CapabilityOptionValue {
  if (workspaceView === 'memory') {
    const firstCapability = activeSession?.activeCapabilities.find(isCapabilityOptionValue);
    return firstCapability || 'post-class-qna';
  }

  return PRIMARY_CAPABILITY_BY_WORKSPACE[workspaceView];
}

function getWorkspaceViewFromCapability(capability: string | null | undefined): WorkspaceView {
  if (capability === 'socratic-dialogue') {
    return 'navigator';
  }

  if (capability === 'weakness-diagnosis' || capability === 'review-quiz') {
    return 'guided-learning';
  }

  if (capability === 'deep-research') {
    return 'knowledge';
  }

  return 'chat';
}

function getMessageCapability(message: TutorMessage): CapabilityOptionValue | null {
  const capability = message.metadata?.capability;
  return typeof capability === 'string' && isCapabilityOptionValue(capability) ? capability : null;
}

function looksLikeKnowledgeAnswer(text: string): boolean {
  return [
    'Key takeaways:',
    'Research outline:',
    'Conclusiones clave:',
    'Ruta de investigacion:',
    '关键结论：',
    '研究脉络：',
  ].some((marker) => text.includes(marker));
}

function getLatestKnowledgeExchange(activeSession: TutorSession | null): { question: string; answer: string } {
  if (!activeSession) {
    return { question: '', answer: '' };
  }

  for (let index = activeSession.messages.length - 1; index >= 0; index -= 1) {
    const answerMessage = activeSession.messages[index];
    if (answerMessage.role !== 'tutor') {
      continue;
    }

    const answerCapability = getMessageCapability(answerMessage);
    const isKnowledgeAnswer = answerCapability === 'deep-research' || looksLikeKnowledgeAnswer(answerMessage.text);
    if (!isKnowledgeAnswer) {
      continue;
    }

    for (let questionIndex = index - 1; questionIndex >= 0; questionIndex -= 1) {
      const questionMessage = activeSession.messages[questionIndex];
      if (questionMessage.role !== 'user') {
        continue;
      }

      const questionCapability = getMessageCapability(questionMessage);
      if (answerCapability === 'deep-research' && questionCapability && questionCapability !== 'deep-research') {
        continue;
      }

      return {
        question: questionMessage.text,
        answer: answerMessage.text,
      };
    }

    return {
      question: '',
      answer: answerMessage.text,
    };
  }

  return { question: '', answer: '' };
}

function getLatestSocraticExchange(activeSession: TutorSession | null): { question: string; answer: string } {
  if (!activeSession) {
    return { question: '', answer: '' };
  }

  for (let index = activeSession.messages.length - 1; index >= 0; index -= 1) {
    const answerMessage = activeSession.messages[index];
    if (answerMessage.role !== 'tutor') {
      continue;
    }

    if (getMessageCapability(answerMessage) !== 'socratic-dialogue') {
      continue;
    }

    for (let questionIndex = index - 1; questionIndex >= 0; questionIndex -= 1) {
      const questionMessage = activeSession.messages[questionIndex];
      if (questionMessage.role !== 'user') {
        continue;
      }

      if (getMessageCapability(questionMessage) !== 'socratic-dialogue') {
        continue;
      }

      return {
        question: questionMessage.text,
        answer: answerMessage.text,
      };
    }

    return {
      question: '',
      answer: answerMessage.text,
    };
  }

  return { question: '', answer: '' };
}

function TutorPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language: uiLanguage } = useUiPreferences();
  const language = uiLanguage as TutorLanguage;
  const [learnerId, setLearnerId] = useState<string>('');
  const [resolvedLearnerId, setResolvedLearnerId] = useState<string>('');
  const [linkedClassroomId, setLinkedClassroomId] = useState<string>('');
  const [sessions, setSessions] = useState<TutorSession[]>([]);
  const [session, setSession] = useState<TutorSession | null>(null);
  const [input, setInput] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [error, setError] = useState<string | null>(null);
  const [quizPreview, setQuizPreview] = useState<ReviewQuizPreview | null>(null);
  const [reviewQuiz, setReviewQuiz] = useState<ReviewQuizState | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizScore, setQuizScore] = useState<ReviewQuizScore | null>(null);
  const [diagnosisSession, setDiagnosisSession] = useState<DiagnosisSessionState | null>(null);
  const [diagnosisAnswer, setDiagnosisAnswer] = useState('');
  const [diagnosisFeedback, setDiagnosisFeedback] = useState<DiagnosisFeedbackState | null>(null);
  const [diagnosisSummary, setDiagnosisSummary] = useState<DiagnosisSummaryState | null>(null);
  const [learningInsights, setLearningInsights] = useState<LearningInsightsState | null>(null);
  const [knowledgeQuestion, setKnowledgeQuestion] = useState('');
  const [knowledgeAnswer, setKnowledgeAnswer] = useState('');
  const [navigatorQuestion, setNavigatorQuestion] = useState('');
  const [navigatorResponse, setNavigatorResponse] = useState('');
  const [navigatorScenario, setNavigatorScenario] = useState('');
  const [navigatorGoal, setNavigatorGoal] = useState('');
  const [navigatorRoles, setNavigatorRoles] = useState('');
  const [navigatorArtifacts, setNavigatorArtifacts] = useState<StudentNavigatorArtifactsState | null>(null);
  const [workspaceStorageLoadedKey, setWorkspaceStorageLoadedKey] = useState('');
  const [knowledgeScenesSearch, setKnowledgeScenesSearch] = useState('');
  const [knowledgeTranscriptSearch, setKnowledgeTranscriptSearch] = useState('');
  const [knowledgeScenesCollapsed, setKnowledgeScenesCollapsed] = useState(false);
  const [knowledgeSourcesSearch, setKnowledgeSourcesSearch] = useState('');
  const [knowledgeSourcesCollapsed, setKnowledgeSourcesCollapsed] = useState(false);
  const [knowledgeTranscriptCollapsed, setKnowledgeTranscriptCollapsed] = useState(false);
  const [memorySessionsCollapsed, setMemorySessionsCollapsed] = useState(true);
  const [memorySessionsSearch, setMemorySessionsSearch] = useState('');
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>('chat');
  const [activeClassroomSnapshot, setActiveClassroomSnapshot] = useState<ClassroomPayload | null>(null);
  const [recentClassroomSuggestions, setRecentClassroomSuggestions] = useState<RecentClassroomSuggestion[]>([]);
  const [showRecentClassroomSuggestions, setShowRecentClassroomSuggestions] = useState(false);
  const [standaloneMode, setStandaloneMode] = useState(false);
  const [exploreFingerprint, setExploreFingerprint] = useState<ExploreFingerprintSummary | null>(null);
  const [coWriterOutputType, setCoWriterOutputType] = useState<CoWriterOutputType>(DEFAULT_COWRITER_OUTPUT_TYPE);
  const [coWriterGoal, setCoWriterGoal] = useState('');
  const [coWriterDraft, setCoWriterDraft] = useState('');
  const [coWriterPreviewMode, setCoWriterPreviewMode] = useState(false);
  const targetPanelRef = useRef<HTMLElement>(null);
  const learnerInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const previousSessionIdRef = useRef<string | null>(null);
  const consumedQuerySessionIdRef = useRef<string | null>(null);
  const openSessionRequestIdRef = useRef(0);
  const loadSessionsRequestIdRef = useRef(0);
  const targetResolutionRequestIdRef = useRef(0);
  const activeSessionRef = useRef<TutorSession | null>(null);
  const activeDeskLearnerIdRef = useRef('');
  const linkedClassroomIdRef = useRef<string | null>(null);
  const resetEpochRef = useRef(0);
  const lastAutoCoWriterGoalRef = useRef('');
  const previousCoWriterOutputTypeRef = useRef<CoWriterOutputType>('summary-article');
  const learningInsightsRequestIdRef = useRef(0);
  const consumedExplorePromptRef = useRef<string | null>(null);

  const clearWorkspaceArtifacts = useCallback((options?: {
    preserveKnowledgeState?: boolean;
    preserveAssessmentState?: boolean;
    preserveNavigatorState?: boolean;
  }) => {
    if (!options?.preserveAssessmentState) {
      setQuizPreview(null);
      setReviewQuiz(null);
      setQuizAnswers({});
      setQuizScore(null);
      setDiagnosisSession(null);
      setDiagnosisAnswer('');
      setDiagnosisFeedback(null);
      setDiagnosisSummary(null);
      setLearningInsights(null);
    }

    if (!options?.preserveKnowledgeState) {
      setKnowledgeQuestion('');
      setKnowledgeAnswer('');
      setKnowledgeSourcesSearch('');
      setKnowledgeSourcesCollapsed(false);
      setKnowledgeScenesSearch('');
      setKnowledgeTranscriptSearch('');
      setKnowledgeScenesCollapsed(false);
      setKnowledgeTranscriptCollapsed(false);
    }

    if (!options?.preserveNavigatorState) {
      setNavigatorQuestion('');
      setNavigatorResponse('');
      setNavigatorScenario('');
      setNavigatorGoal('');
      setNavigatorRoles('');
      setNavigatorArtifacts(null);
    }
  }, []);

  const normalizedLearnerId = learnerId.trim();
  const activeDeskLearnerId = resolvedLearnerId || session?.learnerId || '';
  const actionableLearnerId = activeDeskLearnerId || linkedClassroomId;
  const isBusy = pendingAction !== null;
  const tutorContent = getTutorContent(language);
  const runtimeCopy = tutorContent.runtime;
  const capabilityMetaMap = tutorContent.capabilityMeta;
  const normalizedCapability = useMemo(
    () => getWorkspaceCapability(workspaceView, session),
    [session, workspaceView],
  );
  const selectedCapabilityMeta = capabilityMetaMap[normalizedCapability];
  const hasDeskTarget = Boolean(activeDeskLearnerId || linkedClassroomId || standaloneMode || isStandaloneSession(session));
  const knowledgeSourcesPanelId = 'knowledge-sources-panel';
  const knowledgeScenesPanelId = 'knowledge-scenes-panel';
  const knowledgeTranscriptPanelId = 'knowledge-transcript-panel';
  const learnerAssessmentStorageKey = useMemo(
    () => buildTutorAssessmentStorageKey(undefined, activeDeskLearnerId, linkedClassroomId || ''),
    [activeDeskLearnerId, linkedClassroomId],
  );
  const assessmentStorageKey = useMemo(
    () => buildTutorAssessmentStorageKey(session?.sessionId, activeDeskLearnerId, linkedClassroomId || ''),
    [activeDeskLearnerId, linkedClassroomId, session?.sessionId],
  );
  const learnerWorkspaceStorageKey = useMemo(
    () => buildTutorWorkspaceStorageKey(undefined, activeDeskLearnerId, linkedClassroomId || ''),
    [activeDeskLearnerId, linkedClassroomId],
  );
  const workspaceStorageKey = useMemo(
    () => buildTutorWorkspaceStorageKey(session?.sessionId, activeDeskLearnerId, linkedClassroomId || ''),
    [activeDeskLearnerId, linkedClassroomId, session?.sessionId],
  );

  const coWriterCopy = useMemo(() => {
    if (language === 'en-US') {
      return {
        label: 'Co-writer',
        kicker: 'Classroom writing desk',
        title: 'Turn classroom context into editable markdown',
        body: 'Turn class material into a draft you can edit and polish.',
        outputTypeLabel: 'Output form',
        goalLabel: 'Student goal',
        goalPlaceholder: 'Example: focus on the hardest misconceptions and prepare a 3-minute review handout.',
        sourceLabel: 'Source context',
        sourceEmpty: 'Pick a class or build some dialogue first.',
        editorLabel: 'Markdown draft',
        preview: 'Preview',
        editDraft: 'Edit markdown',
        editorPlaceholder: 'The draft appears here. Edit it before polishing.',
        generate: 'Generate',
        generating: 'Generating...',
        polish: 'Polish draft',
        polishing: 'Polishing...',
        emptyDraft: 'No draft yet. Pick a format and generate one.',
        noContext: 'Co-writer needs class material or dialogue first.',
        outputTypes: {
          'summary-article': 'Summary article',
          'topic-report': 'Topic report',
          'knowledge-graph': 'Knowledge graph',
          'revision-notes': 'Revision notes',
          glossary: 'Glossary',
          'question-bank': 'Question bank',
        } satisfies Record<CoWriterOutputType, string>,
      };
    }

    if (language === 'es-ES') {
      return {
        label: 'Co-escritura',
        kicker: 'Mesa de escritura del aula',
        title: 'Convierte el contexto del aula en markdown editable',
        body: 'Convierte el material del aula en un borrador editable.',
        outputTypeLabel: 'Formato',
        goalLabel: 'Objetivo del estudiante',
        goalPlaceholder: 'Ejemplo: resumir solo los errores mas dificiles y dejar una hoja de repaso de 3 minutos.',
        sourceLabel: 'Contexto fuente',
        sourceEmpty: 'Primero elige un aula o genera algo de dialogo.',
        editorLabel: 'Borrador markdown',
        preview: 'Vista previa',
        editDraft: 'Editar markdown',
        editorPlaceholder: 'El borrador aparecera aqui. Editalo antes de pulirlo.',
        generate: 'Generar',
        generating: 'Generando...',
        polish: 'Pulir borrador',
        polishing: 'Puliendo...',
        emptyDraft: 'Aun no hay borrador. Elige un formato y generalo.',
        noContext: 'La co-escritura necesita aula o dialogo primero.',
        outputTypes: {
          'summary-article': 'Articulo resumen',
          'topic-report': 'Informe tematico',
          'knowledge-graph': 'Grafo de conocimiento',
          'revision-notes': 'Notas de repaso',
          glossary: 'Glosario',
          'question-bank': 'Banco de preguntas',
        } satisfies Record<CoWriterOutputType, string>,
      };
    }

    return {
      label: '伴写',
      kicker: '课堂伴写工作台',
      title: '把课堂上下文整理成可直接修改的 Markdown',
      body: '把课堂材料整理成可编辑草稿。',
      outputTypeLabel: '输出形式',
      goalLabel: '学生诉求',
      goalPlaceholder: '例如：只保留最容易忘的知识点，并整理成 3 分钟速读讲义。',
      sourceLabel: '上下文来源',
      sourceEmpty: '先选课堂，或先积累一点对话。',
      editorLabel: 'Markdown 草稿',
      preview: '预览',
      editDraft: '编辑 Markdown',
      editorPlaceholder: '草稿会出现在这里，可直接修改。',
      generate: '生成草稿',
      generating: '生成中...',
      polish: '再次润色',
      polishing: '润色中...',
      emptyDraft: '还没有草稿。先选输出形式再生成。',
      noContext: '伴写需要课堂材料或现有对话。',
      outputTypes: {
        'summary-article': '总结文章',
        'topic-report': '主题报告',
        'knowledge-graph': '知识图谱',
        'revision-notes': '复习提纲',
        glossary: '术语表',
        'question-bank': '题库草稿',
      } satisfies Record<CoWriterOutputType, string>,
    };
  }, [language]);

  const standaloneEmptyState = useMemo(() => (
    language === 'en-US'
      ? 'Blank session. Mentor Pal will work only from the dialogue you build here.'
      : language === 'es-ES'
        ? 'Hilo vacio. Mentor Pal trabajara solo con este dialogo.'
        : '这是空白会话。Mentor Pal 只会基于这里的对话回应。'
  ), [language]);

  const coWriterContextDigest = useMemo(
    () => buildCoWriterContextDigest(activeClassroomSnapshot, session, language),
    [activeClassroomSnapshot, language, session],
  );
  const navigatorContextDigest = useMemo(() => {
    const transcriptLead = (activeClassroomSnapshot?.interaction?.transcript || []).length > 0
      ? [
          language === 'en-US'
            ? 'Current classroom dialogue:'
            : language === 'es-ES'
              ? 'Dialogo reciente del aula:'
              : '当前课堂对话：',
          ...(activeClassroomSnapshot?.interaction?.transcript || [])
            .slice(-16)
            .map((turn) => `${turn.speaker} (${turn.role}): ${turn.text}`),
        ].join('\n')
      : '';

    return [
      transcriptLead,
      buildCoWriterContextDigest(activeClassroomSnapshot, session, language, NAVIGATOR_CONTEXT_PREVIEW_LIMIT),
    ].filter(Boolean).join('\n\n').slice(0, NAVIGATOR_CONTEXT_PREVIEW_LIMIT);
  }, [activeClassroomSnapshot, language, session]);
  const coWriterSuggestedGoal = useMemo(() => {
    const contextLabel = activeClassroomSnapshot?.title
      || activeClassroomSnapshot?.subject
      || linkedClassroomId
      || resolvedLearnerId
      || (language === 'en-US'
        ? 'the current class context'
        : language === 'es-ES'
          ? 'el contexto actual de la clase'
          : '当前课堂内容');

    if (language === 'en-US') {
      const templates: Record<CoWriterOutputType, string> = {
        'summary-article': `Write a student-ready summary article for ${contextLabel}, starting with the core conclusion and then the easiest-to-miss details.`,
        'topic-report': `Turn ${contextLabel} into a compact topic report with key ideas, evidence, and one short takeaway per section.`,
        'knowledge-graph': `Extract the core concepts from ${contextLabel} and organize them as a markdown knowledge graph with clear links between ideas.`,
        'revision-notes': `Condense ${contextLabel} into fast revision notes, prioritizing the misconceptions and checkpoints most worth memorizing.`,
        glossary: `Build a glossary for ${contextLabel} with concise definitions, plain-language explanations, and one example when needed.`,
        'question-bank': `Create a focused question bank for ${contextLabel} with progressive difficulty and short answer cues for self-checking.`,
      };

      return templates[coWriterOutputType];
    }

    if (language === 'es-ES') {
      const templates: Record<CoWriterOutputType, string> = {
        'summary-article': `Redacta un articulo resumen para ${contextLabel}, empezando por la conclusion central y despues los detalles mas faciles de olvidar.`,
        'topic-report': `Convierte ${contextLabel} en un informe tematico compacto con ideas clave, evidencias y una conclusion breve por seccion.`,
        'knowledge-graph': `Extrae los conceptos nucleares de ${contextLabel} y organizalos como un grafo de conocimiento en markdown con relaciones claras.`,
        'revision-notes': `Resume ${contextLabel} en notas de repaso rapidas, priorizando errores comunes y puntos de comprobacion memorables.`,
        glossary: `Construye un glosario para ${contextLabel} con definiciones breves, explicaciones claras y un ejemplo cuando haga falta.`,
        'question-bank': `Crea un banco de preguntas para ${contextLabel} con dificultad progresiva y pistas cortas para autoevaluacion.`,
      };

      return templates[coWriterOutputType];
    }

    const templates: Record<CoWriterOutputType, string> = {
      'summary-article': `围绕 ${contextLabel} 生成一篇学生可直接阅读的总结文章，先讲核心结论，再补最容易忽略的细节。`,
      'topic-report': `把 ${contextLabel} 整理成一份紧凑的主题报告，每一部分都保留关键观点、依据和一句结论。`,
      'knowledge-graph': `提炼 ${contextLabel} 的核心概念，并用 markdown 形式整理成带有清晰关联的知识图谱。`,
      'revision-notes': `把 ${contextLabel} 压缩成便于速记的复习提纲，优先保留常见误区和关键检查点。`,
      glossary: `为 ${contextLabel} 生成一份术语表，包含简明定义、通俗解释，必要时补一个例子。`,
      'question-bank': `围绕 ${contextLabel} 生成一份循序渐进的题库草稿，并给出简短自检提示。`,
    };

    return templates[coWriterOutputType];
  }, [activeClassroomSnapshot?.subject, activeClassroomSnapshot?.title, coWriterOutputType, language, linkedClassroomId, resolvedLearnerId]);

  const guidedLearningCopy = useMemo(() => {
    if (language === 'en-US') {
      return {
        planLabel: 'Review path',
        planTitle: 'Turn class signals into next actions',
        planBody: 'Run diagnosis, quiz, and review from one place.',
        startDiagnosis: 'Start diagnosis',
        generatingDiagnosis: 'Starting...',
        generateQuiz: 'Generate quick quiz',
        generatingQuiz: 'Building quiz...',
        generateInsights: 'Generate learner insight card',
        generatingInsights: 'Building insight card...',
        prepareNotes: 'Prepare revision notes',
        noTarget: 'Pick a learner or class first.',
        insightsLabel: 'Teacher insights',
        insightsTitle: 'Learner signals and differentiated moves',
        insightsBody: 'Merge signals before choosing the next move.',
        insightsEmpty: 'Generate one insight card to see evidence and focus areas.',
        evidenceLabel: 'Evidence',
        focusLabel: 'Focus concepts',
        signalsLabel: 'Class signals',
        teacherMovesLabel: 'Teacher moves',
        learnerTaskLabel: 'Learner task',
        nextStepLabel: 'Recommended next step',
        useTierPrompt: 'Send this lane to chat',
        diagnosisLabel: 'Targeted diagnosis',
        diagnosisEmpty: 'Use diagnosis to check real understanding.',
        answerPrompt: 'Answer in your own words',
        submitAnswer: 'Check answer',
        checkingAnswer: 'Checking...',
        diagnosisDone: 'Diagnosis summary',
        quizLabel: 'Quiz worksheet',
        quizEmpty: 'Generate a quiz here and send weak points back to chat.',
        scoreQuiz: 'Score quiz',
        scoringQuiz: 'Scoring...',
        scoreLabel: 'Latest score',
        weakAreas: 'Weak areas',
        sendWeakAreas: 'Send weak areas to chat',
        metrics: { scenes: 'Scenes', sources: 'Sources', turns: 'Turns', roles: 'Roles' },
        mastery: { weak: 'Weak', developing: 'Developing', strong: 'Strong' } as Record<DiagnosisSummaryState['masteryLevel'], string>,
      };
    }

    if (language === 'es-ES') {
      return {
        planLabel: 'Ruta de repaso',
        planTitle: 'Convierte las senales de clase en acciones concretas',
        planBody: 'Haz diagnostico, quiz y repaso desde aqui.',
        startDiagnosis: 'Iniciar diagnostico',
        generatingDiagnosis: 'Iniciando...',
        generateQuiz: 'Generar quiz rapido',
        generatingQuiz: 'Generando quiz...',
        generateInsights: 'Generar tarjeta de insights',
        generatingInsights: 'Generando insights...',
        prepareNotes: 'Preparar notas de repaso',
        noTarget: 'Primero elige un estudiante o un aula.',
        insightsLabel: 'Insights docentes',
        insightsTitle: 'Senales del estudiante y acciones diferenciadas',
        insightsBody: 'Reune senales antes de decidir el siguiente paso.',
        insightsEmpty: 'Genera una tarjeta para ver evidencia y focos.',
        evidenceLabel: 'Evidencia',
        focusLabel: 'Conceptos foco',
        signalsLabel: 'Senales de clase',
        teacherMovesLabel: 'Movimientos docentes',
        learnerTaskLabel: 'Tarea del estudiante',
        nextStepLabel: 'Siguiente paso recomendado',
        useTierPrompt: 'Llevar este carril al chat',
        diagnosisLabel: 'Diagnostico focalizado',
        diagnosisEmpty: 'Usa el diagnostico para comprobar comprension real.',
        answerPrompt: 'Responde con tus propias palabras',
        submitAnswer: 'Revisar respuesta',
        checkingAnswer: 'Revisando...',
        diagnosisDone: 'Resumen del diagnostico',
        quizLabel: 'Hoja del quiz',
        quizEmpty: 'Genera un quiz aqui y devuelve los fallos al chat.',
        scoreQuiz: 'Calificar quiz',
        scoringQuiz: 'Calificando...',
        scoreLabel: 'Resultado reciente',
        weakAreas: 'Puntos fragiles',
        sendWeakAreas: 'Enviar puntos fragiles al chat',
        metrics: { scenes: 'Escenas', sources: 'Fuentes', turns: 'Turnos', roles: 'Roles' },
        mastery: { weak: 'Debil', developing: 'En progreso', strong: 'Fuerte' } as Record<DiagnosisSummaryState['masteryLevel'], string>,
      };
    }

    return {
      planLabel: 'Mentor Pal 学习路径',
      planTitle: '把课堂信号直接转成下一步学习动作',
      planBody: '诊断、速测和复习都在这里完成。',
      startDiagnosis: '开始诊断',
      generatingDiagnosis: '诊断中...',
      generateQuiz: '生成速测',
      generatingQuiz: '生成中...',
      generateInsights: '生成学情洞察卡',
      generatingInsights: '生成洞察中...',
      prepareNotes: '生成复习提纲',
      noTarget: '先选学生或课堂。',
      insightsLabel: '教师洞察',
      insightsTitle: '学情画像与分层教学建议',
      insightsBody: '先汇总信号，再决定下一步。',
      insightsEmpty: '先生成洞察卡，查看证据和重点。',
      evidenceLabel: '证据',
      focusLabel: '聚焦概念',
      signalsLabel: '课堂信号',
      teacherMovesLabel: '教师动作',
      learnerTaskLabel: '学生任务',
      nextStepLabel: '推荐下一步',
      useTierPrompt: '把这条路线带到对话区',
      diagnosisLabel: '针对性诊断',
      diagnosisEmpty: '用诊断确认是否真正理解。',
      answerPrompt: '用自己的话作答',
      submitAnswer: '检测回答',
      checkingAnswer: '检测中...',
      diagnosisDone: '诊断总结',
      quizLabel: '速测工作区',
      quizEmpty: '先生成速测，再把薄弱点带回对话。',
      scoreQuiz: '提交评分',
      scoringQuiz: '评分中...',
      scoreLabel: '最近得分',
      weakAreas: '薄弱题目',
      sendWeakAreas: '把薄弱点带回对话',
      metrics: { scenes: '场景', sources: '资料', turns: '发言', roles: '角色' },
      mastery: { weak: '薄弱', developing: '发展中', strong: '稳固' } as Record<DiagnosisSummaryState['masteryLevel'], string>,
    };
  }, [language]);

  const knowledgeCopy = useMemo(() => {
    if (language === 'en-US') {
      return {
        sourcesLabel: 'Classroom sources',
        sourcesEmpty: 'No linked classroom sources yet. Once a class is bound, reference links appear here.',
        sourcesSearchPlaceholder: 'Search sources by title or kind',
        sourcesSearchEmpty: 'No source matches the current search.',
        scenesLabel: 'Slide and scene beats',
        scenesEmpty: 'No scene outline is available yet.',
        transcriptLabel: 'Recent classroom dialogue',
        transcriptEmpty: 'No classroom transcript is available yet.',
        agentsLabel: 'Participants',
        askLabel: 'Ask with research mode',
        askPlaceholder: 'Example: compare what the teacher emphasized with what the student still misunderstood.',
        askAction: 'Ask now',
        asking: 'Thinking...',
        answerLabel: 'Research answer',
        answerEmpty: 'Ask here for a grounded answer.',
        expandPanel: 'Expand',
        collapsePanel: 'Collapse',
        scenesSearchPlaceholder: 'Search scenes, summaries, and beats',
        transcriptSearchPlaceholder: 'Search speakers and transcript text',
        scenesSearchEmpty: 'No scene content matches the current search.',
        transcriptSearchEmpty: 'No classroom dialogue matches the current search.',
        continueInChat: 'Continue in chat',
        buildReport: 'Topic report',
        buildGlossary: 'Glossary',
      };
    }

    if (language === 'es-ES') {
      return {
        sourcesLabel: 'Fuentes del aula',
        sourcesEmpty: 'Aun no hay fuentes del aula vinculadas. Cuando se vincule una clase apareceran aqui.',
        sourcesSearchPlaceholder: 'Buscar fuentes por titulo o tipo',
        sourcesSearchEmpty: 'Ninguna fuente coincide con la busqueda actual.',
        scenesLabel: 'Escenas y estructura',
        scenesEmpty: 'Todavia no hay un esquema de escenas disponible.',
        transcriptLabel: 'Dialogo reciente del aula',
        transcriptEmpty: 'Todavia no hay transcripcion del aula disponible.',
        agentsLabel: 'Participantes',
        askLabel: 'Pregunta en modo investigacion',
        askPlaceholder: 'Ejemplo: compara lo que enfatizo el profesor con lo que el estudiante aun no domina.',
        askAction: 'Preguntar',
        asking: 'Pensando...',
        answerLabel: 'Respuesta de investigacion',
        answerEmpty: 'Pregunta aqui para recibir una respuesta fundada.',
        expandPanel: 'Expandir',
        collapsePanel: 'Ocultar',
        scenesSearchPlaceholder: 'Buscar escenas, resumenes y puntos clave',
        transcriptSearchPlaceholder: 'Buscar participantes y contenido del dialogo',
        scenesSearchEmpty: 'Ninguna escena coincide con la busqueda actual.',
        transcriptSearchEmpty: 'Ningun fragmento del aula coincide con la busqueda actual.',
        continueInChat: 'Seguir en chat',
        buildReport: 'Informe tematico',
        buildGlossary: 'Glosario',
      };
    }

    return {
      sourcesLabel: '课堂资料',
      sourcesEmpty: '当前还没有绑定课堂资料。选择课堂后，这里会出现可直接打开的参考来源。',
      sourcesSearchPlaceholder: '按标题或类型搜索资料',
      sourcesSearchEmpty: '没有匹配当前搜索词的资料。',
      scenesLabel: '场景与讲解脉络',
      scenesEmpty: '当前没有可用的课堂场景结构。',
      transcriptLabel: '最近课堂发言',
      transcriptEmpty: '当前没有可用的课堂发言记录。',
      agentsLabel: '参与角色',
      askLabel: '用研究模式提问',
      askPlaceholder: '例如：对比老师强调的重点和学生现在仍然说不清的概念差异。',
      askAction: '开始深挖',
      asking: '检索中...',
      answerLabel: '研究回答',
      answerEmpty: '在这里提问，直接获得基于课堂的回答。',
      expandPanel: '展开',
      collapsePanel: '折叠',
      scenesSearchPlaceholder: '搜索场景标题、摘要或讲解节点',
      transcriptSearchPlaceholder: '搜索发言人或课堂发言内容',
      scenesSearchEmpty: '没有匹配当前搜索词的场景内容。',
      transcriptSearchEmpty: '没有匹配当前搜索词的课堂发言。',
      continueInChat: '带到对话区继续',
      buildReport: '主题报告',
      buildGlossary: '术语表',
    };
  }, [language]);

  const navigatorCopy = useMemo(() => {
    if (language === 'en-US') {
      return {
        planLabel: 'Student Navigator',
        planTitle: 'Design learning as navigation, debate, and professional judgment',
        planBody: 'Use deeper questions, debate, and concept links.',
        questionLabel: 'Challenge the learner',
        questionPlaceholder: 'Example: challenge my current answer instead of correcting it directly.',
        askAction: 'Challenge now',
        asking: 'Challenging...',
        responseLabel: 'Socratic response',
        responseEmpty: 'Ask here to get a deeper question back.',
        scenarioLabel: 'Professional scenario',
        scenarioPlaceholder: 'Example: a program director must decide whether to adopt an AI workflow across a stretched adult-learning team.',
        goalLabel: 'Mastery outcome',
        goalPlaceholder: 'Example: students must defend a role-based recommendation with evidence and tradeoff awareness.',
        rolesLabel: 'Stakeholder roles',
        rolesPlaceholder: 'Example: Program director, Faculty lead, Student success coach, Compliance reviewer',
        generateArtifacts: 'Generate async debate + concept map',
        generatingArtifacts: 'Generating navigator assets...',
        artifactsEmpty: 'Generate assets to see the debate structure and concept map.',
        noContext: 'Navigator needs class material or an active thread first.',
        debateLabel: 'Async role debate',
        conceptMapLabel: 'Concept relationship map',
        rubricLabel: 'Mastery rubric',
        cadenceLabel: 'Async cadence',
        inquiryMovesLabel: 'Inquiry moves',
        challengeQuestionLabel: 'Challenge question',
        roleLensLabel: 'Professional lens',
        defendLabel: 'Must defend',
        challengeLabel: 'Must challenge',
        deliverableLabel: 'Deliverable',
        openKnowledgeGraph: 'Open as knowledge graph draft',
        buildQuestionBank: 'Build question bank from this map',
      };
    }

    if (language === 'es-ES') {
      return {
        planLabel: 'Navegador del estudiante',
        planTitle: 'Disena el aprendizaje como navegacion, debate y juicio profesional',
        planBody: 'Usa preguntas profundas, debate y relaciones conceptuales.',
        questionLabel: 'Desafia al estudiante',
        questionPlaceholder: 'Ejemplo: cuestiona mi respuesta actual en lugar de corregirla directamente.',
        askAction: 'Desafiar ahora',
        asking: 'Desafiando...',
        responseLabel: 'Respuesta socratica',
        responseEmpty: 'Pregunta aqui para recibir una pregunta mas profunda.',
        scenarioLabel: 'Escenario profesional',
        scenarioPlaceholder: 'Ejemplo: una directora de programa debe decidir si adopta un flujo de IA en un equipo de educacion de adultos bajo presion.',
        goalLabel: 'Resultado de dominio',
        goalPlaceholder: 'Ejemplo: el estudiante debe defender una recomendacion por rol con evidencia y conciencia de trade-offs.',
        rolesLabel: 'Roles implicados',
        rolesPlaceholder: 'Ejemplo: Directora de programa, Lider docente, Coach de exito estudiantil, Revisor de cumplimiento',
        generateArtifacts: 'Generar debate asincrono + mapa conceptual',
        generatingArtifacts: 'Generando activos del navegador...',
        artifactsEmpty: 'Genera activos para ver el debate y el mapa conceptual.',
        noContext: 'El navegador necesita aula o un hilo activo primero.',
        debateLabel: 'Debate asincrono por rol',
        conceptMapLabel: 'Mapa de relaciones conceptuales',
        rubricLabel: 'Rubrica de dominio',
        cadenceLabel: 'Cadencia asincrona',
        inquiryMovesLabel: 'Movimientos de indagacion',
        challengeQuestionLabel: 'Pregunta de desafio',
        roleLensLabel: 'Mirada profesional',
        defendLabel: 'Debe defender',
        challengeLabel: 'Debe cuestionar',
        deliverableLabel: 'Entregable',
        openKnowledgeGraph: 'Abrir como borrador de grafo',
        buildQuestionBank: 'Crear banco de preguntas desde este mapa',
      };
    }

    return {
      planLabel: '学生导航器',
      planTitle: '把学习设计成知识导航、异步辩论与职业判断训练',
      planBody: '先追问，再辩论，再看概念关系。',
      questionLabel: '让 Mentor Pal 追问我',
      questionPlaceholder: '例如：不要直接纠正我，请先挑战我这段回答里的假设与证据。',
      askAction: '开始追问',
      asking: '追问中...',
      responseLabel: '追问结果',
      responseEmpty: '在这里发问，会先收到更深一层的问题。',
      scenarioLabel: '职业场景',
      scenarioPlaceholder: '例如：一个成人教育项目负责人正在决定是否把 AI 工作流引入一线教学支持团队。',
      goalLabel: '掌握产出',
      goalPlaceholder: '例如：学生必须基于证据和权衡，为自己的角色立场做出职业化论证。',
      rolesLabel: '利益相关方角色',
      rolesPlaceholder: '例如：项目负责人、教师负责人、学生成功教练、合规评审者',
      generateArtifacts: '生成异步辩论包 + 关系图',
      generatingArtifacts: '生成学生导航资产中...',
      artifactsEmpty: '先生成资产，再看辩论结构和关系图。',
      noContext: '学生导航器需要课堂材料或现有对话。',
      debateLabel: '异步角色辩论',
      conceptMapLabel: '概念关系图',
      rubricLabel: '掌握度标准',
      cadenceLabel: '异步节奏',
      inquiryMovesLabel: '追问动作',
      challengeQuestionLabel: '关键挑战问题',
      roleLensLabel: '专业视角',
      defendLabel: '必须捍卫',
      challengeLabel: '必须质疑',
      deliverableLabel: '产出物',
      openKnowledgeGraph: '转成知识图谱草稿',
      buildQuestionBank: '基于关系图生成题库',
    };
  }, [language]);

  const classroomScenes = useMemo(() => activeClassroomSnapshot?.scenes || [], [activeClassroomSnapshot]);
  const classroomSources = useMemo(() => activeClassroomSnapshot?.sources || [], [activeClassroomSnapshot]);
  const classroomTranscript = useMemo(() => activeClassroomSnapshot?.interaction?.transcript || [], [activeClassroomSnapshot]);
  const classroomAgents = useMemo(() => activeClassroomSnapshot?.agents || [], [activeClassroomSnapshot]);
  const recentClassroomTranscript = useMemo(() => classroomTranscript.slice(-6), [classroomTranscript]);
  const filteredClassroomScenes = useMemo(() => {
    const query = knowledgeScenesSearch.trim().toLowerCase();
    if (!query) {
      return classroomScenes;
    }

    return classroomScenes.filter((scene) => [
      scene.title,
      scene.summary,
      ...scene.beats,
    ].join(' ').toLowerCase().includes(query));
  }, [classroomScenes, knowledgeScenesSearch]);
  const filteredClassroomSources = useMemo(() => {
    const query = knowledgeSourcesSearch.trim().toLowerCase();
    if (!query) {
      return classroomSources;
    }

    return classroomSources.filter((source) => [
      source.title,
      source.kind,
    ].join(' ').toLowerCase().includes(query));
  }, [classroomSources, knowledgeSourcesSearch]);
  const filteredClassroomTranscript = useMemo(() => {
    const query = knowledgeTranscriptSearch.trim().toLowerCase();
    if (!query) {
      return recentClassroomTranscript;
    }

    return recentClassroomTranscript.filter((turn) => `${turn.speaker} ${turn.text}`.toLowerCase().includes(query));
  }, [knowledgeTranscriptSearch, recentClassroomTranscript]);
  const currentDiagnosisQuestion = diagnosisSession?.questions[diagnosisSession.currentIndex] || null;
  const hasInteractiveTarget = Boolean(actionableLearnerId || standaloneMode || isStandaloneSession(session));
  const hasCoWriterSourceContext = Boolean(coWriterContextDigest.trim());
  const hasNavigatorWorkspaceContext = Boolean(
    navigatorContextDigest.trim()
    || activeClassroomSnapshot
    || knowledgeAnswer.trim(),
  );
  const hasKnowledgeWorkspaceContext = Boolean(
    activeClassroomSnapshot
    || classroomSources.length > 0
    || classroomScenes.length > 0
    || classroomTranscript.length > 0
    || knowledgeAnswer.trim()
    || hasCoWriterSourceContext,
  );
  const classroomMetricCards = useMemo(
    () => [
      { label: guidedLearningCopy.metrics.scenes, value: classroomScenes.length },
      { label: guidedLearningCopy.metrics.sources, value: classroomSources.length },
      { label: guidedLearningCopy.metrics.turns, value: classroomTranscript.length },
      { label: guidedLearningCopy.metrics.roles, value: classroomAgents.length },
    ],
    [classroomAgents.length, classroomScenes.length, classroomSources.length, classroomTranscript.length, guidedLearningCopy.metrics],
  );
  const guidedActionSteps = useMemo<GuidedActionStep[]>(() => {
    const focusTopics = Array.from(new Set([
      diagnosisSummary?.concept,
      diagnosisSession?.concept,
      reviewQuiz?.concept,
      ...((quizScore?.weakAreas || []).slice(0, 3)),
      ...classroomScenes.slice(0, 2).map((scene) => scene.title),
      activeClassroomSnapshot?.subject,
    ].filter((value): value is string => Boolean(value?.trim())))).slice(0, 4);

    return focusTopics.map((topic, index) => {
      if (language === 'en-US') {
        return {
          title: topic,
          detail: index === 0
            ? 'Re-check this concept first with diagnosis or a short quiz.'
            : index === 1
              ? 'Turn it into concise revision notes before the next practice round.'
              : 'Bring it back to chat and ask for a clearer example or contrast case.',
        };
      }

      if (language === 'es-ES') {
        return {
          title: topic,
          detail: index === 0
            ? 'Revisa primero este concepto con diagnostico o un quiz corto.'
            : index === 1
              ? 'Conviertelo en notas breves antes de la siguiente ronda de practica.'
              : 'Llevalo de nuevo al chat y pide un ejemplo mas claro o un caso de contraste.',
        };
      }

      return {
        title: topic,
        detail: index === 0
          ? '优先用诊断或速测重新确认这个概念。'
          : index === 1
            ? '先整理成简短复习提纲，再进入下一轮练习。'
            : '把它带回对话区，让 Mentor Pal 补一个更清晰的例子或对比。',
      };
    });
  }, [activeClassroomSnapshot?.subject, classroomScenes, diagnosisSession?.concept, diagnosisSummary?.concept, language, quizScore?.weakAreas, reviewQuiz?.concept]);
  const activeWorkspaceMeta = tutorContent.sidebar.menuItems.find((item) => item.key === workspaceView) || tutorContent.sidebar.menuItems[0];
  const formatSessionTime = useCallback((timestamp?: number) => {
    if (!timestamp) return tutorContent.common.justNow;

    return new Intl.DateTimeFormat(language, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(timestamp);
  }, [language, tutorContent.common.justNow]);

  const classTimeLabel = useMemo(() => (
    language === 'en-US' ? 'Class time' : language === 'es-ES' ? 'Hora de clase' : '上课时间'
  ), [language]);
  const exploreBlindspotLabelMap = useMemo(() => (
    language === 'en-US'
      ? {
          'model-overtrust': 'Model Overtrust',
          'single-path-bias': 'Single-path Bias',
          'speed-bias': 'Speed Bias',
          'engagement-illusion': 'Engagement Illusion',
        }
      : language === 'es-ES'
        ? {
            'model-overtrust': 'Confianza Excesiva en el Modelo',
            'single-path-bias': 'Sesgo de Ruta Unica',
            'speed-bias': 'Sesgo de Velocidad',
            'engagement-illusion': 'Ilusion de Participacion',
          }
        : {
            'model-overtrust': '模型过度信任',
            'single-path-bias': '单一路径偏见',
            'speed-bias': '速度优先偏见',
            'engagement-illusion': '参与感幻觉',
          }
  ), [language]);
  const exploreFingerprintCopy = useMemo(() => (
    language === 'en-US'
      ? {
          title: 'Explore fingerprint',
          scenario: 'Conflict scenario',
          blindspots: 'Blindspots',
          hint: 'This Mentor Pal thread continues the bias check started in Explore.',
          classroomStatus: 'Classroom loop',
          entered: 'Entered classroom',
          engaged: 'Actively engaging',
          validated: 'Bias validated in class',
          healingTitle: 'Healing status',
          pending: 'Not validated yet',
          progress: 'Building counter-evidence',
          corrected: 'Likely corrected',
          followup: 'Needs more support',
          recommendation: {
            'enter-classroom': 'Return to classroom for live validation.',
            'ask-for-evidence': 'Use this thread to contrast evidence against the original assumption.',
            'consolidate-with-mentor': 'Turn the corrected understanding into a reusable study rule here.',
            'slow-down-and-support': 'Switch to a slower explanation and smaller checks first.',
          } satisfies Record<ExploreRecommendationKey, string>,
        }
      : language === 'es-ES'
        ? {
            title: 'Huella de Explore',
            scenario: 'Escenario de conflicto',
            blindspots: 'Sesgos detectados',
            hint: 'Este hilo de Mentor Pal continua la verificacion iniciada en Explore.',
            classroomStatus: 'Bucle de aula',
            entered: 'Aula iniciada',
            engaged: 'Participacion activa',
            validated: 'Sesgo validado en clase',
            healingTitle: 'Estado de correccion',
            pending: 'Aun sin validar',
            progress: 'Formando contraevidencia',
            corrected: 'Probablemente corregido',
            followup: 'Necesita mas apoyo',
            recommendation: {
              'enter-classroom': 'Vuelve al aula para validarlo en vivo.',
              'ask-for-evidence': 'Usa este hilo para contrastar evidencia y suposicion inicial.',
              'consolidate-with-mentor': 'Convierte aqui la correccion en una regla reutilizable.',
              'slow-down-and-support': 'Cambia a una explicacion mas lenta y a comprobaciones pequenas.',
            } satisfies Record<ExploreRecommendationKey, string>,
          }
        : {
            title: 'Explore 认知画像',
            scenario: '冲突议题',
            blindspots: '识别出的盲区',
            hint: '当前 Mentor Pal 对话将继续承接 Explore 中的偏差检测结果。',
            classroomStatus: '课堂验证状态',
            entered: '已进入课堂',
            engaged: '正在参与验证',
            validated: '已完成课堂验证',
            healingTitle: '修正状态',
            pending: '尚未完成验证',
            progress: '正在形成反证',
            corrected: '大概率已修正',
            followup: '仍需更多支持',
            recommendation: {
              'enter-classroom': '先回到课堂完成真实互动验证。',
              'ask-for-evidence': '在这里继续追问证据与原判断的冲突。',
              'consolidate-with-mentor': '把修正后的理解整理成一条可复用学习规则。',
              'slow-down-and-support': '先放慢节奏，用更小的步骤继续解释和检查。',
            } satisfies Record<ExploreRecommendationKey, string>,
          }
  ), [language]);

  const switchWorkspaceView = useCallback((nextView: WorkspaceView) => {
    setShowRecentClassroomSuggestions(false);
    setWorkspaceView(nextView);
    setError(null);
  }, []);

  const prefillChatPrompt = useCallback((prompt: string) => {
    switchWorkspaceView('chat');
    setInput(prompt);
  }, [switchWorkspaceView]);

  const prefillKnowledgePrompt = useCallback((prompt: string) => {
    switchWorkspaceView('knowledge');
    setKnowledgeQuestion(prompt);
  }, [switchWorkspaceView]);

  const prefillNavigatorPrompt = useCallback((prompt: string) => {
    switchWorkspaceView('navigator');
    setNavigatorQuestion(prompt);
  }, [switchWorkspaceView]);

  const openCoWriterPreset = useCallback((outputType: CoWriterOutputType, goal: string) => {
    switchWorkspaceView('cowriter');
    setCoWriterOutputType(outputType);
    setCoWriterGoal(goal);
  }, [switchWorkspaceView]);

  const buildClassroomSeedMessages = useCallback((classroom: ClassroomPayload | null): TutorMessage[] => {
    if (!classroom) {
      return [];
    }

    const participantSummary = classroom.agents
      .map((agent) => `${agent.name}（${ROLE_LABELS[language][agent.role]}）`)
      .join(language === 'en-US' ? ', ' : '、');

    const introText = participantSummary
      ? language === 'en-US'
        ? `Connected classroom participants: ${participantSummary}.`
        : language === 'es-ES'
          ? `Participantes del aula conectados: ${participantSummary}.`
          : `已接入课堂参与角色：${participantSummary}。`
      : language === 'en-US'
        ? `Connected classroom topic: ${classroom.title}.`
        : language === 'es-ES'
          ? `Tema del aula conectado: ${classroom.title}.`
          : `已接入课堂主题：${classroom.title}。`;

    const seedMessages: TutorMessage[] = [{
      id: `classroom-seed-${classroom.id}`,
      role: 'system',
      text: introText,
      timestamp: classroom.updatedAt || Date.now(),
      metadata: {
        classroomId: classroom.id,
      },
    }];

    for (const line of classroom.interaction?.transcript?.slice(-6) || []) {
      seedMessages.push({
        id: `classroom-seed-${line.id}`,
        role: line.role,
        text: line.text,
        timestamp: line.createdAt,
        metadata: {
          speaker: line.speaker,
          classroomId: classroom.id,
        },
      });
    }

    return seedMessages;
  }, [language]);

  const resolveClassroomSnapshot = useCallback(async (classroomId: string): Promise<ClassroomPayload | null> => {
    const localSnapshot = loadClassroomSnapshot(classroomId);
    if (localSnapshot) {
      return localSnapshot;
    }

    try {
      const response = await fetch(`/api/classroom/${encodeURIComponent(classroomId)}`);
      if (!response.ok) {
        return null;
      }

      const data = await response.json() as { classroom?: ClassroomPayload };
      if (!data.classroom) {
        return null;
      }

      saveClassroomSnapshot(data.classroom);
      saveRecentClassroom({
        id: data.classroom.id,
        title: data.classroom.title,
        subject: data.classroom.subject,
        updatedAt: data.classroom.updatedAt,
        sceneCount: data.classroom.sceneCount,
      });
      return data.classroom;
    } catch {
      return null;
    }
  }, []);

  const scrollToBottom = () => {
    const transcriptLog = messagesEndRef.current?.closest('[role="log"]');
    if (transcriptLog instanceof HTMLElement) {
      transcriptLog.scrollTo({ top: transcriptLog.scrollHeight, left: 0, behavior: 'auto' });
    }
  };

  const refreshRecentClassroomSuggestions = useCallback((sessionPool: TutorSession[] = sessions) => {
    const storedSuggestions = loadRecentClassrooms()
      .map((item) => {
        const snapshot = loadClassroomSnapshot(item.id);

        return {
          classroomId: item.id,
          learnerId: '',
          title: snapshot?.title || item.title,
          subject: snapshot?.subject || item.subject,
          updatedAt: snapshot?.updatedAt || item.updatedAt,
          participantRoles: snapshot?.agents.map((agent) => agent.role) || [],
          source: 'storage' as const,
        };
      });

    const sessionSuggestions = sessionPool
      .filter((item) => item.linkedClassroomId)
      .map((item) => {
        const classroomId = item.linkedClassroomId as string;
        const snapshot = loadClassroomSnapshot(classroomId);

        return {
          classroomId,
          learnerId: item.learnerId,
          title: snapshot?.title || (item.linkedClassroomId === item.learnerId ? item.learnerId : `${item.linkedClassroomId} · ${item.learnerId}`),
          subject: snapshot?.subject,
          updatedAt: snapshot?.updatedAt || item.updatedAt || item.createdAt || Date.now(),
          participantRoles: snapshot?.agents.map((agent) => agent.role) || [],
          source: 'session' as const,
        };
      });

    const merged = [...sessionSuggestions, ...storedSuggestions]
      .reduce<RecentClassroomSuggestion[]>((result, item) => {
        if (!item.classroomId) {
          return result;
        }

        const existingIndex = result.findIndex((entry) => (
          entry.classroomId === item.classroomId && entry.learnerId === item.learnerId
        ));
        if (existingIndex === -1) {
          result.push(item);
          return result;
        }

        result[existingIndex] = mergeRecentClassroomSuggestion(result[existingIndex], item);

        return result;
      }, [])
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .slice(0, 5);

    setRecentClassroomSuggestions(merged);
  }, [sessions]);

  const handleNewChat = useCallback(() => {
    const querySessionId = searchParams.get('sessionId')?.trim() || '';
    const nextParams = new URLSearchParams(searchParams.toString());

    nextParams.delete('sessionId');
    resetEpochRef.current += 1;

    setShowRecentClassroomSuggestions(false);
    setWorkspaceView('chat');
    setStandaloneMode(!resolvedLearnerId && !linkedClassroomId);
    setSession(null);
    setInput('');
    clearWorkspaceArtifacts();
    setCoWriterDraft('');
    setError(null);
    previousSessionIdRef.current = null;
    if (querySessionId) {
      consumedQuerySessionIdRef.current = querySessionId;
    }

    router.replace(nextParams.toString() ? `/mentor?${nextParams.toString()}` : '/mentor');
  }, [clearWorkspaceArtifacts, linkedClassroomId, resolvedLearnerId, router, searchParams]);

  const filteredMemorySessions = useMemo(() => {
    const query = memorySessionsSearch.trim().toLowerCase();
    if (!query) return sessions;
    return sessions.filter((s) => {
      const name = (s.linkedClassroomId || s.sessionId).toLowerCase();
      const snippet = (s.messages[s.messages.length - 1]?.text || '').toLowerCase();
      return name.includes(query) || snippet.includes(query);
    });
  }, [sessions, memorySessionsSearch]);

  const renderWorkspaceSurface = () => {
    if (workspaceView === 'chat') {
      return (
        <TutorSessionView
          copy={tutorContent.session}
          session={session}
          linkedClassroomId={linkedClassroomId}
          selectedCapabilityMeta={selectedCapabilityMeta}
          input={input}
          hasDeskTarget={hasDeskTarget}
          isBusy={isBusy}
          pendingAction={pendingAction}
          error={error}
          resolvedLearnerId={resolvedLearnerId}
          emptyStateText={standaloneMode || isStandaloneSession(session)
            ? standaloneEmptyState
            : hasDeskTarget
              ? tutorContent.session.emptyState
              : tutorContent.support.setLearnerHint}
          messagesEndRef={messagesEndRef}
          onInputChange={setInput}
          onSendMessage={() => {
            void sendMessage();
          }}
        />
      );
    }

    if (workspaceView === 'navigator') {
      return (
        <div className={`${styles.surfaceStack} ${styles.navigatorStack}`}>
          <section className={styles.routeCard}>
            <p className={styles.sectionKicker}>{navigatorCopy.planLabel}</p>
            <h3 className={styles.asideHeading}>{navigatorCopy.planTitle}</h3>
            <p className={styles.routeDetail}>{navigatorCopy.planBody}</p>
            <div className={styles.actionGrid}>
              <button
                type="button"
                className={styles.sidebarAction}
                onClick={() => {
                  void handleGenerateNavigatorArtifacts();
                }}
                disabled={!hasNavigatorWorkspaceContext || isBusy}
                data-testid="mentor-navigator-generate"
              >
                {pendingAction === 'navigator-generate' ? navigatorCopy.generatingArtifacts : navigatorCopy.generateArtifacts}
              </button>
              <button
                type="button"
                className={styles.ghostAction}
                onClick={() => openCoWriterPreset(
                  'knowledge-graph',
                  navigatorArtifacts?.conceptMap.challengeQuestion
                    || navigatorGoal
                    || (language === 'en-US'
                      ? 'Turn this class into a concept relationship map that students can navigate.'
                      : language === 'es-ES'
                        ? 'Convierte esta clase en un mapa de relaciones conceptuales que el estudiante pueda navegar.'
                        : '把这节课整理成一张学生可以导航的概念关系图。'),
                )}
                disabled={!hasNavigatorWorkspaceContext}
              >
                {navigatorCopy.openKnowledgeGraph}
              </button>
              <button
                type="button"
                className={styles.ghostAction}
                onClick={() => openCoWriterPreset(
                  'question-bank',
                  navigatorArtifacts?.conceptMap.challengeQuestion
                    || (language === 'en-US'
                      ? 'Build a question bank from the major concept relationships and stakeholder tensions in this class.'
                      : language === 'es-ES'
                        ? 'Crea un banco de preguntas a partir de las relaciones conceptuales y tensiones entre actores de esta clase.'
                        : '围绕这节课里的概念关系和角色张力，生成一份题库草稿。'),
                )}
                disabled={!hasNavigatorWorkspaceContext}
              >
                {navigatorCopy.buildQuestionBank}
              </button>
            </div>
            {!hasNavigatorWorkspaceContext ? (
              <p className={styles.helperText}>{navigatorCopy.noContext}</p>
            ) : null}
          </section>

          <section className={styles.routeCard}>
            <div className={styles.navigatorInputGrid}>
              <div className={styles.navigatorInputBlock}>
                <label className={styles.fieldLabel} htmlFor="navigator-scenario-input">{navigatorCopy.scenarioLabel}</label>
                <textarea
                  id="navigator-scenario-input"
                  className={styles.inlineQuestionInput}
                  rows={3}
                  value={navigatorScenario}
                  onChange={(event) => setNavigatorScenario(event.target.value)}
                  placeholder={navigatorCopy.scenarioPlaceholder}
                  data-testid="mentor-navigator-scenario"
                />
              </div>
              <div className={styles.navigatorInputBlock}>
                <label className={styles.fieldLabel} htmlFor="navigator-goal-input">{navigatorCopy.goalLabel}</label>
                <textarea
                  id="navigator-goal-input"
                  className={styles.inlineQuestionInput}
                  rows={3}
                  value={navigatorGoal}
                  onChange={(event) => setNavigatorGoal(event.target.value)}
                  placeholder={navigatorCopy.goalPlaceholder}
                  data-testid="mentor-navigator-goal"
                />
              </div>
              <div className={styles.navigatorInputBlock}>
                <label className={styles.fieldLabel} htmlFor="navigator-roles-input">{navigatorCopy.rolesLabel}</label>
                <textarea
                  id="navigator-roles-input"
                  className={styles.inlineQuestionInput}
                  rows={3}
                  value={navigatorRoles}
                  onChange={(event) => setNavigatorRoles(event.target.value)}
                  placeholder={navigatorCopy.rolesPlaceholder}
                  data-testid="mentor-navigator-roles"
                />
              </div>
            </div>

            <label className={styles.fieldLabel} htmlFor="navigator-question-input">{navigatorCopy.questionLabel}</label>
            <textarea
              id="navigator-question-input"
              className={styles.inlineQuestionInput}
              rows={4}
              value={navigatorQuestion}
              onChange={(event) => setNavigatorQuestion(event.target.value)}
              placeholder={navigatorCopy.questionPlaceholder}
              data-testid="mentor-navigator-question"
            />
            <div className={styles.actionGrid}>
              <button
                type="button"
                className={styles.sidebarAction}
                onClick={() => {
                  void handleAskNavigator();
                }}
                disabled={!navigatorQuestion.trim() || isBusy}
                data-testid="mentor-navigator-ask"
              >
                {pendingAction === 'navigator-ask' ? navigatorCopy.asking : navigatorCopy.askAction}
              </button>
              {navigatorArtifacts?.conceptMap.challengeQuestion ? (
                <button
                  type="button"
                  className={styles.ghostAction}
                  onClick={() => prefillNavigatorPrompt(navigatorArtifacts.conceptMap.challengeQuestion)}
                >
                  {navigatorCopy.challengeQuestionLabel}
                </button>
              ) : null}
            </div>
            <div className={styles.inlineAnswerCard}>
              <div className={styles.statLabel}>{navigatorCopy.responseLabel}</div>
              <div className={styles.inlineAnswerBody} data-testid="mentor-navigator-response">{navigatorResponse.trim() || navigatorCopy.responseEmpty}</div>
            </div>
          </section>

          {navigatorArtifacts ? (
            <>
              <section className={styles.routeCard} data-testid="mentor-navigator-debate">
                <p className={styles.sectionKicker}>{navigatorCopy.debateLabel}</p>
                <h3 className={styles.asideHeading}>{navigatorArtifacts.debatePlan.title}</h3>
                <p className={styles.routeDetail}>{navigatorArtifacts.debatePlan.scenario}</p>
                <div className={styles.miniStack}>
                  <div>
                    <div className={styles.statLabel}>{navigatorCopy.goalLabel}</div>
                    <p className={styles.miniBody}>{navigatorArtifacts.debatePlan.learnerOutcome}</p>
                  </div>
                  <div>
                    <div className={styles.statLabel}>{navigatorCopy.roleLensLabel}</div>
                    <p className={styles.miniBody}>{navigatorArtifacts.debatePlan.professionalContext}</p>
                  </div>
                </div>
                <div className={styles.navigatorRoleGrid}>
                  {navigatorArtifacts.debatePlan.roles.map((role) => (
                    <article key={role.id} className={styles.navigatorRoleCard}>
                      <div className={styles.navigatorRoleHeader}>
                        <h4 className={styles.navigatorCardTitle}>{role.name}</h4>
                        <span className={styles.pill}>{role.professionalLens}</span>
                      </div>
                      <p className={styles.miniBody}>{role.stance}</p>
                      <div className={styles.navigatorFactBlock}>
                        <div className={styles.statLabel}>{navigatorCopy.defendLabel}</div>
                        <p className={styles.miniBody}>{role.mustDefend}</p>
                      </div>
                      <div className={styles.navigatorFactBlock}>
                        <div className={styles.statLabel}>{navigatorCopy.challengeLabel}</div>
                        <p className={styles.miniBody}>{role.mustChallenge}</p>
                      </div>
                      <div className={styles.navigatorFactBlock}>
                        <div className={styles.statLabel}>{navigatorCopy.deliverableLabel}</div>
                        <p className={styles.miniBody}>{role.deliverable}</p>
                      </div>
                      <div className={styles.inlineActionRow}>
                        <button
                          type="button"
                          className={styles.inlineActionButton}
                          onClick={() => prefillNavigatorPrompt(role.mustChallenge || role.mustDefend)}
                        >
                          {navigatorCopy.askAction}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>

                <div className={styles.resourceList}>
                  {navigatorArtifacts.debatePlan.rounds.map((round) => (
                    <div key={round.id} className={styles.resourceItem}>
                      <span className={styles.resourceLink}>{round.title}</span>
                      <span className={styles.resourceMeta}>{round.objective}</span>
                      <ul className={styles.bulletList}>
                        <li>{round.studentPrompt}</li>
                        <li>{round.aiChallengePrompt}</li>
                        <li>{round.deliverable}</li>
                      </ul>
                      <div className={styles.inlineActionRow}>
                        <button
                          type="button"
                          className={styles.inlineActionButton}
                          onClick={() => prefillNavigatorPrompt(round.aiChallengePrompt)}
                        >
                          {navigatorCopy.askAction}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className={styles.navigatorMetaGrid}>
                  <div className={styles.navigatorMetaCard}>
                    <div className={styles.statLabel}>{navigatorCopy.rubricLabel}</div>
                    <ul className={styles.bulletList}>
                      {navigatorArtifacts.debatePlan.rubric.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className={styles.navigatorMetaCard}>
                    <div className={styles.statLabel}>{navigatorCopy.cadenceLabel}</div>
                    <ul className={styles.bulletList}>
                      {navigatorArtifacts.debatePlan.asyncCadence.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>

              <section className={styles.routeCard} data-testid="mentor-navigator-concept-map">
                <p className={styles.sectionKicker}>{navigatorCopy.conceptMapLabel}</p>
                <h3 className={styles.asideHeading}>{navigatorArtifacts.conceptMap.focusQuestion}</h3>
                <div className={styles.navigatorNodeGrid}>
                  {navigatorArtifacts.conceptMap.nodes.map((node) => (
                    <article key={node.id} className={styles.navigatorNodeCard}>
                      <div className={styles.navigatorRoleHeader}>
                        <h4 className={styles.navigatorCardTitle}>{node.label}</h4>
                        <span className={styles.pill}>{node.kind}</span>
                      </div>
                      <p className={styles.miniBody}>{node.summary}</p>
                    </article>
                  ))}
                </div>

                <div className={styles.resourceList}>
                  {navigatorArtifacts.conceptMap.edges.map((edge) => {
                    const sourceNode = navigatorArtifacts.conceptMap.nodes.find((node) => node.id === edge.source);
                    const targetNode = navigatorArtifacts.conceptMap.nodes.find((node) => node.id === edge.target);
                    const relationTitle = `${sourceNode?.label || edge.source} -> ${targetNode?.label || edge.target}`;

                    return (
                      <div key={`${edge.source}-${edge.target}-${edge.label}`} className={styles.resourceItem}>
                        <span className={styles.resourceLink}>{relationTitle}</span>
                        <span className={styles.resourceMeta}>{edge.label}</span>
                        <p className={styles.miniBody}>{edge.whyItMatters}</p>
                      </div>
                    );
                  })}
                </div>

                <div className={styles.navigatorMetaGrid}>
                  <div className={styles.navigatorMetaCard}>
                    <div className={styles.statLabel}>{navigatorCopy.inquiryMovesLabel}</div>
                    <div className={styles.resourceList}>
                      {navigatorArtifacts.conceptMap.inquiryMoves.map((item, index) => (
                        <div key={item} className={styles.resourceItem}>
                          <p className={styles.miniBody}>{item}</p>
                          <div className={styles.inlineActionRow}>
                            <button
                              type="button"
                              className={styles.inlineActionButton}
                              onClick={() => prefillNavigatorPrompt(item)}
                              data-testid={`mentor-navigator-inquiry-action-${index}`}
                            >
                              {navigatorCopy.askAction}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className={styles.navigatorMetaCard}>
                    <div className={styles.statLabel}>{navigatorCopy.challengeQuestionLabel}</div>
                    <p className={styles.miniBody}>{navigatorArtifacts.conceptMap.challengeQuestion}</p>
                    <div className={styles.inlineActionRow}>
                      <button
                        type="button"
                        className={styles.inlineActionButton}
                        onClick={() => prefillNavigatorPrompt(navigatorArtifacts.conceptMap.challengeQuestion)}
                        data-testid="mentor-navigator-challenge-action"
                      >
                        {navigatorCopy.askAction}
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </>
          ) : (
            <section className={styles.routeCard}>
              <p className={styles.routeDetail}>{navigatorCopy.artifactsEmpty}</p>
            </section>
          )}
        </div>
      );
    }

    if (workspaceView === 'guided-learning') {
      const guidedSignals = [
        ...classroomScenes.slice(0, 3).map((scene) => scene.title),
        ...classroomTranscript.slice(-2).map((turn) => `${turn.speaker}: ${turn.text}`),
      ].slice(0, 5);

      return (
        <div className={styles.surfaceStack}>
              {/*
                Study-Mate 已从"单页面"退役为常驻 Agent。
                导学路线 / 分层练习 / 错题账本 (GuidedLearningPanel) 不再渲染在
                本页，而是由右下角「学习伴侣」角色的导学侧栏承载 —— 入口
                via openCompanion('guide')。

                本视图保留的是课堂范围内的诊断/复习动作（下面这些卡片回答
                "这节课发生了什么"，与学习伴侣回答的"我在整个学科路线上的
                位置"是两个问题）。
              */}
              <section className={styles.routeCard}>
                <p className={styles.sectionKicker}>{guidedLearningCopy.planLabel}</p>
                <h3 className={styles.asideHeading}>{guidedLearningCopy.planTitle}</h3>
                <p className={styles.routeDetail}>
                  {language === 'en-US'
                    ? 'The guided roadmap, layered practice and misconception ledger now live in the Study Companion at the bottom-right of every page.'
                    : language === 'es-ES'
                      ? 'La ruta guiada, la practica por niveles y el registro de errores ahora viven en el Companero de estudio, abajo a la derecha en todas las paginas.'
                      : '导学路线、分层练习与错题账本现在住在右下角的「学习伴侣」里，全站随行。'}
                </p>
                <div className={styles.actionGrid}>
                  <button
                    type="button"
                    className={styles.sidebarAction}
                    onClick={() => openCompanion('guide')}
                  >
                    {language === 'en-US'
                      ? 'Open guided learning'
                      : language === 'es-ES'
                        ? 'Abrir aprendizaje guiado'
                        : '打开导学'}
                  </button>
                </div>
              </section>

              <section className={styles.routeCard}>
                <p className={styles.sectionKicker}>{guidedLearningCopy.planLabel}</p>
                <h3 className={styles.asideHeading}>{guidedLearningCopy.planTitle}</h3>
                <p className={styles.routeDetail}>{guidedLearningCopy.planBody}</p>
                <div className={styles.statGrid}>
                  {classroomMetricCards.map((item) => (
                    <div key={item.label} className={styles.statCard}>
                      <div className={styles.statLabel}>{item.label}</div>
                      <div className={styles.statValue}>{item.value}</div>
                    </div>
                  ))}
                </div>
                <div className={styles.actionGrid}>
                  <button
                    type="button"
                    className={styles.sidebarAction}
                    onClick={() => {
                      void handleStartDiagnosis();
                    }}
                    disabled={!hasInteractiveTarget || isBusy}
                  >
                    {pendingAction === 'diagnosis-start' ? guidedLearningCopy.generatingDiagnosis : guidedLearningCopy.startDiagnosis}
                  </button>
                  <button
                    type="button"
                    className={styles.sidebarAction}
                    onClick={() => {
                      void handleGenerateQuiz();
                    }}
                    disabled={!hasInteractiveTarget || isBusy}
                  >
                    {pendingAction === 'quiz' ? guidedLearningCopy.generatingQuiz : guidedLearningCopy.generateQuiz}
                  </button>
                  <button
                    type="button"
                    className={styles.ghostAction}
                    onClick={() => openCoWriterPreset(
                      'revision-notes',
                      language === 'en-US'
                        ? 'Convert this class into concise revision notes grouped by misconception.'
                        : language === 'es-ES'
                          ? 'Convierte esta clase en notas de repaso breves agrupadas por error frecuente.'
                          : '把这节课整理成按易错点分组的精简复习提纲。',
                    )}
                    disabled={!hasCoWriterSourceContext}
                  >
                    {guidedLearningCopy.prepareNotes}
                  </button>
                  <button
                    type="button"
                    className={styles.ghostAction}
                    onClick={() => prefillChatPrompt(
                      language === 'en-US'
                        ? 'Summarize the learner\'s weakest point from this class in one short explanation, then ask one follow-up question.'
                        : language === 'es-ES'
                          ? 'Resume el punto mas debil del estudiante en esta clase en una explicacion corta y luego haz una pregunta de seguimiento.'
                          : '用一句短解释总结这节课里学生最薄弱的点，然后继续追问一个确认问题。',
                    )}
                  >
                    {tutorContent.sidebar.menuItems[0]?.label || 'Chat'}
                  </button>
                </div>
                {!hasInteractiveTarget ? (
                  <p className={styles.helperText}>{guidedLearningCopy.noTarget}</p>
                ) : null}
                {guidedActionSteps.length > 0 ? (
                  <div className={styles.resourceList}>
                    {guidedActionSteps.map((step) => (
                      <div key={step.title} className={styles.resourceItem}>
                        <span className={styles.resourceLink}>{step.title}</span>
                        <span className={styles.resourceMeta}>{step.detail}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
                {guidedSignals.length > 0 ? (
                  <ul className={styles.bulletList}>
                    {guidedSignals.map((signal) => (
                      <li key={signal}>{signal}</li>
                    ))}
                  </ul>
                ) : null}
              </section>

              <section className={styles.routeCard}>
                <p className={styles.sectionKicker}>{guidedLearningCopy.insightsLabel}</p>
                <h3 className={styles.asideHeading}>{guidedLearningCopy.insightsTitle}</h3>
                <p className={styles.routeDetail}>{learningInsights?.summary || guidedLearningCopy.insightsBody}</p>
                <div className={styles.actionGrid}>
                  <button
                    type="button"
                    className={styles.sidebarAction}
                    onClick={() => {
                      void handleGenerateLearningInsights();
                    }}
                    disabled={!hasInteractiveTarget || isBusy}
                  >
                    {pendingAction === 'learning-insights' ? guidedLearningCopy.generatingInsights : guidedLearningCopy.generateInsights}
                  </button>
                  {learningInsights ? (
                    <button
                      type="button"
                      className={styles.ghostAction}
                      onClick={() => {
                        void handleRunLearningInsightsAction(learningInsights.recommendedAction);
                      }}
                    >
                      {learningInsights.recommendedAction.label}
                    </button>
                  ) : null}
                </div>
                {!hasInteractiveTarget ? (
                  <p className={styles.helperText}>{guidedLearningCopy.noTarget}</p>
                ) : null}
                {learningInsights ? (
                  <>
                    {learningInsights.focusConcepts.length > 0 ? (
                      <div className={styles.insightSection}>
                        <div className={styles.statLabel}>{guidedLearningCopy.focusLabel}</div>
                        <div className={styles.pillRow}>
                          {learningInsights.focusConcepts.map((concept) => (
                            <span key={concept} className={styles.pill}>{concept}</span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {learningInsights.evidence.length > 0 ? (
                      <div className={styles.insightSection}>
                        <div className={styles.statLabel}>{guidedLearningCopy.evidenceLabel}</div>
                        <ul className={styles.bulletList}>
                          {learningInsights.evidence.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {learningInsights.classSignals.length > 0 ? (
                      <div className={styles.insightSection}>
                        <div className={styles.statLabel}>{guidedLearningCopy.signalsLabel}</div>
                        <ul className={styles.bulletList}>
                          {learningInsights.classSignals.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    <div className={styles.insightTierGrid}>
                      {learningInsights.differentiatedPlan.map((plan) => (
                        <div key={plan.tier} className={styles.insightTierCard}>
                          <div className={styles.insightTierHeader}>
                            <span className={styles.resourceLink}>{plan.title}</span>
                            {learningInsights.readinessLevel === plan.tier ? (
                              <span className={styles.pill}>{learningInsights.readinessLabel}</span>
                            ) : null}
                          </div>
                          <p className={styles.routeDetail}>{plan.objective}</p>
                          <div className={styles.statLabel}>{guidedLearningCopy.teacherMovesLabel}</div>
                          <ul className={styles.bulletList}>
                            {plan.teacherMoves.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                          <div className={styles.statLabel}>{guidedLearningCopy.learnerTaskLabel}</div>
                          <p className={styles.helperText}>{plan.learnerTask}</p>
                          <button
                            type="button"
                            className={styles.inlineActionButton}
                            onClick={() => prefillChatPrompt(plan.triggerPrompt)}
                          >
                            {guidedLearningCopy.useTierPrompt}
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className={styles.insightSection}>
                      <div className={styles.statLabel}>{guidedLearningCopy.nextStepLabel}</div>
                      <p className={styles.helperText}>{learningInsights.recommendedAction.prompt}</p>
                    </div>
                  </>
                ) : (
                  <p className={styles.helperText}>{guidedLearningCopy.insightsEmpty}</p>
                )}
              </section>

              <section className={styles.routeCard}>
                <p className={styles.sectionKicker}>{guidedLearningCopy.diagnosisLabel}</p>
                <h3 className={styles.asideHeading}>{diagnosisSession?.concept || guidedLearningCopy.diagnosisLabel}</h3>
                {currentDiagnosisQuestion ? (
                  <div className={styles.questionComposer}>
                    <p className={styles.routeDetail}>{currentDiagnosisQuestion.question}</p>
                    {currentDiagnosisQuestion.options?.length ? (
                      <div className={styles.optionGrid}>
                        {currentDiagnosisQuestion.options.map((option) => (
                          <button
                            key={option}
                            type="button"
                            className={styles.optionButton}
                            onClick={() => {
                              void handleSubmitDiagnosis(option);
                            }}
                            disabled={isBusy}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <>
                        <textarea
                          className={styles.inlineQuestionInput}
                          rows={4}
                          value={diagnosisAnswer}
                          onChange={(event) => setDiagnosisAnswer(event.target.value)}
                          placeholder={guidedLearningCopy.answerPrompt}
                        />
                        <button
                          type="button"
                          className={styles.sidebarAction}
                          onClick={() => {
                            void handleSubmitDiagnosis();
                          }}
                          disabled={!diagnosisAnswer.trim() || isBusy}
                        >
                          {pendingAction === 'diagnosis-submit' ? guidedLearningCopy.checkingAnswer : guidedLearningCopy.submitAnswer}
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <p className={styles.routeDetail}>{guidedLearningCopy.diagnosisEmpty}</p>
                )}
                {diagnosisFeedback ? (
                  <div className={styles.inlineAnswerCard}>
                    <div className={styles.statLabel}>{diagnosisFeedback.correct ? 'OK' : 'Hint'}</div>
                    <div className={styles.inlineAnswerBody}>{diagnosisFeedback.explanation}</div>
                    {!diagnosisFeedback.correct && diagnosisFeedback.hint ? (
                      <p className={styles.helperText}>{diagnosisFeedback.hint}</p>
                    ) : null}
                  </div>
                ) : null}
                {diagnosisSummary ? (
                  <div className={styles.inlineAnswerCard}>
                    <div className={styles.statLabel}>{guidedLearningCopy.diagnosisDone}</div>
                    <div className={styles.diagnosisSummaryRow}>
                      <span className={styles.pill}>{`${diagnosisSummary.correct}/${diagnosisSummary.total}`}</span>
                      <span className={styles.pill}>{guidedLearningCopy.mastery[diagnosisSummary.masteryLevel]}</span>
                    </div>
                    <div className={styles.inlineActionRow}>
                      <button
                        type="button"
                        className={styles.inlineActionButton}
                        onClick={() => prefillChatPrompt(
                          language === 'en-US'
                            ? `Continue coaching on "${diagnosisSummary.concept}". Start by restating the idea simply, then ask one check question.`
                            : language === 'es-ES'
                              ? `Continua la orientacion de Mentor Pal sobre "${diagnosisSummary.concept}". Reexplicalo de forma sencilla y luego haz una pregunta de comprobacion.`
                              : `继续围绕“${diagnosisSummary.concept}”使用 Mentor Pal 讲解。先用更直白的话重讲，再补一个确认问题。`,
                        )}
                      >
                        {tutorContent.sidebar.menuItems[0]?.label || 'Chat'}
                      </button>
                      <button
                        type="button"
                        className={styles.inlineActionButton}
                        onClick={() => openCoWriterPreset(
                          'revision-notes',
                          language === 'en-US'
                            ? `Build revision notes focused on ${diagnosisSummary.concept} and the misconceptions exposed by the diagnosis.`
                            : language === 'es-ES'
                              ? `Genera notas de repaso centradas en ${diagnosisSummary.concept} y en los errores detectados en el diagnostico.`
                              : `围绕“${diagnosisSummary.concept}”和诊断暴露出的误区，生成一份复习提纲。`,
                        )}
                      >
                        {guidedLearningCopy.prepareNotes}
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>

              <section className={styles.routeCard}>
                <p className={styles.sectionKicker}>{guidedLearningCopy.quizLabel}</p>
                <h3 className={styles.asideHeading}>{reviewQuiz?.concept || guidedLearningCopy.quizLabel}</h3>
                {reviewQuiz ? (
                  <div className={styles.questionComposer}>
                    {reviewQuiz.questions.map((question, index) => (
                      <div key={question.id} className={styles.questionBlock}>
                        <p className={styles.miniTitle}>{`${index + 1}. ${question.question}`}</p>
                        {question.options?.length ? (
                          <div className={styles.optionGrid}>
                            {question.options.map((option) => {
                              const checked = quizAnswers[question.id] === option;
                              return (
                                <button
                                  key={option}
                                  type="button"
                                  className={`${styles.optionButton} ${checked ? styles.optionButtonActive : ''}`}
                                  onClick={() => handleQuizAnswerChange(question.id, option)}
                                  disabled={isBusy}
                                >
                                  {option}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <textarea
                            className={styles.inlineQuestionInput}
                            rows={3}
                            value={quizAnswers[question.id] || ''}
                            onChange={(event) => handleQuizAnswerChange(question.id, event.target.value)}
                            placeholder={guidedLearningCopy.answerPrompt}
                          />
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      className={styles.sidebarAction}
                      onClick={() => {
                        void handleScoreQuiz();
                      }}
                      disabled={isBusy}
                    >
                      {pendingAction === 'quiz-score' ? guidedLearningCopy.scoringQuiz : guidedLearningCopy.scoreQuiz}
                    </button>
                  </div>
                ) : (
                  <p className={styles.routeDetail}>{guidedLearningCopy.quizEmpty}</p>
                )}
                {quizScore ? (
                  <div className={styles.inlineAnswerCard}>
                    <div className={styles.statLabel}>{guidedLearningCopy.scoreLabel}</div>
                    <div className={styles.diagnosisSummaryRow}>
                      <span className={styles.pill}>{`${quizScore.score}/${quizScore.totalPoints}`}</span>
                      <span className={styles.pill}>{`${quizScore.percentage}%`}</span>
                    </div>
                    {quizScore.weakAreas.length > 0 ? (
                      <>
                        <p className={styles.helperText}>{guidedLearningCopy.weakAreas}</p>
                        <ul className={styles.bulletList}>
                          {quizScore.weakAreas.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          className={styles.ghostAction}
                          onClick={() => prefillChatPrompt(
                            language === 'en-US'
                              ? `Review these missed quiz items one by one and repair the misconception:\n- ${quizScore.weakAreas.join('\n- ')}`
                              : language === 'es-ES'
                                ? `Revisa estas preguntas falladas una por una y corrige la confusion:\n- ${quizScore.weakAreas.join('\n- ')}`
                                : `逐题讲解这些答错的题，并修复背后的误解：\n- ${quizScore.weakAreas.join('\n- ')}`,
                          )}
                        >
                          {guidedLearningCopy.sendWeakAreas}
                        </button>
                        <button
                          type="button"
                          className={styles.ghostAction}
                          onClick={() => openCoWriterPreset(
                            'revision-notes',
                            language === 'en-US'
                              ? `Turn these missed quiz items into revision notes with one fix strategy per item:\n- ${quizScore.weakAreas.join('\n- ')}`
                              : language === 'es-ES'
                                ? `Convierte estas preguntas falladas en notas de repaso con una estrategia de correccion por punto:\n- ${quizScore.weakAreas.join('\n- ')}`
                                : `把这些错题整理成复习提纲，并为每一项补一条修正策略：\n- ${quizScore.weakAreas.join('\n- ')}`,
                          )}
                        >
                          {guidedLearningCopy.prepareNotes}
                        </button>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </section>
          <TutorQuizPreviewPanel
            quizPreview={quizPreview}
            copy={tutorContent.support}
          />

          <TutorBootstrapStatus
            pendingAction={pendingAction}
            copy={tutorContent.support.bootstrapStatus}
          />
        </div>
      );
    }

    if (workspaceView === 'knowledge') {
      return (
        <div className={`${styles.surfaceStack} ${styles.knowledgeStack}`}>
          <div className={styles.knowledgeTopRow}>
            <section className={styles.routeCard}>
              <div className={styles.panelHeaderRow}>
                <div className={styles.panelHeaderLead}>
                  <p className={styles.sectionKicker}>{knowledgeCopy.sourcesLabel}</p>
                  <h3 className={styles.asideHeading}>{activeClassroomSnapshot?.title || knowledgeCopy.sourcesLabel}</h3>
                </div>
                <button
                  type="button"
                  className={styles.headerActionButton}
                  aria-controls={knowledgeSourcesPanelId}
                  aria-expanded={!knowledgeSourcesCollapsed}
                  onClick={() => setKnowledgeSourcesCollapsed((previous) => !previous)}
                >
                  {knowledgeSourcesCollapsed ? knowledgeCopy.expandPanel : knowledgeCopy.collapsePanel}
                </button>
              </div>
              <div
                id={knowledgeSourcesPanelId}
                role="region"
                aria-label={knowledgeCopy.sourcesLabel}
                hidden={knowledgeSourcesCollapsed}
              >
                {!knowledgeSourcesCollapsed ? (
                  <>
                    <input
                      type="search"
                      className={styles.panelSearchInput}
                      aria-label={knowledgeCopy.sourcesSearchPlaceholder}
                      value={knowledgeSourcesSearch}
                      onChange={(event) => setKnowledgeSourcesSearch(event.target.value)}
                      placeholder={knowledgeCopy.sourcesSearchPlaceholder}
                    />
                    {filteredClassroomSources.length > 0 ? (
                      <div className={styles.resourceList}>
                        {filteredClassroomSources.map((source) => (
                          <div key={source.id} className={styles.resourceItem}>
                            <a
                              href={source.url}
                              target="_blank"
                              rel="noreferrer"
                              className={styles.resourceLinkExternal}
                            >
                              {source.title}
                            </a>
                            <span className={styles.resourceMeta}>{source.kind}</span>
                            <div className={styles.inlineActionRow}>
                              <button
                                type="button"
                                className={styles.inlineActionButton}
                                onClick={() => prefillKnowledgePrompt(
                                  language === 'en-US'
                                    ? `Use the source "${source.title}" to explain the key point this class depends on.`
                                    : language === 'es-ES'
                                      ? `Usa la fuente "${source.title}" para explicar el punto clave del que depende esta clase.`
                                      : `基于资料“${source.title}”，解释这节课依赖的关键知识点。`,
                                )}
                              >
                                {knowledgeCopy.askAction}
                              </button>
                              <button
                                type="button"
                                className={styles.inlineActionButton}
                                onClick={() => prefillChatPrompt(
                                  language === 'en-US'
                                    ? `Use the reference source "${source.title}" and explain why it matters for this class.`
                                    : language === 'es-ES'
                                      ? `Usa la fuente "${source.title}" y explica por que importa para esta clase.`
                                      : `结合资料“${source.title}”，解释它为什么对这节课重要。`,
                                )}
                              >
                                {knowledgeCopy.continueInChat}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className={styles.routeDetail}>{knowledgeSourcesSearch.trim() ? knowledgeCopy.sourcesSearchEmpty : knowledgeCopy.sourcesEmpty}</p>
                    )}
                    {classroomAgents.length > 0 ? (
                      <div className={styles.agentsInlineSection}>
                        <p className={styles.sectionKicker}>{knowledgeCopy.agentsLabel}</p>
                        <div className={styles.agentTagRow}>
                          {classroomAgents.map((agent) => (
                            <span key={agent.id} className={styles.agentTag} title={agent.role}>{agent.name}</span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            </section>
          </div>

              <section className={styles.routeCard}>
            <label className={styles.fieldLabel} htmlFor="knowledge-question-input">{knowledgeCopy.askLabel}</label>
            <textarea
              id="knowledge-question-input"
              className={styles.inlineQuestionInput}
              rows={5}
              value={knowledgeQuestion}
              onChange={(event) => setKnowledgeQuestion(event.target.value)}
              placeholder={knowledgeCopy.askPlaceholder}
              data-testid="mentor-knowledge-question"
            />
            <div className={styles.actionGrid}>
              <button
                type="button"
                className={styles.sidebarAction}
                onClick={() => {
                  void handleAskKnowledge();
                }}
                disabled={!knowledgeQuestion.trim() || isBusy}
                data-testid="mentor-knowledge-ask"
              >
                {pendingAction === 'knowledge-ask' ? knowledgeCopy.asking : knowledgeCopy.askAction}
              </button>
              <button
                type="button"
                className={styles.ghostAction}
                onClick={() => openCoWriterPreset(
                  'topic-report',
                  language === 'en-US'
                    ? 'Build a topic report from the current classroom sources and dialogue.'
                    : language === 'es-ES'
                      ? 'Crea un informe tematico a partir de las fuentes y del dialogo actual del aula.'
                      : '根据当前课堂资料和对话生成一份主题报告。',
                )}
                disabled={!hasKnowledgeWorkspaceContext}
              >
                {knowledgeCopy.buildReport}
              </button>
              <button
                type="button"
                className={styles.ghostAction}
                onClick={() => openCoWriterPreset(
                  'glossary',
                  language === 'en-US'
                    ? 'Extract the core terms from this class and explain them in a student-friendly glossary.'
                    : language === 'es-ES'
                      ? 'Extrae los terminos clave de esta clase y explicalos en un glosario claro para estudiantes.'
                      : '提取这节课的核心术语，并整理成学生可直接使用的术语表。',
                )}
                disabled={!hasKnowledgeWorkspaceContext}
              >
                {knowledgeCopy.buildGlossary}
              </button>
              <button
                type="button"
                className={styles.ghostAction}
                onClick={() => prefillChatPrompt(
                  knowledgeAnswer.trim()
                    ? `${knowledgeQuestion || knowledgeCopy.askPlaceholder}\n\n${knowledgeAnswer}\n\n${language === 'en-US' ? 'Continue this as a Mentor Pal conversation and turn it into the next teaching step.' : language === 'es-ES' ? 'Continua esto como una conversacion de Mentor Pal y conviertelo en el siguiente paso didactico.' : '把这份回答继续转成 Mentor Pal 对话里的下一步讲解。'}`
                    : (knowledgeQuestion || knowledgeCopy.askPlaceholder),
                )}
                disabled={!knowledgeQuestion.trim() && !knowledgeAnswer.trim()}
              >
                {knowledgeCopy.continueInChat}
              </button>
            </div>
            <div className={styles.inlineAnswerCard}>
              <div className={styles.statLabel}>{knowledgeCopy.answerLabel}</div>
              <div className={styles.inlineAnswerBody} data-testid="mentor-knowledge-answer">{knowledgeAnswer.trim() || knowledgeCopy.answerEmpty}</div>
            </div>
          </section>

          <section className={styles.routeCard}>
            <div className={styles.panelHeaderRow}>
              <div className={styles.panelHeaderLead}>
                <p className={styles.sectionKicker}>{knowledgeCopy.scenesLabel}</p>
                <h3 className={styles.asideHeading}>{knowledgeCopy.scenesLabel}</h3>
              </div>
              <button
                type="button"
                className={styles.headerActionButton}
                aria-controls={knowledgeScenesPanelId}
                aria-expanded={!knowledgeScenesCollapsed}
                onClick={() => setKnowledgeScenesCollapsed((previous) => !previous)}
              >
                {knowledgeScenesCollapsed ? knowledgeCopy.expandPanel : knowledgeCopy.collapsePanel}
              </button>
            </div>
            <div
              id={knowledgeScenesPanelId}
              role="region"
              aria-label={knowledgeCopy.scenesLabel}
              hidden={knowledgeScenesCollapsed}
            >
              {!knowledgeScenesCollapsed ? (
                <>
                <input
                  type="search"
                  className={styles.panelSearchInput}
                  aria-label={knowledgeCopy.scenesSearchPlaceholder}
                  value={knowledgeScenesSearch}
                  onChange={(event) => setKnowledgeScenesSearch(event.target.value)}
                  placeholder={knowledgeCopy.scenesSearchPlaceholder}
                />
                {filteredClassroomScenes.length > 0 ? (
                  <div className={styles.resourceList}>
                    {filteredClassroomScenes.map((scene, index) => (
                  <div key={scene.id} className={styles.resourceItem}>
                    <span className={styles.resourceLink}>{`${index + 1}. ${scene.title}`}</span>
                    <span className={styles.resourceMeta}>{scene.summary}</span>
                    {scene.beats.length > 0 ? (
                      <ul className={styles.bulletList}>
                        {scene.beats.slice(0, 4).map((beat) => (
                          <li key={beat}>{beat}</li>
                        ))}
                      </ul>
                    ) : null}
                    <div className={styles.inlineActionRow}>
                      <button
                        type="button"
                        className={styles.inlineActionButton}
                        onClick={() => prefillKnowledgePrompt(
                          language === 'en-US'
                            ? `Explain the scene "${scene.title}" and connect it to these beats: ${scene.beats.slice(0, 3).join('; ') || scene.summary}.`
                            : language === 'es-ES'
                              ? `Explica la escena "${scene.title}" y conectala con estos puntos: ${scene.beats.slice(0, 3).join('; ') || scene.summary}.`
                              : `解释场景“${scene.title}”，并串联这些讲解节点：${scene.beats.slice(0, 3).join('；') || scene.summary}。`,
                        )}
                      >
                        {knowledgeCopy.askAction}
                      </button>
                      <button
                        type="button"
                        className={styles.inlineActionButton}
                        onClick={() => openCoWriterPreset(
                          'topic-report',
                          language === 'en-US'
                            ? `Expand the scene "${scene.title}" into a compact topic report that a student can revise quickly.`
                            : language === 'es-ES'
                              ? `Convierte la escena "${scene.title}" en un informe tematico compacto para repasar rapido.`
                              : `把场景“${scene.title}”扩展成一份便于快速复习的主题报告。`,
                        )}
                      >
                        {knowledgeCopy.buildReport}
                      </button>
                    </div>
                  </div>
                    ))}
                  </div>
                ) : (
                  <p className={styles.routeDetail}>{knowledgeScenesSearch.trim() ? knowledgeCopy.scenesSearchEmpty : knowledgeCopy.scenesEmpty}</p>
                )}
                </>
              ) : null}
            </div>
          </section>

          <section className={styles.routeCard}>
            <div className={styles.panelHeaderRow}>
              <div className={styles.panelHeaderLead}>
                <p className={styles.sectionKicker}>{knowledgeCopy.transcriptLabel}</p>
                <h3 className={styles.asideHeading}>{knowledgeCopy.transcriptLabel}</h3>
              </div>
              <button
                type="button"
                className={styles.headerActionButton}
                aria-controls={knowledgeTranscriptPanelId}
                aria-expanded={!knowledgeTranscriptCollapsed}
                onClick={() => setKnowledgeTranscriptCollapsed((previous) => !previous)}
              >
                {knowledgeTranscriptCollapsed ? knowledgeCopy.expandPanel : knowledgeCopy.collapsePanel}
              </button>
            </div>
            <div
              id={knowledgeTranscriptPanelId}
              role="region"
              aria-label={knowledgeCopy.transcriptLabel}
              hidden={knowledgeTranscriptCollapsed}
            >
              {!knowledgeTranscriptCollapsed ? (
                <>
                <input
                  type="search"
                  className={styles.panelSearchInput}
                  aria-label={knowledgeCopy.transcriptSearchPlaceholder}
                  value={knowledgeTranscriptSearch}
                  onChange={(event) => setKnowledgeTranscriptSearch(event.target.value)}
                  placeholder={knowledgeCopy.transcriptSearchPlaceholder}
                />
                {filteredClassroomTranscript.length > 0 ? (
                  <div className={styles.timelineList}>
                    {filteredClassroomTranscript.map((turn) => (
                  <div key={turn.id} className={styles.timelineItem}>
                    <div className={styles.transcriptSpeaker}>{turn.speaker}</div>
                    <div className={styles.miniBody}>{turn.text}</div>
                    <div className={styles.inlineActionRow}>
                      <button
                        type="button"
                        className={styles.inlineActionButton}
                        onClick={() => prefillKnowledgePrompt(
                          language === 'en-US'
                            ? `Based on ${turn.speaker}'s statement, explain the hidden concept gap in: ${turn.text}`
                            : language === 'es-ES'
                              ? `A partir de lo dicho por ${turn.speaker}, explica la brecha conceptual en: ${turn.text}`
                              : `围绕 ${turn.speaker} 的这句话，解释其中暴露出的概念断层：${turn.text}`,
                        )}
                      >
                        {knowledgeCopy.askAction}
                      </button>
                      <button
                        type="button"
                        className={styles.inlineActionButton}
                        onClick={() => prefillChatPrompt(
                          language === 'en-US'
                            ? `Respond to ${turn.speaker}'s statement and continue the Mentor Pal dialogue from here: ${turn.text}`
                            : language === 'es-ES'
                              ? `Responde a lo dicho por ${turn.speaker} y continua el dialogo de Mentor Pal desde aqui: ${turn.text}`
                              : `接着 ${turn.speaker} 的这句话继续 Mentor Pal 对话：${turn.text}`,
                        )}
                      >
                        {knowledgeCopy.continueInChat}
                      </button>
                    </div>
                  </div>
                    ))}
                  </div>
                ) : (
                  <p className={styles.routeDetail}>{knowledgeTranscriptSearch.trim() ? knowledgeCopy.transcriptSearchEmpty : knowledgeCopy.transcriptEmpty}</p>
                )}
                </>
              ) : null}
            </div>
          </section>
        </div>
      );
    }

    if (workspaceView === 'memory') {
      return (
        <div className={`${styles.surfaceStack} ${styles.memorySurfaceStack}`}>
          <TutorSessionsPanel
            sessions={filteredMemorySessions}
            resolvedLearnerId={resolvedLearnerId}
            isBusy={isBusy}
            onOpenSession={handleOpenSessionFromMenu}
            formatSessionTime={formatSessionTime}
            currentSessionId={session?.sessionId}
            copy={{
              recentSessions: tutorContent.support.recentSessions,
              noSavedSessions: tutorContent.support.noSavedSessions,
              setLearnerHint: tutorContent.support.setLearnerHint,
              recentMessageFallback: tutorContent.common.recentMessageFallback,
            }}
            hideHeader
            collapsible
            collapsed={memorySessionsCollapsed}
            onToggleCollapse={() => setMemorySessionsCollapsed((previous) => !previous)}
            searchValue={memorySessionsSearch}
            onSearchChange={setMemorySessionsSearch}
            searchPlaceholder="搜索历史会话..."
          />
        </div>
      );
    }

    if (workspaceView === 'cowriter') {
      const outputTypeOptions = Object.entries(coWriterCopy.outputTypes) as Array<[CoWriterOutputType, string]>;

      return (
        <div className={styles.surfaceStack}>
          <section className={styles.coWriterLayout}>
            <aside className={styles.coWriterSidebar}>
              <div className={styles.routeCard}>
                <p className={styles.sectionKicker}>{coWriterCopy.outputTypeLabel}</p>
                <div className={styles.modeRow}>
                  {outputTypeOptions.map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={`${styles.modePill} ${coWriterOutputType === value ? styles.modePillActive : ''}`}
                      onClick={() => setCoWriterOutputType(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.routeCard}>
                <label className={styles.fieldLabel} htmlFor="cowriter-goal-input">{coWriterCopy.goalLabel}</label>
                <textarea
                  id="cowriter-goal-input"
                  className={styles.coWriterGoalInput}
                  rows={5}
                  value={coWriterGoal}
                  onChange={(event) => setCoWriterGoal(event.target.value)}
                  placeholder={coWriterCopy.goalPlaceholder}
                  data-testid="mentor-cowriter-goal"
                />
                <div className={styles.coWriterActionRow}>
                  <button
                    type="button"
                    className={styles.sidebarAction}
                    onClick={() => {
                      void generateCoWriterDraft();
                    }}
                    disabled={!hasCoWriterSourceContext || pendingAction === 'cowriter-generate' || pendingAction === 'cowriter-polish' || isBusy}
                    data-testid="mentor-cowriter-generate"
                  >
                    <span>{pendingAction === 'cowriter-generate' ? coWriterCopy.generating : coWriterCopy.generate}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ghostAction}
                    onClick={() => {
                      void polishCoWriterDraft();
                    }}
                    disabled={!coWriterDraft.trim() || pendingAction === 'cowriter-generate' || pendingAction === 'cowriter-polish' || isBusy}
                  >
                    <span>{pendingAction === 'cowriter-polish' ? coWriterCopy.polishing : coWriterCopy.polish}</span>
                  </button>
                </div>
                {!coWriterContextDigest.trim() ? (
                  <p className={styles.helperText}>{coWriterCopy.noContext}</p>
                ) : null}
              </div>

              <div className={styles.routeCard}>
                <p className={styles.sectionKicker}>{coWriterCopy.sourceLabel}</p>
                <div className={styles.coWriterContextBox}>
                  {coWriterContextDigest || coWriterCopy.sourceEmpty}
                </div>
              </div>
            </aside>

            <section className={styles.coWriterEditorCard}>
              <div className={styles.transcriptHeader}>
                <div className={styles.compactHeaderLead}>
                  <p className={styles.sectionKicker}>{coWriterCopy.editorLabel}</p>
                  <h2 className={styles.sessionTitle} style={DISPLAY_SERIF_STYLE}>{coWriterCopy.outputTypes[coWriterOutputType]}</h2>
                </div>
                <button
                  type="button"
                  className={styles.headerActionButton}
                  onClick={() => setCoWriterPreviewMode((previous) => !previous)}
                  disabled={!coWriterDraft.trim()}
                  data-testid="mentor-cowriter-preview-toggle"
                >
                  {coWriterPreviewMode ? coWriterCopy.editDraft : coWriterCopy.preview}
                </button>
              </div>
              <div className={styles.coWriterEditorBody}>
                {coWriterPreviewMode && coWriterDraft.trim() ? (
                  <div className={styles.coWriterPreview} data-testid="mentor-cowriter-preview">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {coWriterDraft}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <textarea
                    className={styles.coWriterEditor}
                    value={coWriterDraft}
                    onChange={(event) => setCoWriterDraft(event.target.value)}
                    placeholder={coWriterDraft ? undefined : coWriterCopy.editorPlaceholder}
                    data-testid="mentor-cowriter-editor"
                  />
                )}
                {!coWriterDraft.trim() ? (
                  <div className={styles.emptyState}>{coWriterCopy.emptyDraft}</div>
                ) : null}
              </div>
            </section>
          </section>
        </div>
      );
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [session?.messages]);

  useEffect(() => {
    activeSessionRef.current = session;
  }, [session]);

  useEffect(() => {
    activeDeskLearnerIdRef.current = activeDeskLearnerId;
  }, [activeDeskLearnerId]);

  useEffect(() => {
    linkedClassroomIdRef.current = linkedClassroomId;
  }, [linkedClassroomId]);

  useEffect(() => {
    let cancelled = false;

    if (!linkedClassroomId) {
      setActiveClassroomSnapshot(null);
      return () => {
        cancelled = true;
      };
    }

    const localSnapshot = loadClassroomSnapshot(linkedClassroomId);
    if (localSnapshot) {
      setActiveClassroomSnapshot(localSnapshot);
      return () => {
        cancelled = true;
      };
    }

    void (async () => {
      const snapshot = await resolveClassroomSnapshot(linkedClassroomId);
      if (!cancelled) {
        setActiveClassroomSnapshot(snapshot);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [linkedClassroomId, resolveClassroomSnapshot]);

  useEffect(() => {
    const currentSessionId = session?.sessionId ?? null;

    if (previousSessionIdRef.current !== currentSessionId) {
      const shouldPreserveKnowledgeState = pendingAction === 'knowledge-ask' && knowledgeQuestion.trim().length > 0;
      const shouldPreserveNavigatorState = pendingAction === 'navigator-ask' && navigatorQuestion.trim().length > 0;
      setInput('');
      clearWorkspaceArtifacts({
        preserveKnowledgeState: shouldPreserveKnowledgeState,
        preserveNavigatorState: shouldPreserveNavigatorState,
      });

      if (!shouldPreserveKnowledgeState) {
        const latestKnowledgeExchange = getLatestKnowledgeExchange(session);
        setKnowledgeQuestion(latestKnowledgeExchange.question);
        setKnowledgeAnswer(latestKnowledgeExchange.answer);
      }

      if (!shouldPreserveNavigatorState) {
        const latestSocraticExchange = getLatestSocraticExchange(session);
        setNavigatorQuestion(latestSocraticExchange.question);
        setNavigatorResponse(latestSocraticExchange.answer);
      }

      previousSessionIdRef.current = currentSessionId;
    }
  }, [clearWorkspaceArtifacts, knowledgeQuestion, navigatorQuestion, pendingAction, session]);

  useEffect(() => {
    const querySessionId = searchParams.get('sessionId')?.trim() || '';
    const queryLearnerId = searchParams.get('learnerId')?.trim() || '';
    const queryLinkedClassroomId = searchParams.get('linkedClassroomId')?.trim()
      || searchParams.get('classroomId')?.trim()
      || '';
    const queryCapability = searchParams.get('capability')?.trim() || '';
    const savedLearnerId = localStorage.getItem('tutor-learner-id')?.trim() || '';
    const hasClassroomOnlyTarget = Boolean(queryLinkedClassroomId && !queryLearnerId && !querySessionId);
    const initialLearnerId = queryLearnerId || (querySessionId || queryLinkedClassroomId ? '' : savedLearnerId);

    setLinkedClassroomId(queryLinkedClassroomId);

    if (initialLearnerId) {
      setLearnerId(initialLearnerId);
      setResolvedLearnerId(initialLearnerId);
      setStandaloneMode(false);
    } else if (hasClassroomOnlyTarget) {
      setLearnerId('');
      setResolvedLearnerId('');
      setStandaloneMode(false);
      setSession(null);
      setSessions([]);
      setError(null);
      activeSessionRef.current = null;
      previousSessionIdRef.current = null;
      clearWorkspaceArtifacts();
    }

    if (queryCapability) {
      setWorkspaceView(getWorkspaceViewFromCapability(queryCapability));
    }
  }, [clearWorkspaceArtifacts, searchParams]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const queryPrompt = searchParams.get('prompt')?.trim() || '';
    const queryScenario = searchParams.get('scenario')?.trim() || '';
    const querySource = searchParams.get('source')?.trim() || '';
    const storageRaw = window.localStorage.getItem(EXPLORE_FINGERPRINT_STORAGE_KEY);
    let storagePrompt = '';

    if (storageRaw) {
      try {
        const parsed = JSON.parse(storageRaw) as Partial<ExploreFingerprintSummary>;
        if (
          typeof parsed.scenarioId === 'string'
          && typeof parsed.scenarioTopic === 'string'
          && Array.isArray(parsed.blindspots)
          && typeof parsed.mentorPrompt === 'string'
        ) {
          setExploreFingerprint({
            scenarioId: parsed.scenarioId,
            scenarioTopic: parsed.scenarioTopic,
            blindspots: parsed.blindspots.filter(isConflictTag),
            mentorPrompt: parsed.mentorPrompt,
            linkedClassroomId: typeof parsed.linkedClassroomId === 'string' ? parsed.linkedClassroomId : null,
            classroomStatus: parsed.classroomStatus,
            healingStatus: parsed.healingStatus ?? deriveExploreHealingStatus(parsed.classroomStatus),
          });
        }

        if ((!queryScenario || parsed.scenarioId === queryScenario) && typeof parsed.mentorPrompt === 'string') {
          storagePrompt = parsed.mentorPrompt.trim();
        }
      } catch {
        window.localStorage.removeItem(EXPLORE_FINGERPRINT_STORAGE_KEY);
      }
    }

    const nextPrompt = queryPrompt || storagePrompt;
    if (!nextPrompt || consumedExplorePromptRef.current === nextPrompt) return;
    if (querySource !== 'explore' && !queryPrompt) return;
    if (session?.messages?.length || input.trim()) return;

    prefillChatPrompt(nextPrompt);
    consumedExplorePromptRef.current = nextPrompt;
  }, [input, prefillChatPrompt, searchParams, session?.messages]);

  const loadSessionById = useCallback(async (sessionId: string) => {
    const res = await fetch(`/api/tutor?sessionId=${encodeURIComponent(sessionId)}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || runtimeCopy.failedToLoadSession);
    }
    return normalizeTutorSession(data.session as TutorSession);
  }, [runtimeCopy.failedToLoadSession]);

  const syncSessionContext = useCallback((nextSession: TutorSession, options?: {
    preserveKnowledgeState?: boolean;
    preserveNavigatorState?: boolean;
  }) => {
    if (isStandaloneLearnerId(nextSession.learnerId) && !nextSession.linkedClassroomId) {
      setStandaloneMode(true);
      setLearnerId('');
      setResolvedLearnerId('');
      setLinkedClassroomId('');
      setActiveClassroomSnapshot(null);
      if (!options?.preserveKnowledgeState && !options?.preserveNavigatorState) {
        setWorkspaceView('chat');
      }
      clearWorkspaceArtifacts({
        preserveKnowledgeState: options?.preserveKnowledgeState,
        preserveNavigatorState: options?.preserveNavigatorState,
      });
      return;
    }

    setStandaloneMode(false);
    localStorage.setItem('tutor-learner-id', nextSession.learnerId);
    setLearnerId(nextSession.learnerId);
    setResolvedLearnerId(nextSession.learnerId);
    setLinkedClassroomId(nextSession.linkedClassroomId || '');
    setActiveClassroomSnapshot((current) => (
      current && current.id === nextSession.linkedClassroomId ? current : null
    ));
  }, [clearWorkspaceArtifacts]);

  const resolveLinkedClassroomSnapshot = useCallback(async (sessionOverride?: TutorSession | null) => {
    const classroomId = sessionOverride?.linkedClassroomId || linkedClassroomId;
    if (!classroomId) {
      return null;
    }

    const snapshot = (activeClassroomSnapshot?.id === classroomId ? activeClassroomSnapshot : null)
      || loadClassroomSnapshot(classroomId)
      || await resolveClassroomSnapshot(classroomId);

    if (snapshot) {
      setActiveClassroomSnapshot(snapshot);
    }

    return snapshot;
  }, [activeClassroomSnapshot, linkedClassroomId, resolveClassroomSnapshot]);

  const loadSessions = useCallback(async (nextLearnerId: string) => {
    const requestId = loadSessionsRequestIdRef.current + 1;
    loadSessionsRequestIdRef.current = requestId;
    const trimmedLearnerId = nextLearnerId.trim();
    if (!trimmedLearnerId) {
      setSessions([]);
      setSession(null);
      return;
    }

    const querySessionId = searchParams.get('sessionId')?.trim() || '';
    const queryLearnerId = searchParams.get('learnerId')?.trim() || '';
    const linkedSessionId = consumedQuerySessionIdRef.current === querySessionId ? '' : querySessionId;
    const shouldAutoCreateLinkedSession = Boolean(
      linkedClassroomId
      && !querySessionId
      && (!queryLearnerId || queryLearnerId === trimmedLearnerId),
    );

    setPendingAction('bootstrap');

    setError(null);
    try {
      const res = await fetch(`/api/tutor?learnerId=${encodeURIComponent(trimmedLearnerId)}`);
      const data = await res.json();
      if (loadSessionsRequestIdRef.current !== requestId) return;
      if (!res.ok) {
        throw new Error(data.error || runtimeCopy.failedToLoadSessions);
      }

      const nextSessions = ((data.sessions || []) as TutorSession[]).map(normalizeTutorSession);
      setSessions(nextSessions);

      if (linkedSessionId) {
        const matchedById = nextSessions.find((item) => item.sessionId === linkedSessionId);
        if (matchedById) {
          consumedQuerySessionIdRef.current = linkedSessionId;
          syncSessionContext(matchedById);
          setSession(matchedById);
          return;
        }

        const loadedSession = await loadSessionById(linkedSessionId);
        if (loadSessionsRequestIdRef.current !== requestId) return;
        consumedQuerySessionIdRef.current = linkedSessionId;
        syncSessionContext(loadedSession);
        setSession(loadedSession);
        setSessions((prev) => {
          const rest = prev.filter((item) => item.sessionId !== loadedSession.sessionId);
          return [loadedSession, ...rest];
        });
        return;
      }

      if (linkedClassroomId) {
        const currentSession = activeSessionRef.current;
        const currentClassroomSession = currentSession
          && currentSession.learnerId === trimmedLearnerId
          && currentSession.linkedClassroomId === linkedClassroomId
          ? nextSessions.find((item) => item.sessionId === currentSession.sessionId) || currentSession
          : null;

        if (currentClassroomSession) {
          syncSessionContext(currentClassroomSession);
          setSession(currentClassroomSession);
          return;
        }

        const matchedByClassroom = nextSessions.find((item) => item.linkedClassroomId === linkedClassroomId);
        if (matchedByClassroom) {
          syncSessionContext(matchedByClassroom);
          setSession(matchedByClassroom);
          return;
        }

        if (!shouldAutoCreateLinkedSession) {
          setSession((current) => (current?.learnerId === trimmedLearnerId ? current : null));
          return;
        }

        const classroomSnapshot = activeClassroomSnapshot
          || loadClassroomSnapshot(linkedClassroomId)
          || await resolveClassroomSnapshot(linkedClassroomId);

        if (loadSessionsRequestIdRef.current !== requestId) return;
        if (classroomSnapshot) {
          setActiveClassroomSnapshot(classroomSnapshot);
        }

        const createRes = await fetch('/api/tutor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create-session',
            learnerId: trimmedLearnerId,
            linkedClassroomId,
            knowledgeBaseId: linkedClassroomId,
            uiLanguage: language,
            initialCapabilities: [normalizedCapability],
            initialMessages: buildClassroomSeedMessages(classroomSnapshot),
          }),
        });
        const createData = await createRes.json();
        if (loadSessionsRequestIdRef.current !== requestId) return;
        if (!createRes.ok) {
          throw new Error(createData.error || runtimeCopy.failedToCreateSession);
        }

        const createdSession = normalizeTutorSession(createData.session as TutorSession);
        syncSessionContext(createdSession);
        setSession(createdSession);
        setSessions((prev) => [createdSession, ...prev.filter((item) => item.sessionId !== createdSession.sessionId)]);
        return;
      }

      setSession((current) => {
        if (!current || current.learnerId !== trimmedLearnerId) {
          return null;
        }

        return nextSessions.find((item) => item.sessionId === current.sessionId) || current;
      });
    } catch (err) {
      if (loadSessionsRequestIdRef.current !== requestId) return;
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      if (loadSessionsRequestIdRef.current !== requestId) return;
      setPendingAction(null);
    }
  }, [activeClassroomSnapshot, buildClassroomSeedMessages, language, linkedClassroomId, loadSessionById, normalizedCapability, resolveClassroomSnapshot, runtimeCopy.failedToCreateSession, runtimeCopy.failedToLoadSessions, runtimeCopy.unknownError, searchParams, syncSessionContext]);

  useEffect(() => {
    if (!resolvedLearnerId) return;
    void loadSessions(resolvedLearnerId);
  }, [loadSessions, resolvedLearnerId]);

  useEffect(() => {
    refreshRecentClassroomSuggestions();
  }, [refreshRecentClassroomSuggestions, session?.sessionId, sessions]);

  const applyDeskTarget = useCallback((nextTarget: string) => {
    const trimmedTarget = nextTarget.trim();
    setLearnerId(trimmedTarget);
    setShowRecentClassroomSuggestions(false);

    if (!trimmedTarget) {
      resetEpochRef.current += 1;
      setStandaloneMode(false);
      setLinkedClassroomId('');
      setActiveClassroomSnapshot(null);
      return;
    }

    const requestId = targetResolutionRequestIdRef.current + 1;
    targetResolutionRequestIdRef.current = requestId;

    void (async () => {
      const classroom = await resolveClassroomSnapshot(trimmedTarget);
      if (targetResolutionRequestIdRef.current !== requestId) {
        return;
      }

      const nextClassroomId = classroom?.id || '';
      resetEpochRef.current += 1;
      setStandaloneMode(false);
      setLinkedClassroomId(nextClassroomId);
      setActiveClassroomSnapshot(classroom);

      if (classroom?.id === trimmedTarget) {
        setSession(null);
        setSessions([]);
        clearWorkspaceArtifacts();
        setError(null);
        activeSessionRef.current = null;
        previousSessionIdRef.current = null;
        setResolvedLearnerId('');
        return;
      }

      localStorage.setItem('tutor-learner-id', trimmedTarget);

      if (resolvedLearnerId === trimmedTarget && linkedClassroomId === nextClassroomId) {
        setError(null);
        return;
      }

      setSession(null);
      setSessions([]);
      clearWorkspaceArtifacts();
      setError(null);
      activeSessionRef.current = null;
      previousSessionIdRef.current = null;
      setResolvedLearnerId(trimmedTarget);
    })();
  }, [clearWorkspaceArtifacts, linkedClassroomId, resolveClassroomSnapshot, resolvedLearnerId]);

  const selectRecentClassroom = useCallback((suggestion: RecentClassroomSuggestion) => {
    const nextLearnerId = suggestion.learnerId.trim();
    const nextClassroomId = suggestion.classroomId.trim();
    setLearnerId(nextLearnerId || nextClassroomId);
    setShowRecentClassroomSuggestions(false);

    void (async () => {
      const snapshot = await resolveClassroomSnapshot(nextClassroomId);

      setStandaloneMode(false);
      setLinkedClassroomId(nextClassroomId);
      setActiveClassroomSnapshot(snapshot);

      if (!nextLearnerId) {
        resetEpochRef.current += 1;
        setSession(null);
        setSessions([]);
        clearWorkspaceArtifacts();
        setError(null);
        activeSessionRef.current = null;
        previousSessionIdRef.current = null;
        setResolvedLearnerId('');
        return;
      }

      localStorage.setItem('tutor-learner-id', nextLearnerId);

      if (resolvedLearnerId === nextLearnerId && linkedClassroomId === nextClassroomId) {
        void loadSessions(nextLearnerId);
        return;
      }

      resetEpochRef.current += 1;
      setSession(null);
      setSessions([]);
      clearWorkspaceArtifacts();
      setError(null);
      activeSessionRef.current = null;
      previousSessionIdRef.current = null;
      setResolvedLearnerId(nextLearnerId);
    })();
  }, [clearWorkspaceArtifacts, linkedClassroomId, loadSessions, resolveClassroomSnapshot, resolvedLearnerId]);

  const handleSetLearnerId = () => {
    if (!normalizedLearnerId) return;
    applyDeskTarget(normalizedLearnerId);
  };

  const createSession = useCallback(async (options?: {
    keepPendingAction?: boolean;
    preserveKnowledgeState?: boolean;
    preserveAssessmentState?: boolean;
    preserveNavigatorState?: boolean;
  }): Promise<TutorSession | null> => {
    if (!activeDeskLearnerId && !standaloneMode) return null;
    const resetEpoch = resetEpochRef.current;
    const classroomSnapshot = await resolveLinkedClassroomSnapshot();
    const learnerForSession = activeDeskLearnerId || buildStandaloneLearnerId();

    if (!standaloneMode && activeDeskLearnerId) {
      localStorage.setItem('tutor-learner-id', activeDeskLearnerId);
    }
    if (!options?.keepPendingAction) {
      setPendingAction('create');
    }
    setError(null);
    clearWorkspaceArtifacts({
      preserveKnowledgeState: options?.preserveKnowledgeState,
      preserveAssessmentState: options?.preserveAssessmentState,
      preserveNavigatorState: options?.preserveNavigatorState,
    });
    try {
      const res = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-session',
          learnerId: learnerForSession,
          linkedClassroomId: linkedClassroomId || undefined,
          knowledgeBaseId: linkedClassroomId || undefined,
          uiLanguage: language,
          initialCapabilities: [normalizedCapability],
          initialMessages: buildClassroomSeedMessages(classroomSnapshot),
        }),
      });
      const data = await res.json();
      if (resetEpochRef.current !== resetEpoch) return null;
      if (!res.ok) throw new Error(data.error || runtimeCopy.failedToCreateSession);
      const nextSession = normalizeTutorSession(data.session as TutorSession);
      syncSessionContext(nextSession, {
        preserveKnowledgeState: options?.preserveKnowledgeState,
        preserveNavigatorState: options?.preserveNavigatorState,
      });
      setSession(nextSession);
      setSessions((prev) => [nextSession, ...prev.filter((item) => item.sessionId !== nextSession.sessionId)]);
      return nextSession;
    } catch (err) {
      if (resetEpochRef.current !== resetEpoch) return null;
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
      return null;
    } finally {
      if (resetEpochRef.current !== resetEpoch) return null;
      if (!options?.keepPendingAction) {
        setPendingAction(null);
      }
    }
  }, [activeDeskLearnerId, buildClassroomSeedMessages, clearWorkspaceArtifacts, language, linkedClassroomId, normalizedCapability, resolveLinkedClassroomSnapshot, runtimeCopy.failedToCreateSession, runtimeCopy.unknownError, standaloneMode, syncSessionContext]);

  const openSession = useCallback(async (sessionId: string) => {
    const requestId = openSessionRequestIdRef.current + 1;
    openSessionRequestIdRef.current = requestId;
    setPendingAction('bootstrap');
    setError(null);
    try {
      const nextSession = await loadSessionById(sessionId);
      if (openSessionRequestIdRef.current !== requestId) return;

      const querySessionId = searchParams.get('sessionId')?.trim() || '';
      if (querySessionId && querySessionId === sessionId) {
        consumedQuerySessionIdRef.current = querySessionId;
      }

      syncSessionContext(nextSession);
      setSession(nextSession);
      setSessions((prev) => {
        const rest = prev.filter((item) => item.sessionId !== nextSession.sessionId);
        return [nextSession, ...rest];
      });

      const latestKnowledgeExchange = getLatestKnowledgeExchange(nextSession);
      setKnowledgeQuestion(latestKnowledgeExchange.question);
      setKnowledgeAnswer(latestKnowledgeExchange.answer);
      const latestSocraticExchange = getLatestSocraticExchange(nextSession);
      setNavigatorQuestion(latestSocraticExchange.question);
      setNavigatorResponse(latestSocraticExchange.answer);
      setKnowledgeSourcesSearch('');
      setKnowledgeSourcesCollapsed(false);
      setKnowledgeScenesSearch('');
      setKnowledgeTranscriptSearch('');
      setKnowledgeScenesCollapsed(false);
      setKnowledgeTranscriptCollapsed(false);
    } catch (err) {
      if (openSessionRequestIdRef.current !== requestId) return;
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      if (openSessionRequestIdRef.current !== requestId) return;
      setPendingAction(null);
    }
  }, [loadSessionById, runtimeCopy.unknownError, searchParams, syncSessionContext]);

  const handleOpenSessionFromMenu = useCallback((sessionId: string) => {
    switchWorkspaceView('chat');
    void openSession(sessionId);
  }, [openSession, switchWorkspaceView]);

  useEffect(() => {
    if (!assessmentStorageKey) {
      setDiagnosisSummary(null);
      setQuizScore(null);
      setLearningInsights(null);
      return;
    }

    try {
      const savedState = localStorage.getItem(assessmentStorageKey)
        || (assessmentStorageKey !== learnerAssessmentStorageKey ? localStorage.getItem(learnerAssessmentStorageKey) : null);
      if (!savedState) {
        setDiagnosisSummary(null);
        setQuizScore(null);
        setLearningInsights(null);
        return;
      }

      const parsed = JSON.parse(savedState) as {
        diagnosisSummary?: DiagnosisSummaryState | null;
        quizScore?: ReviewQuizScore | null;
        learningInsights?: LearningInsightsState | null;
      };
      const scopedLearningInsights = parsed.learningInsights && matchesLearningInsightsTarget(
        parsed.learningInsights.target,
        activeDeskLearnerId,
        linkedClassroomId || '',
      )
        ? parsed.learningInsights
        : null;

      setDiagnosisSummary(parsed.diagnosisSummary ?? null);
      setQuizScore(parsed.quizScore ?? null);
      setLearningInsights(scopedLearningInsights);

      if (assessmentStorageKey !== learnerAssessmentStorageKey && localStorage.getItem(learnerAssessmentStorageKey)) {
        localStorage.setItem(assessmentStorageKey, savedState);
        localStorage.removeItem(learnerAssessmentStorageKey);
      }
    } catch {
      localStorage.removeItem(assessmentStorageKey);
      if (assessmentStorageKey !== learnerAssessmentStorageKey) {
        localStorage.removeItem(learnerAssessmentStorageKey);
      }
      setDiagnosisSummary(null);
      setQuizScore(null);
      setLearningInsights(null);
    }
  }, [activeDeskLearnerId, assessmentStorageKey, learnerAssessmentStorageKey, linkedClassroomId]);

  useEffect(() => {
    if (!assessmentStorageKey) {
      return;
    }

    const scopedLearningInsights = learningInsights && matchesLearningInsightsTarget(
      learningInsights.target,
      activeDeskLearnerId,
      linkedClassroomId || '',
    )
      ? learningInsights
      : null;

    if (!diagnosisSummary && !quizScore && !scopedLearningInsights) {
      localStorage.removeItem(assessmentStorageKey);
      if (assessmentStorageKey !== learnerAssessmentStorageKey) {
        localStorage.removeItem(learnerAssessmentStorageKey);
      }
      return;
    }

    const serializedState = JSON.stringify({
      diagnosisSummary,
      quizScore,
      learningInsights: scopedLearningInsights,
    });

    localStorage.setItem(assessmentStorageKey, serializedState);
    if (assessmentStorageKey !== learnerAssessmentStorageKey) {
      localStorage.removeItem(learnerAssessmentStorageKey);
    }
  }, [activeDeskLearnerId, assessmentStorageKey, diagnosisSummary, learnerAssessmentStorageKey, learningInsights, linkedClassroomId, quizScore]);

  useEffect(() => {
    if (!workspaceStorageKey) {
      setWorkspaceStorageLoadedKey('');
      setNavigatorQuestion('');
      setNavigatorResponse('');
      setNavigatorScenario('');
      setNavigatorGoal('');
      setNavigatorRoles('');
      setNavigatorArtifacts(null);
      setCoWriterDraft('');
      setCoWriterGoal('');
      setCoWriterOutputType(DEFAULT_COWRITER_OUTPUT_TYPE);
      setCoWriterPreviewMode(false);
      setWorkspaceStorageLoadedKey(workspaceStorageKey);
      return;
    }

    try {
      const savedState = localStorage.getItem(workspaceStorageKey)
        || (workspaceStorageKey !== learnerWorkspaceStorageKey ? localStorage.getItem(learnerWorkspaceStorageKey) : null);
      if (!savedState) {
        setNavigatorQuestion('');
        setNavigatorResponse('');
        setNavigatorScenario('');
        setNavigatorGoal('');
        setNavigatorRoles('');
        setNavigatorArtifacts(null);
        setCoWriterDraft('');
        setCoWriterGoal('');
        setCoWriterOutputType(DEFAULT_COWRITER_OUTPUT_TYPE);
        setCoWriterPreviewMode(false);
        setWorkspaceStorageLoadedKey(workspaceStorageKey);
        return;
      }

      const parsed = JSON.parse(savedState) as {
        navigatorQuestion?: string;
        navigatorResponse?: string;
        navigatorScenario?: string;
        navigatorGoal?: string;
        navigatorRoles?: string;
        navigatorArtifacts?: StudentNavigatorArtifactsState | null;
        coWriterDraft?: string;
        coWriterGoal?: string;
        coWriterOutputType?: CoWriterOutputType;
        coWriterPreviewMode?: boolean;
      };

      setNavigatorQuestion(typeof parsed.navigatorQuestion === 'string' ? parsed.navigatorQuestion : '');
      setNavigatorResponse(typeof parsed.navigatorResponse === 'string' ? parsed.navigatorResponse : '');
      setNavigatorScenario(typeof parsed.navigatorScenario === 'string' ? parsed.navigatorScenario : '');
      setNavigatorGoal(typeof parsed.navigatorGoal === 'string' ? parsed.navigatorGoal : '');
      setNavigatorRoles(typeof parsed.navigatorRoles === 'string' ? parsed.navigatorRoles : '');
      setNavigatorArtifacts(parsed.navigatorArtifacts ?? null);
      setCoWriterDraft(typeof parsed.coWriterDraft === 'string' ? parsed.coWriterDraft : '');
      setCoWriterGoal(typeof parsed.coWriterGoal === 'string' ? parsed.coWriterGoal : '');
      setCoWriterOutputType(parsed.coWriterOutputType ?? DEFAULT_COWRITER_OUTPUT_TYPE);
      setCoWriterPreviewMode(Boolean(parsed.coWriterPreviewMode));

      if (workspaceStorageKey !== learnerWorkspaceStorageKey && localStorage.getItem(learnerWorkspaceStorageKey)) {
        localStorage.setItem(workspaceStorageKey, savedState);
      }
      setWorkspaceStorageLoadedKey(workspaceStorageKey);
    } catch {
      localStorage.removeItem(workspaceStorageKey);
      if (workspaceStorageKey !== learnerWorkspaceStorageKey) {
        localStorage.removeItem(learnerWorkspaceStorageKey);
      }
      setNavigatorQuestion('');
      setNavigatorResponse('');
      setNavigatorScenario('');
      setNavigatorGoal('');
      setNavigatorRoles('');
      setNavigatorArtifacts(null);
      setCoWriterDraft('');
      setCoWriterGoal('');
      setCoWriterOutputType(DEFAULT_COWRITER_OUTPUT_TYPE);
      setCoWriterPreviewMode(false);
      setWorkspaceStorageLoadedKey(workspaceStorageKey);
    }
  }, [learnerWorkspaceStorageKey, workspaceStorageKey]);

  useEffect(() => {
    if (!workspaceStorageKey) {
      return;
    }

    if (workspaceStorageLoadedKey !== workspaceStorageKey) {
      return;
    }

    const hasWorkspaceState = Boolean(
      navigatorQuestion.trim()
      || navigatorResponse.trim()
      || navigatorScenario.trim()
      || navigatorGoal.trim()
      || navigatorRoles.trim()
      || navigatorArtifacts
      || coWriterDraft.trim()
      || coWriterGoal.trim()
      || coWriterPreviewMode
      || coWriterOutputType !== DEFAULT_COWRITER_OUTPUT_TYPE,
    );

    if (!hasWorkspaceState) {
      localStorage.removeItem(workspaceStorageKey);
      if (learnerWorkspaceStorageKey) {
        localStorage.removeItem(learnerWorkspaceStorageKey);
      }
      return;
    }

    const serializedState = JSON.stringify({
      navigatorQuestion,
      navigatorResponse,
      navigatorScenario,
      navigatorGoal,
      navigatorRoles,
      navigatorArtifacts,
      coWriterDraft,
      coWriterGoal,
      coWriterOutputType,
      coWriterPreviewMode,
    });

    localStorage.setItem(workspaceStorageKey, serializedState);
    if (learnerWorkspaceStorageKey && workspaceStorageKey !== learnerWorkspaceStorageKey) {
      localStorage.setItem(learnerWorkspaceStorageKey, serializedState);
    }
  }, [
    coWriterDraft,
    coWriterGoal,
    coWriterOutputType,
    coWriterPreviewMode,
    learnerWorkspaceStorageKey,
    navigatorArtifacts,
    navigatorGoal,
    navigatorQuestion,
    navigatorResponse,
    navigatorRoles,
    navigatorScenario,
    workspaceStorageLoadedKey,
    workspaceStorageKey,
  ]);

  useEffect(() => {
    const querySessionId = searchParams.get('sessionId')?.trim() || '';
    const queryLearnerId = searchParams.get('learnerId')?.trim() || '';
    const queryLinkedClassroomId = searchParams.get('linkedClassroomId')?.trim()
      || searchParams.get('classroomId')?.trim()
      || '';

    if (!querySessionId) return;
    if (queryLearnerId || queryLinkedClassroomId) return;
    if (session?.sessionId === querySessionId) {
      consumedQuerySessionIdRef.current = querySessionId;
      return;
    }
    if (consumedQuerySessionIdRef.current === querySessionId) return;

    void openSession(querySessionId);
  }, [openSession, searchParams, session?.sessionId]);

  const sendMessage = useCallback(async () => {
    if (!input.trim() || (!activeDeskLearnerId && !standaloneMode && !session)) return;
    const resetEpoch = resetEpochRef.current;
    const nextInput = input.trim();
    let activeSession = session;

    if (!activeSession) {
      const createdSession = await createSession({ preserveAssessmentState: true });
      if (resetEpochRef.current !== resetEpoch) return;
      if (!createdSession) {
        return;
      }
      activeSession = createdSession;
    }

    setPendingAction('send');
    setError(null);
  clearWorkspaceArtifacts({ preserveAssessmentState: true });

    const userMessage: TutorMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      text: nextInput,
      timestamp: Date.now(),
    };
    setSession((prev) =>
      prev ? { ...prev, messages: [...prev.messages, userMessage] } : prev,
    );
    setInput('');

    try {
      const classroomSnapshotForRequest = await resolveLinkedClassroomSnapshot(activeSession);

      const res = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send-message',
          sessionId: activeSession.sessionId,
          message: nextInput,
          capability: normalizedCapability,
          classroomContext: activeSession.linkedClassroomId && classroomSnapshotForRequest ? {
            classroomId: activeSession.linkedClassroomId,
            classroomTitle: classroomSnapshotForRequest.title,
            subject: classroomSnapshotForRequest.subject,
            updatedAt: classroomSnapshotForRequest.updatedAt,
            agents: classroomSnapshotForRequest.agents,
            history: classroomSnapshotForRequest.interaction?.transcript || [],
          } : undefined,
        }),
      });
      const data = await res.json();
      if (resetEpochRef.current !== resetEpoch) return;
      if (!res.ok) throw new Error(data.error || runtimeCopy.failedToGetReply);

      const replyMessages = Array.isArray(data.messages)
        ? (data.messages as TutorMessage[]).map((message) => ({
            ...message,
            timestamp: typeof message.timestamp === 'number' ? message.timestamp : Date.now(),
          }))
        : (() => {
            const replyText = typeof data.reply === 'string' ? data.reply.trim() : '';
            return replyText
              ? [{
                  id: `temp-reply-${Date.now()}`,
                  role: 'tutor' as const,
                  text: replyText,
                  timestamp: Date.now(),
                    metadata: {
                      capability: normalizedCapability,
                      speaker: 'Mentor Pal',
                    },
                }]
              : [];
          })();

      if (replyMessages.length > 0) {
        setSession((prev) => (
          prev?.sessionId === activeSession.sessionId
            ? {
                ...prev,
                messages: [...prev.messages, ...replyMessages],
                updatedAt: replyMessages[replyMessages.length - 1]?.timestamp || prev.updatedAt,
              }
            : prev
        ));
        setSessions((prev) => prev.map((item) => (
          item.sessionId === activeSession.sessionId
            ? {
                ...item,
                messages: [...item.messages, ...replyMessages],
                updatedAt: replyMessages[replyMessages.length - 1]?.timestamp || item.updatedAt,
              }
            : item
        )));
      }

      try {
        const canonicalSession = await loadSessionById(activeSession.sessionId);
        if (resetEpochRef.current !== resetEpoch) return;
        setSession((prev) => (
          prev?.sessionId === canonicalSession.sessionId ? canonicalSession : prev
        ));
        setSessions((prev) => {
          const rest = prev.filter((item) => item.sessionId !== canonicalSession.sessionId);
          return [canonicalSession, ...rest];
        });
      } catch {
        setError(
          replyMessages.length > 0
            ? runtimeCopy.tempReplySyncWarning
            : runtimeCopy.tempRefreshWarning,
        );
      }
    } catch (err) {
      if (resetEpochRef.current !== resetEpoch) return;
      setSession((prev) =>
        prev
          ? {
              ...prev,
              messages: prev.messages.filter((message) => message.id !== userMessage.id),
            }
          : prev,
      );
      setInput(nextInput);
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      if (resetEpochRef.current !== resetEpoch) return;
      setPendingAction(null);
    }
  }, [activeDeskLearnerId, clearWorkspaceArtifacts, createSession, input, loadSessionById, normalizedCapability, resolveLinkedClassroomSnapshot, runtimeCopy.failedToGetReply, runtimeCopy.tempRefreshWarning, runtimeCopy.tempReplySyncWarning, runtimeCopy.unknownError, session, standaloneMode]);

  const handleGenerateLearningInsights = useCallback(async () => {
    let learnerForAction = actionableLearnerId;
    let activeSession = activeSessionRef.current || session;

    if (!learnerForAction && (standaloneMode || isStandaloneSession(activeSession))) {
      if (!activeSession) {
        const createdSession = await createSession();
        if (!createdSession) {
          return;
        }
        activeSession = createdSession;
      }

      learnerForAction = activeSession?.learnerId || '';
    }

    if (!learnerForAction) {
      setError(guidedLearningCopy.noTarget);
      return;
    }

    setPendingAction('learning-insights');
    setError(null);

    const requestId = learningInsightsRequestIdRef.current + 1;
    learningInsightsRequestIdRef.current = requestId;
    const requestEpoch = resetEpochRef.current;

    try {
      const classroomSnapshotForInsights = await resolveLinkedClassroomSnapshot(activeSession);
      const requestSessionId = activeSession?.sessionId || null;
      const requestClassroomId = classroomSnapshotForInsights?.id || linkedClassroomId || null;
      const learningInsightsPayload = {
        action: 'generate-learning-insights' as const,
        learnerId: learnerForAction,
        uiLanguage: language,
        ...(requestSessionId ? { sessionId: requestSessionId } : {}),
        ...(
          linkedClassroomId || classroomSnapshotForInsights || classroomScenes.length > 0 || classroomTranscript.length > 0
            ? {
                classroomContext: {
                  classroomId: requestClassroomId || undefined,
                  classroomTitle: classroomSnapshotForInsights?.title,
                  subject: classroomSnapshotForInsights?.subject,
                  scenes: classroomSnapshotForInsights?.scenes?.slice(0, 4).map((scene) => ({
                    title: scene.title,
                    summary: scene.summary,
                  })) || classroomScenes.slice(0, 4).map((scene) => ({ title: scene.title, summary: scene.summary })),
                  sources: classroomSnapshotForInsights?.sources?.slice(0, 4).map((source) => ({
                    title: source.title,
                    kind: source.kind,
                  })) || classroomSources.slice(0, 4).map((source) => ({ title: source.title, kind: source.kind })),
                  transcript: classroomSnapshotForInsights?.interaction?.transcript?.slice(-4).map((turn) => ({
                    speaker: turn.speaker,
                    role: turn.role,
                    text: turn.text,
                  })) || classroomTranscript.slice(-4).map((turn) => ({
                    speaker: turn.speaker,
                    role: turn.role,
                    text: turn.text,
                  })),
                  agents: classroomSnapshotForInsights?.agents.map((agent) => ({ name: agent.name, role: agent.role })),
                },
              }
            : {}
        ),
        ...(diagnosisSummary ? { diagnosisSummary } : {}),
        ...(quizScore ? { quizScore } : {}),
      };

      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(learningInsightsPayload),
      });
      const payload = await response.json();
      if (learningInsightsRequestIdRef.current !== requestId || resetEpochRef.current !== requestEpoch) {
        return;
      }
      if (!response.ok) {
        throw new Error(payload.error || runtimeCopy.unknownError);
      }

      const currentSessionId = activeSessionRef.current?.sessionId || null;
      const currentLearnerId = activeSessionRef.current?.learnerId || activeDeskLearnerIdRef.current || linkedClassroomIdRef.current || '';
      const currentClassroomId = activeSessionRef.current?.linkedClassroomId || linkedClassroomIdRef.current || null;

      if (
        currentLearnerId !== learnerForAction
        || currentSessionId !== requestSessionId
        || currentClassroomId !== requestClassroomId
      ) {
        return;
      }

      setLearningInsights({
        ...(payload.insights as LearningInsightsState),
        target: {
          learnerId: learnerForAction,
          classroomId: requestClassroomId,
          sessionId: requestSessionId,
        },
      });
    } catch (err) {
      if (learningInsightsRequestIdRef.current !== requestId || resetEpochRef.current !== requestEpoch) {
        return;
      }
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      if (learningInsightsRequestIdRef.current !== requestId || resetEpochRef.current !== requestEpoch) {
        return;
      }
      setPendingAction(null);
    }
  }, [actionableLearnerId, classroomScenes, classroomSources, classroomTranscript, createSession, diagnosisSummary, guidedLearningCopy.noTarget, language, linkedClassroomId, quizScore, resolveLinkedClassroomSnapshot, runtimeCopy.unknownError, session, standaloneMode]);

  const handleGenerateQuiz = useCallback(async (conceptOverride?: string) => {
    let learnerForAction = actionableLearnerId;
    let activeSession = activeSessionRef.current || session;

    if (!learnerForAction && (standaloneMode || isStandaloneSession(activeSession))) {
      if (!activeSession) {
        const createdSession = await createSession();
        if (!createdSession) {
          return;
        }
        activeSession = createdSession;
      }

      learnerForAction = activeSession?.learnerId || '';
    }

    if (!learnerForAction) {
      setError(guidedLearningCopy.noTarget);
      return;
    }

    setPendingAction('quiz');
    setError(null);
    setDiagnosisFeedback(null);
    setLearningInsights(null);
    setQuizScore(null);

    try {
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate-quiz',
          learnerId: learnerForAction,
          concept: conceptOverride || reviewQuiz?.concept || diagnosisSummary?.concept || classroomScenes[0]?.title || activeClassroomSnapshot?.subject,
          questionCount: 5,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || runtimeCopy.failedToGenerateQuiz);
      }

      const nextQuiz = payload.quiz as ReviewQuizState;
      setReviewQuiz(nextQuiz);
      setQuizPreview({
        concept: nextQuiz.concept,
        questions: nextQuiz.questions.map((question) => ({ id: question.id, question: question.question })),
      });
      setQuizAnswers({});
    } catch (err) {
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      setPendingAction(null);
    }
  }, [actionableLearnerId, activeClassroomSnapshot?.subject, classroomScenes, createSession, diagnosisSummary?.concept, guidedLearningCopy.noTarget, reviewQuiz?.concept, runtimeCopy.failedToGenerateQuiz, runtimeCopy.unknownError, session, standaloneMode]);

  const handleQuizAnswerChange = useCallback((questionId: string, answer: string) => {
    setQuizAnswers((previous) => ({
      ...previous,
      [questionId]: answer,
    }));
  }, []);

  const handleScoreQuiz = useCallback(async () => {
    if (!reviewQuiz) {
      return;
    }

    setPendingAction('quiz-score');
    setError(null);
    setLearningInsights(null);

    try {
      const answers = reviewQuiz.questions
        .map((question) => ({
          questionId: question.id,
          answer: quizAnswers[question.id] || '',
        }))
        .filter((entry) => entry.answer);

      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'score-quiz',
          quiz: reviewQuiz,
          answers,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || runtimeCopy.failedToGenerateQuiz);
      }

      setQuizScore(payload.result as ReviewQuizScore);
    } catch (err) {
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      setPendingAction(null);
    }
  }, [quizAnswers, reviewQuiz, runtimeCopy.failedToGenerateQuiz, runtimeCopy.unknownError]);

  const handleStartDiagnosis = useCallback(async (conceptOverride?: string) => {
    let learnerForAction = actionableLearnerId;
    let activeSession = activeSessionRef.current || session;

    if (!learnerForAction && (standaloneMode || isStandaloneSession(activeSession))) {
      if (!activeSession) {
        const createdSession = await createSession();
        if (!createdSession) {
          return;
        }
        activeSession = createdSession;
      }

      learnerForAction = activeSession?.learnerId || '';
    }

    if (!learnerForAction) {
      setError(guidedLearningCopy.noTarget);
      return;
    }

    setPendingAction('diagnosis-start');
    setError(null);
    setDiagnosisFeedback(null);
    setLearningInsights(null);

    try {
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'start-diagnosis',
          learnerId: learnerForAction,
          concept: conceptOverride || reviewQuiz?.concept || classroomScenes[0]?.title || activeClassroomSnapshot?.subject,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || runtimeCopy.unknownError);
      }

      setDiagnosisSession(payload.diagnosis as DiagnosisSessionState);
      setDiagnosisAnswer('');
    } catch (err) {
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      setPendingAction(null);
    }
  }, [actionableLearnerId, activeClassroomSnapshot?.subject, classroomScenes, createSession, guidedLearningCopy.noTarget, reviewQuiz?.concept, runtimeCopy.unknownError, session, standaloneMode]);

  const handleSubmitDiagnosis = useCallback(async (rawAnswer?: string) => {
    if (!diagnosisSession || !currentDiagnosisQuestion) {
      return;
    }

    const nextAnswer = (rawAnswer ?? diagnosisAnswer).trim();
    if (!nextAnswer) {
      return;
    }

    setPendingAction('diagnosis-submit');
    setError(null);
    setLearningInsights(null);

    try {
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit-diagnosis',
          session: diagnosisSession,
          questionId: currentDiagnosisQuestion.id,
          answer: nextAnswer,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || runtimeCopy.unknownError);
      }

      const result = payload.result as DiagnosisFeedbackState;
      setDiagnosisFeedback(result);
      setDiagnosisSummary(payload.summary as DiagnosisSummaryState);
      setDiagnosisAnswer('');
      setDiagnosisSession((previous) => {
        if (!previous) {
          return previous;
        }

        return {
          ...previous,
          currentIndex: result.nextQuestion ? previous.currentIndex + 1 : previous.currentIndex,
          answers: [...previous.answers, { questionId: currentDiagnosisQuestion.id, correct: result.correct }],
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      setPendingAction(null);
    }
  }, [currentDiagnosisQuestion, diagnosisAnswer, diagnosisSession, runtimeCopy.unknownError]);

  const handleRunLearningInsightsAction = useCallback(async (action: LearningInsightsState['recommendedAction']) => {
    if (action.type === 'chat') {
      prefillChatPrompt(action.prompt);
      return;
    }

    if (action.type === 'quiz') {
      await handleGenerateQuiz(action.prompt);
      return;
    }

    openCoWriterPreset('revision-notes', action.prompt);
  }, [handleGenerateQuiz, openCoWriterPreset, prefillChatPrompt]);

  const handleAskNavigator = useCallback(async () => {
    const nextQuestion = navigatorQuestion.trim();
    if (!nextQuestion) {
      return;
    }

    if (!actionableLearnerId && !session && !standaloneMode) {
      setError(guidedLearningCopy.noTarget);
      return;
    }

    setPendingAction('navigator-ask');
    setError(null);

    try {
      let activeSession = activeSessionRef.current || session;
      if (!activeSession) {
        const createdSession = await createSession({
          keepPendingAction: true,
          preserveNavigatorState: true,
        });
        if (!createdSession) {
          return;
        }
        activeSession = createdSession;
      }

      const classroomSnapshot = await resolveLinkedClassroomSnapshot(activeSession);
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send-message',
          sessionId: activeSession.sessionId,
          message: nextQuestion,
          capability: 'socratic-dialogue',
          classroomContext: activeSession.linkedClassroomId && classroomSnapshot ? {
            classroomId: activeSession.linkedClassroomId,
            classroomTitle: classroomSnapshot.title,
            subject: classroomSnapshot.subject,
            updatedAt: classroomSnapshot.updatedAt,
            agents: classroomSnapshot.agents,
            history: classroomSnapshot.interaction?.transcript || [],
          } : undefined,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || runtimeCopy.failedToGetReply);
      }

      const replyText = typeof payload.reply === 'string' ? payload.reply.trim() : '';
      if (replyText) {
        const now = Date.now();
        const optimisticUserMessage: TutorMessage = {
          id: `navigator-user-${now}`,
          role: 'user',
          text: nextQuestion,
          timestamp: now,
          metadata: {
            capability: 'socratic-dialogue',
            speaker: 'Learner',
          },
        };
        const optimisticReplyMessage: TutorMessage = {
          id: `navigator-answer-${now + 1}`,
          role: 'tutor',
          text: replyText,
          timestamp: now + 1,
          metadata: {
            capability: 'socratic-dialogue',
            speaker: 'Mentor Pal',
          },
        };

        setSession((previous) => {
          if (!previous || previous.sessionId !== activeSession.sessionId) {
            return previous;
          }

          return {
            ...previous,
            activeCapabilities: [
              'socratic-dialogue',
              ...previous.activeCapabilities.filter((item) => item !== 'socratic-dialogue'),
            ],
            messages: [...previous.messages, optimisticUserMessage, optimisticReplyMessage],
          };
        });

        setSessions((previous) => previous.map((item) => {
          if (item.sessionId !== activeSession?.sessionId) {
            return item;
          }

          return {
            ...item,
            activeCapabilities: [
              'socratic-dialogue',
              ...item.activeCapabilities.filter((capability) => capability !== 'socratic-dialogue'),
            ],
            messages: [...item.messages, optimisticUserMessage, optimisticReplyMessage],
          };
        }));
      }

      setNavigatorResponse(replyText);

      try {
        const canonicalSession = await loadSessionById(activeSession.sessionId);
        setSession((previous) => (
          previous?.sessionId === canonicalSession.sessionId || !previous ? canonicalSession : previous
        ));
        setSessions((previous) => {
          const rest = previous.filter((item) => item.sessionId !== canonicalSession.sessionId);
          return [canonicalSession, ...rest];
        });
      } catch {
        // Keep the Socratic reply visible even if canonical refresh is delayed.
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      setPendingAction(null);
    }
  }, [actionableLearnerId, createSession, guidedLearningCopy.noTarget, loadSessionById, navigatorQuestion, resolveLinkedClassroomSnapshot, runtimeCopy.failedToGetReply, runtimeCopy.unknownError, session, standaloneMode]);

  const handleGenerateNavigatorArtifacts = useCallback(async () => {
    if (!hasNavigatorWorkspaceContext) {
      setError(navigatorCopy.noContext);
      return;
    }

    setPendingAction('navigator-generate');
    setError(null);

    try {
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate-student-navigator',
          uiLanguage: language,
          contextDigest: navigatorContextDigest,
          learnerGoal: navigatorGoal.trim() || undefined,
          scenarioPrompt: navigatorScenario.trim() || undefined,
          stakeholderRoles: navigatorRoles
            .split(/\n|,|，/)
            .map((role) => role.trim())
            .filter(Boolean),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || runtimeCopy.unknownError);
      }

      setNavigatorArtifacts(payload.artifacts as StudentNavigatorArtifactsState);
    } catch (err) {
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      setPendingAction(null);
    }
  }, [hasNavigatorWorkspaceContext, language, navigatorContextDigest, navigatorCopy.noContext, navigatorGoal, navigatorRoles, navigatorScenario, runtimeCopy.unknownError]);

  const handleAskKnowledge = useCallback(async () => {
    const nextQuestion = knowledgeQuestion.trim();
    if (!nextQuestion) {
      return;
    }

    if (!actionableLearnerId && !session && !standaloneMode) {
      setError(guidedLearningCopy.noTarget);
      return;
    }

    setPendingAction('knowledge-ask');
    setError(null);

    try {
      let activeSession = activeSessionRef.current || session;
      if (!activeSession) {
        const createdSession = await createSession({
          keepPendingAction: true,
          preserveKnowledgeState: true,
        });
        if (!createdSession) {
          return;
        }
        activeSession = createdSession;
      }

      const classroomSnapshot = await resolveLinkedClassroomSnapshot(activeSession);
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send-message',
          sessionId: activeSession.sessionId,
          message: nextQuestion,
          capability: 'deep-research',
          classroomContext: activeSession.linkedClassroomId && classroomSnapshot ? {
            classroomId: activeSession.linkedClassroomId,
            classroomTitle: classroomSnapshot.title,
            subject: classroomSnapshot.subject,
            updatedAt: classroomSnapshot.updatedAt,
            agents: classroomSnapshot.agents,
            history: classroomSnapshot.interaction?.transcript || [],
          } : undefined,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || runtimeCopy.failedToGetReply);
      }

      const replyMessages = Array.isArray(payload.messages)
        ? (payload.messages as TutorMessage[])
        : [];
      const replyText = replyMessages.length > 0
        ? replyMessages.map((message) => message.text).join('\n\n')
        : typeof payload.reply === 'string'
          ? payload.reply
          : '';

      if (replyText) {
        const now = Date.now();
        const optimisticUserMessage: TutorMessage = {
          id: `knowledge-user-${now}`,
          role: 'user',
          text: nextQuestion,
          timestamp: now,
          metadata: {
            capability: 'deep-research',
            speaker: 'Learner',
          },
        };
        const optimisticReplyMessages = replyMessages.length > 0
          ? replyMessages
          : [{
              id: `knowledge-answer-${now + 1}`,
              role: 'tutor' as const,
              text: replyText,
              timestamp: now + 1,
              metadata: {
                capability: 'deep-research',
              },
            }];

        setSession((previous) => {
          if (!previous || previous.sessionId !== activeSession.sessionId) {
            return previous;
          }

          return {
            ...previous,
            activeCapabilities: [
              'deep-research',
              ...previous.activeCapabilities.filter((item) => item !== 'deep-research'),
            ],
            messages: [...previous.messages, optimisticUserMessage, ...optimisticReplyMessages],
          };
        });

        setSessions((previous) => previous.map((item) => {
          if (item.sessionId !== activeSession?.sessionId) {
            return item;
          }

          return {
            ...item,
            activeCapabilities: [
              'deep-research',
              ...item.activeCapabilities.filter((capability) => capability !== 'deep-research'),
            ],
            messages: [...item.messages, optimisticUserMessage, ...optimisticReplyMessages],
          };
        }));
      }

      setKnowledgeAnswer(replyText);

      try {
        const canonicalSession = await loadSessionById(activeSession.sessionId);
        setSession((previous) => (
          previous?.sessionId === canonicalSession.sessionId || !previous ? canonicalSession : previous
        ));
        setSessions((previous) => {
          const rest = previous.filter((item) => item.sessionId !== canonicalSession.sessionId);
          return [canonicalSession, ...rest];
        });
      } catch {
        // Keep the inline knowledge answer even if the canonical session refresh is delayed.
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      setPendingAction(null);
    }
  }, [actionableLearnerId, createSession, guidedLearningCopy.noTarget, knowledgeQuestion, loadSessionById, resolveLinkedClassroomSnapshot, runtimeCopy.failedToGetReply, runtimeCopy.unknownError, session, standaloneMode]);

  useEffect(() => {
    if (workspaceView !== 'cowriter') {
      previousCoWriterOutputTypeRef.current = coWriterOutputType;
      return;
    }

    const outputTypeChanged = previousCoWriterOutputTypeRef.current !== coWriterOutputType;
    const shouldRefreshGoal = !coWriterGoal.trim()
      || coWriterGoal === lastAutoCoWriterGoalRef.current
      || outputTypeChanged;

    if (shouldRefreshGoal) {
      setCoWriterGoal(coWriterSuggestedGoal);
      lastAutoCoWriterGoalRef.current = coWriterSuggestedGoal;
    }

    previousCoWriterOutputTypeRef.current = coWriterOutputType;
  }, [coWriterGoal, coWriterOutputType, coWriterSuggestedGoal, workspaceView]);

  const generateCoWriterDraft = useCallback(async () => {
    const activeSession = activeSessionRef.current || session;
    const classroomSnapshot = await resolveLinkedClassroomSnapshot(activeSession);
    const contextDigest = buildCoWriterContextDigest(classroomSnapshot, activeSession, language);

    if (!contextDigest.trim()) {
      setError(coWriterCopy.noContext);
      return;
    }

    setPendingAction('cowriter-generate');
    setError(null);

    try {
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate-cowriter-draft',
          uiLanguage: language,
          outputType: coWriterOutputType,
          studentGoal: coWriterGoal.trim() || undefined,
          classroomId: classroomSnapshot?.id,
          contextDigest,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || runtimeCopy.unknownError);
      }

      setCoWriterDraft(typeof payload.markdown === 'string' ? payload.markdown : '');
    } catch (err) {
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      setPendingAction(null);
    }
  }, [coWriterCopy.noContext, coWriterGoal, coWriterOutputType, language, resolveLinkedClassroomSnapshot, runtimeCopy.unknownError, session]);

  const polishCoWriterDraft = useCallback(async () => {
    if (!coWriterDraft.trim()) {
      return;
    }

    const activeSession = activeSessionRef.current || session;
    const classroomSnapshot = await resolveLinkedClassroomSnapshot(activeSession);
    const contextDigest = buildCoWriterContextDigest(classroomSnapshot, activeSession, language);

    setPendingAction('cowriter-polish');
    setError(null);

    try {
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'polish-cowriter-draft',
          uiLanguage: language,
          outputType: coWriterOutputType,
          studentGoal: coWriterGoal.trim() || undefined,
          classroomId: classroomSnapshot?.id,
          contextDigest,
          draft: coWriterDraft,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || runtimeCopy.unknownError);
      }

      setCoWriterDraft(typeof payload.markdown === 'string' ? payload.markdown : coWriterDraft);
    } catch (err) {
      setError(err instanceof Error ? err.message : runtimeCopy.unknownError);
    } finally {
      setPendingAction(null);
    }
  }, [coWriterDraft, coWriterGoal, coWriterOutputType, language, resolveLinkedClassroomSnapshot, runtimeCopy.unknownError, session]);

  return (
    <div className={styles.page}>
      <div className={styles.veil} />

      <div className={styles.shell}>
        <aside className={styles.sidebar}>
          <div className={styles.sidebarHeader}>
            <div className={styles.sidebarBrand}>
              <Link href="/" className={styles.sidebarTitleLink}>
                <h2 className={styles.sidebarTitle}>{tutorContent.sidebar.brandTitle}</h2>
              </Link>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleNewChat}
            className={`${styles.sidebarAction} ${styles.hoverHint} ${styles.menuTooltip}`}
            aria-label={`${tutorContent.sidebar.newChatLabel}：${tutorContent.sidebar.newChatNote}`}
            data-tooltip={tutorContent.sidebar.newChatNote}
            data-testid="mentor-new-chat"
          >
            <Plus size={16} />
            <span>{tutorContent.sidebar.newChatLabel}</span>
          </button>

          <section ref={targetPanelRef} className={styles.sidebarTargetPanel} aria-label={tutorContent.landing.learnerIdLabel}>
            <p className={styles.sectionKicker}>{tutorContent.sidebar.positioningTitle}</p>
            <label htmlFor="mentor-sidebar-target" className={styles.fieldLabel}>
              {tutorContent.landing.learnerIdLabel}
            </label>
            <div className={styles.sidebarTargetInputRow}>
              <input
                ref={learnerInputRef}
                id="mentor-sidebar-target"
                type="text"
                value={learnerId}
                onChange={(event) => {
                  setLearnerId(event.target.value);
                  refreshRecentClassroomSuggestions();
                  setShowRecentClassroomSuggestions(true);
                }}
                onFocus={() => {
                  refreshRecentClassroomSuggestions();
                  setShowRecentClassroomSuggestions(true);
                }}
                onBlur={(event) => {
                  const nextFocusTarget = event.relatedTarget;
                  if (nextFocusTarget instanceof Node && targetPanelRef.current?.contains(nextFocusTarget)) {
                    return;
                  }

                  setShowRecentClassroomSuggestions(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleSetLearnerId();
                    return;
                  }

                  if (event.key === 'Escape') {
                    setShowRecentClassroomSuggestions(false);
                  }
                }}
                placeholder={tutorContent.landing.learnerIdPlaceholder}
                disabled={isBusy}
                className={styles.sidebarTargetInput}
                autoComplete="off"
                data-testid="mentor-learner-input"
              />

              {showRecentClassroomSuggestions && recentClassroomSuggestions.length > 0 ? (
                <div className={styles.sidebarSuggestionList} aria-label={tutorContent.support.recentSessions}>
                  {recentClassroomSuggestions.map((item) => (
                    <button
                      key={`${item.classroomId}-${item.learnerId}`}
                      type="button"
                      className={styles.sidebarSuggestionItem}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectRecentClassroom(item)}
                    >
                      <span className={styles.sidebarSuggestionTitle}>{item.classroomId}</span>
                      <span className={styles.sidebarSuggestionMeta}>{item.title}</span>
                      <span className={styles.sidebarSuggestionDetail}>
                        {item.subject ? `${item.subject} · ` : ''}{classTimeLabel} {formatSessionTime(item.updatedAt)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className={styles.textList}>
              <p>{resolvedLearnerId ? tutorContent.sidebar.learnerBadge(resolvedLearnerId) : tutorContent.sidebar.currentLearnerPending}</p>
              <p>{linkedClassroomId ? tutorContent.sidebar.classroomBadge(linkedClassroomId) : tutorContent.sidebar.currentRouteStandalone}</p>
            </div>
            {exploreFingerprint ? (
              <div className={styles.exploreFingerprintCard}>
                <p className={styles.sectionKicker}>{exploreFingerprintCopy.title}</p>
                <div className={styles.exploreFingerprintRow}>
                  <strong>{exploreFingerprintCopy.scenario}</strong>
                  <span>{exploreFingerprint.scenarioTopic}</span>
                </div>
                <div className={styles.exploreFingerprintRow}>
                  <strong>{exploreFingerprintCopy.blindspots}</strong>
                  <div className={styles.exploreFingerprintChips}>
                    {exploreFingerprint.blindspots.map((blindspot) => (
                      <span key={blindspot} className={styles.exploreFingerprintChip}>
                        {exploreBlindspotLabelMap[blindspot as keyof typeof exploreBlindspotLabelMap] || blindspot}
                      </span>
                    ))}
                  </div>
                </div>
                <p className={styles.exploreFingerprintHint}>{exploreFingerprintCopy.hint}</p>
                {exploreFingerprint.classroomStatus ? (
                  <p className={styles.exploreFingerprintHint}>
                    {exploreFingerprintCopy.classroomStatus}
                    {': '}
                    {exploreFingerprint.classroomStatus.stage === 'validated'
                      ? exploreFingerprintCopy.validated
                      : exploreFingerprint.classroomStatus.stage === 'engaged'
                        ? exploreFingerprintCopy.engaged
                        : exploreFingerprintCopy.entered}
                  </p>
                ) : null}
                {exploreFingerprint.healingStatus ? (
                  <p className={styles.exploreFingerprintHint}>
                    {exploreFingerprintCopy.healingTitle}
                    {': '}
                    {exploreFingerprint.healingStatus.verdict === 'corrected'
                      ? exploreFingerprintCopy.corrected
                      : exploreFingerprint.healingStatus.verdict === 'progress'
                        ? exploreFingerprintCopy.progress
                        : exploreFingerprint.healingStatus.verdict === 'followup'
                          ? exploreFingerprintCopy.followup
                          : exploreFingerprintCopy.pending}
                    {' · '}
                    {exploreFingerprintCopy.recommendation[exploreFingerprint.healingStatus.recommendationKey]}
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>

          <nav className={styles.sidebarMenu} aria-label={tutorContent.sidebar.workspaceSectionsLabel}>
            <p className={styles.sectionKicker}>{tutorContent.sidebar.menuLabel}</p>
            <div className={styles.menuList}>
              {tutorContent.sidebar.menuItems.map((item) => {
                const Icon = WORKSPACE_VIEW_ICONS[item.key as WorkspaceView];
                const isActive = workspaceView === item.key;

                return (
                  <button
                    key={item.key}
                    type="button"
                    onMouseDown={() => setShowRecentClassroomSuggestions(false)}
                    onClick={() => switchWorkspaceView(item.key as WorkspaceView)}
                    className={`${styles.menuButton} ${styles.hoverHint} ${styles.menuTooltip} ${isActive ? styles.menuButtonActive : ''}`}
                    aria-label={`${item.label}：${item.note}`}
                    aria-pressed={isActive}
                    data-tooltip={item.note}
                    data-testid={`mentor-workspace-${item.key}`}
                  >
                    <span className={styles.menuButtonHeader}>
                      <span className={styles.menuIcon}>{Icon ? <Icon size={16} /> : null}</span>
                      <span className={styles.menuLabelBlock}>
                        <span className={styles.menuLabel}>{item.label}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        </aside>

        <main className={styles.main}>
          <div
            style={{
              ['--tutor-outline' as string]: selectedCapabilityMeta.outline,
              ['--tutor-accent' as string]: selectedCapabilityMeta.accent,
              ['--tutor-surface' as string]: selectedCapabilityMeta.surface,
            }}
          >
            {renderWorkspaceSurface()}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function TutorPageClient() {
  const { language } = useUiPreferences();
  return (
    <Suspense fallback={<div className={styles.page} />}>
      <div className="tutor-page ss-page">
        <TutorPageContent />
      </div>
      <SubscribeFooter locale={language} />
    </Suspense>
  );
}
