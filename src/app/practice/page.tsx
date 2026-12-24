'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { FileUp } from 'lucide-react';
import { PlatformNav } from '@/components/platform-nav';
import { IslandTask } from '@/components/island/island-task';
import { getIslandCopy } from '@/components/island/island-copy';
import { islandLightAccent } from '@/components/island/island-palette';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { getMessages } from '@/lib/i18n';
import { getSilsChapterUrl } from '@/lib/site';
import { OPEN_COURSE_PRESETS } from '@/lib/courses/practice-presets';
import { LEARNING_DOMAINS, LEARNING_DOMAIN_GROUPS, filterPresetsByDomains, getDomainGroupLabel, type CustomLearningDomain, type LearningDomain } from '@/lib/learning-domains';
import { AGENT_PROFILE_LIBRARY, DEFAULT_SELECTED_AGENT_IDS } from '@/lib/agent-profiles';
import { deriveClassroomTitle } from '@/lib/ppt-preview';
import {
  loadProviderSettings,
  loadRecentClassrooms,
  saveGenerationSession,
} from '@/lib/storage';
import { stripProviderSecrets } from '@/lib/provider-settings';
import type { CourseDraft } from '@/lib/types';

function createSessionId() {
  return `session-${Math.random().toString(36).slice(2, 10)}`;
}

interface ClassroomListItem {
  id: string;
  title: string;
  subject: string;
  updatedAt: number;
}

function formatClassroomTime(timestamp: number, language: LocaleCode) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(language, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

const initialDraft: CourseDraft = {
  requirement: '',
  language: 'zh-CN',
  webSearch: true,
  includeVoice: true,
  includeVideoSearch: true,
  includeVideoGeneration: false,
  agentConfig: {
    mode: 'preset',
    selectedIds: DEFAULT_SELECTED_AGENT_IDS,
    maxDiscussionRounds: 10,
  },
};

type LocaleCode = CourseDraft['language'];

interface RequirementPreset {
  id: string;
  /** Dropdown grouping. Curated presets omit it and fall back to 'curated'. */
  group?: string;
  /** Short menu label. Falls back to the full requirement when absent. */
  label?: Record<LocaleCode, string>;
  requirement: Record<LocaleCode, string>;
  classroomPrompt: Record<LocaleCode, string>;
  videoPrompt: Record<LocaleCode, string>;
  defaults: Pick<CourseDraft, 'webSearch' | 'includeVoice' | 'includeVideoSearch' | 'includeVideoGeneration'>;
}

/** Every learning domain gets one scoped requirement preset, grouped by stage. */
function buildDomainPreset(domain: LearningDomain): RequirementPreset {
  const zh = domain.label['zh-CN'];
  const en = domain.label['en-US'];
  const es = domain.label['es-ES'];
  const zhFocus = domain.description['zh-CN'].replace(/。$/, '');
  const enFocus = domain.description['en-US'].replace(/\.$/, '');
  const esFocus = domain.description['es-ES'].replace(/\.$/, '');
  return {
    id: `domain:${domain.id}`,
    group: domain.groupId,
    label: domain.label,
    requirement: {
      'zh-CN': `为${zh}学习者设计一节课堂，聚焦${zhFocus}，包含讲解、示例与随堂练习。`,
      'en-US': `Design a lesson for ${en} learners focused on ${enFocus}, with explanation, examples, and practice.`,
      'es-ES': `Diseña una clase para estudiantes de ${es} centrada en ${esFocus}, con explicación, ejemplos y práctica.`,
    },
    classroomPrompt: {
      'zh-CN': `你是${zh}课程设计师。请围绕「${zhFocus}」输出一节完整课堂方案：学习目标、情境导入、核心讲解、2 个示例、互动提问、形成性评估与课后延伸；语言与难度须适合${zh}学习者。`,
      'en-US': `You are a ${en} curriculum designer. Build a complete lesson on "${enFocus}" with learning objectives, a contextual warm-up, core explanation, two worked examples, guided questions, formative assessment, and follow-up. Keep the language and level appropriate for ${en} learners.`,
      'es-ES': `Eres diseñador curricular de ${es}. Crea una clase completa sobre "${esFocus}" con objetivos, introducción contextual, explicacion central, dos ejemplos, preguntas guiadas, evaluación formativa y extensión. Adapta el nivel al estudiantado de ${es}.`,
    },
    videoPrompt: {
      'zh-CN': `生成一段 30 秒 16:9 教学动画，主题为「${zhFocus}」。用清晰的图示、分步演示与简洁字幕呈现关键概念，风格明亮克制、节奏平稳。`,
      'en-US': `Generate a 30-second 16:9 teaching animation about "${enFocus}". Present the key ideas with clear diagrams, step-by-step visuals, and concise captions in a bright, calm style.`,
      'es-ES': `Genera una animación didáctica de 30 segundos en 16:9 sobre "${esFocus}". Presenta las ideas clave con diagramas claros, demostraciones paso a paso y subtítulos breves, con un estilo luminoso y pausado.`,
    },
    defaults: { webSearch: false, includeVoice: true, includeVideoSearch: false, includeVideoGeneration: false },
  };
}

const agentLocaleZh: Record<string, { name: string; persona: string }> = {
  'agent-teacher': { name: 'AI 教师', persona: '主讲并控节奏。' },
  'agent-assistant': { name: 'AI 助教', persona: '补例子并查理解。' },
  'agent-curious-student': { name: '好奇宝宝', persona: '代表学生追问。' },
  'agent-note-taker': { name: '笔记员', persona: '提炼重点并记要点。' },
  'agent-debater': { name: '思考者', persona: '质疑假设并追证据。' },
};

const agentLocaleEs: Record<string, { name: string; persona: string }> = {
  'agent-teacher': { name: 'Docente IA', persona: 'Lidera la clase y marca el ritmo.' },
  'agent-assistant': { name: 'Asistente IA', persona: 'Aporta ejemplos y valida comprension.' },
  'agent-curious-student': { name: 'Estudiante Curioso', persona: 'Mantiene viva la exploracion.' },
  'agent-note-taker': { name: 'Relator', persona: 'Resume ideas clave.' },
  'agent-debater': { name: 'Debatiente', persona: 'Cuestiona supuestos y pide evidencia.' },
};

const appleInspirationFrames = [
  { id: 'round1', titleZh: '课堂起点', titleEn: 'Lesson Start', titleEs: 'Inicio de Clase', captionZh: '先说清对象、时长与最终产出，再进入生成。', captionEn: 'Define audience, duration, and deliverable before generation starts.', captionEs: 'Define publico, duracion y entregable antes de iniciar la generacion.', image: '/images/ux-refactor/news-ai-signal.jpg' },
  { id: 'round2', titleZh: '资料对齐', titleEn: 'Source Pass', titleEs: 'Fuentes', captionZh: '网页、语音与资料来源只开必要项，减少噪声。', captionEn: 'Only enable the sources you need so the workflow stays focused.', captionEs: 'Activa solo las fuentes necesarias para mantener el flujo enfocado.', image: '/images/ux-refactor/news-team-collab.jpg' },
  { id: 'round3', titleZh: '互动节奏', titleEn: 'Interaction Rhythm', titleEs: 'Ritmo de Interaccion', captionZh: '把提问、停顿和检查点安排进课堂脚本。', captionEn: 'Build questions, pauses, and checkpoints directly into the lesson.', captionEs: 'Integra preguntas, pausas y checkpoints directamente en la clase.', image: '/images/ux-refactor/news-future-city.jpg' },
  { id: 'round4', titleZh: '多角色协作', titleEn: 'Role Setup', titleEs: 'Roles', captionZh: '教师、助教与学生角色围绕同一目标协同推进。', captionEn: 'Teacher, assistant, and learner roles now work toward one shared goal.', captionEs: 'Docente, asistente y estudiante avanzan sobre un mismo objetivo.', image: '/images/ux-round4/candidate-1.jpg' },
  { id: 'round5', titleZh: '成品交付', titleEn: 'Output Ready', titleEs: 'Entrega Lista', captionZh: '课堂、PPT 与视频链路在同一套交付节奏里收口。', captionEn: 'Classroom, deck, and video outputs converge into one delivery flow.', captionEs: 'Aula, deck y video convergen en un mismo flujo de entrega.', image: '/images/ux-round5/candidate-1.jpg' },
];

const SILS_LINK_COPY: Record<CourseDraft['language'], string> = {
  'zh-CN': '配套教材 · 超智空间',
  'en-US': 'Companion book · SILS',
  'es-ES': 'Libro complementario · SILS',
};

export default function PracticePage() {
  const router = useRouter();
  const { isReady, language: uiLanguage, setLanguage } = useUiPreferences();
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const requirementTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [draft, setDraft] = useState<CourseDraft>(initialDraft);

  // The web-search pill used to default to "on" and then 502 on every run.
  // Ask the server once whether a provider is actually configured.
  const [webSearchAvailable, setWebSearchAvailable] = useState(true);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/health', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        const available = payload?.capabilities?.webSearch?.available;
        if (!cancelled && available === false) {
          setWebSearchAvailable(false);
          setDraft((current) => ({ ...current, webSearch: false }));
        }
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  const [isUploadingPpt, setIsUploadingPpt] = useState(false);
  const [generatedClassrooms, setGeneratedClassrooms] = useState<ClassroomListItem[]>([]);
  const [roundsText, setRoundsText] = useState<string>(() => String(draft.agentConfig?.maxDiscussionRounds ?? 10));
  const [preferredDomains, setPreferredDomains] = useState<string[]>([]);
  const [customDomains, setCustomDomains] = useState<CustomLearningDomain[]>([]);

  const requirementPresets = useMemo<RequirementPreset[]>(() => {
    const customAsDomains: LearningDomain[] = customDomains.map((entry) => ({
      id: entry.id,
      groupId: entry.groupId,
      label: { 'zh-CN': entry.label, 'en-US': entry.label, 'es-ES': entry.label },
      description: {
        'zh-CN': entry.description || entry.label,
        'en-US': entry.description || entry.label,
        'es-ES': entry.description || entry.label,
      },
      presetIds: [`domain:${entry.id}`],
    }));
    const domainPresets = [...LEARNING_DOMAINS, ...customAsDomains].map(buildDomainPreset);
    return [...domainPresets, ...OPEN_COURSE_PRESETS];
  }, [customDomains]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/preferences/domains')
      .then((response) => (response.ok ? response.json() : Promise.resolve(null)))
      .then((payload) => {
        if (cancelled || !payload || !Array.isArray(payload.domains)) return;
        setPreferredDomains(payload.domains.filter((id: unknown): id is string => typeof id === 'string'));
        if (Array.isArray(payload.custom)) {
          setCustomDomains(payload.custom.filter((entry: unknown): entry is CustomLearningDomain => {
            if (!entry || typeof entry !== 'object') return false;
            const item = entry as Partial<CustomLearningDomain>;
            return typeof item.id === 'string' && typeof item.groupId === 'string' && typeof item.label === 'string';
          }));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const localList: ClassroomListItem[] = loadRecentClassrooms().map((item) => ({
      id: item.id,
      title: item.title,
      subject: item.subject,
      updatedAt: item.updatedAt,
    }));

    const mergeAndSet = (serverList: ClassroomListItem[]) => {
      const byId = new Map<string, ClassroomListItem>();
      for (const item of [...localList, ...serverList]) byId.set(item.id, item);
      const merged = [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
      setGeneratedClassrooms(merged);
    };

    fetch('/api/classroom')
      .then((response) => (response.ok ? response.json() : { classrooms: [] }))
      .then((payload) => {
        if (cancelled) return;
        const serverList = Array.isArray(payload?.classrooms) ? (payload.classrooms as ClassroomListItem[]) : [];
        mergeAndSet(serverList);
      })
      .catch(() => {
        if (!cancelled) mergeAndSet([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectClassroom = (classroomId: string) => {
    if (!classroomId) return;
    router.push(`/classroom/${classroomId}`);
  };

  const handleRoundsChange = (raw: string) => {
    setRoundsText(raw);
    if (raw.trim() === '') return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(1, Math.min(20, Math.round(parsed)));
    setDraft((current) => ({ ...current, agentConfig: { mode: current.agentConfig?.mode || 'preset', selectedIds: current.agentConfig?.selectedIds || DEFAULT_SELECTED_AGENT_IDS, maxDiscussionRounds: clamped } }));
  };

  const handleRoundsBlur = () => {
    setRoundsText(String(draft.agentConfig?.maxDiscussionRounds ?? 10));
  };

  useEffect(() => {
    setDraft((current) => {
      if (current.language === uiLanguage) return current;
      const presetId = current.promptHints?.presetId;
      const preset = presetId ? requirementPresets.find((item) => item.id === presetId) : undefined;
      if (!preset) return { ...current, language: uiLanguage };
      return { ...current, language: uiLanguage, requirement: preset.requirement[uiLanguage], promptHints: { presetId: preset.id, classroomPrompt: preset.classroomPrompt[uiLanguage], videoPrompt: preset.videoPrompt[uiLanguage] } };
    });
  }, [uiLanguage]);

  // Deep link from the companion SILS book: /practice?course=<courseId>&from=sils
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const courseId = new URLSearchParams(window.location.search).get('course');
    if (!courseId) return;
    const preset = OPEN_COURSE_PRESETS.find((item) => item.courseId === courseId);
    if (!preset) return;
    setDraft((current) => ({
      ...current,
      requirement: preset.requirement[current.language],
      webSearch: preset.defaults.webSearch,
      includeVoice: preset.defaults.includeVoice,
      includeVideoSearch: preset.defaults.includeVideoSearch,
      includeVideoGeneration: preset.defaults.includeVideoGeneration,
      promptHints: {
        presetId: preset.id,
        classroomPrompt: preset.classroomPrompt[current.language],
        videoPrompt: preset.videoPrompt[current.language],
      },
    }));
  }, []);

  const canGenerate = useMemo(() => draft.requirement.trim().length > 10, [draft.requirement]);
  const hasRequirementContent = draft.requirement.trim().length > 0;
  const text = getMessages(draft.language, 'practice');

  const localizedPresets = requirementPresets.map((preset) => ({
    id: preset.id,
    group: preset.group ?? 'curated',
    // Course presets carry a short name; curated ones show the requirement itself.
    label: preset.label?.[draft.language] ?? preset.requirement[draft.language],
  }));
  const visiblePresetOptions = filterPresetsByDomains(localizedPresets, preferredDomains);
  const hasVisiblePresets = visiblePresetOptions.length > 0;
  const selectedPresetByRequirement = requirementPresets.find((preset) => preset.requirement[draft.language] === draft.requirement);
  const selectedPresetId = draft.promptHints?.presetId || selectedPresetByRequirement?.id || '';
  const openCoursePresetOptions = localizedPresets.filter((preset) => preset.group === 'open-course');
  const selectedCoursePreset = OPEN_COURSE_PRESETS.find((preset) => preset.id === selectedPresetId);
  const silsChapterUrl = selectedCoursePreset?.silsChapters[0]
    ? getSilsChapterUrl(selectedCoursePreset.silsChapters[0])
    : '';
  const selectedAgentIds = draft.agentConfig?.selectedIds || DEFAULT_SELECTED_AGENT_IDS;
  const featuredFrame = appleInspirationFrames[0];
  const timelineFrames = appleInspirationFrames.slice(1);
  const capabilitySignals = [
    { key: 'web', label: text.webSearch, active: draft.webSearch },
    { key: 'voice', label: text.voice, active: draft.includeVoice },
    { key: 'video-search', label: text.videoSearch, active: draft.includeVideoSearch },
    { key: 'video-generation', label: text.videoGeneration, active: draft.includeVideoGeneration },
  ];
  const practiceTextStyle = { color: 'var(--practice-ink)' } as React.CSSProperties;
  const practiceMutedTextStyle = { color: 'var(--practice-muted)' } as React.CSSProperties;
  const practiceInputStyle = {
    background: 'var(--practice-input-bg)',
    borderColor: 'var(--practice-input-border)',
    color: 'var(--practice-input-ink)',
  } as React.CSSProperties;
  const getPracticeChipStyle = (active: boolean) => ({
    background: active ? 'var(--practice-chip-active-bg)' : 'var(--practice-chip-bg)',
    borderColor: active ? 'var(--practice-chip-active-border)' : 'var(--practice-chip-border)',
    color: active ? 'var(--practice-chip-active-ink)' : 'var(--practice-ink)',
  }) as React.CSSProperties;

  const localizeAgent = (agent: typeof AGENT_PROFILE_LIBRARY[number]) => {
    if (draft.language === 'zh-CN') return agentLocaleZh[agent.id] || { name: agent.name, persona: agent.persona };
    if (draft.language === 'es-ES') return agentLocaleEs[agent.id] || { name: agent.name, persona: agent.persona };
    return { name: agent.name, persona: agent.persona };
  };

  const applyPreset = (presetId: string) => {
    setDraft((current) => {
      const preset = requirementPresets.find((item) => item.id === presetId);
      if (!preset) return { ...current, promptHints: undefined };
      return { ...current, requirement: preset.requirement[current.language], webSearch: preset.defaults.webSearch, includeVoice: preset.defaults.includeVoice, includeVideoSearch: preset.defaults.includeVideoSearch, includeVideoGeneration: preset.defaults.includeVideoGeneration, promptHints: { presetId: preset.id, classroomPrompt: preset.classroomPrompt[current.language], videoPrompt: preset.videoPrompt[current.language] } };
    });
  };

  const attachedSourceName = draft.uploadedPpt?.sourceName || draft.pdfName;
  // 灵动岛镜像：上传中/上传结果只读现有 draft 与 isUploadingPpt，不参与上传流程。
  const islandCopy = getIslandCopy(uiLanguage);
  const uploadedSourceSignal = draft.pdfUploadId ?? draft.uploadedPpt?.sourceDeckId ?? '';
  const visibleAgentProfiles = AGENT_PROFILE_LIBRARY.filter((agent) => (
    ['agent-teacher', 'agent-assistant', 'agent-curious-student', 'agent-note-taker', 'agent-debater'].includes(agent.id)
  ));

  const handleAttachSourceClick = () => {
    if (draft.pdfName || draft.uploadedPpt) {
      setDraft((current) => ({ ...current, pdfName: undefined, pdfSizeBytes: undefined, pdfUploadId: undefined, uploadedPpt: undefined }));
      if (sourceInputRef.current) sourceInputRef.current.value = '';
      return;
    }
    sourceInputRef.current?.click();
  };

  const handleSourceSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const isPdfByType = file.type === 'application/pdf';
    const isPdfByName = /\.pdf$/i.test(file.name);
    const isPptByType = ['application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'].includes(file.type);
    const isPptByName = /\.(ppt|pptx)$/i.test(file.name);
    if (isPdfByType || isPdfByName) {
      try {
        setIsUploadingPpt(true);
        const formData = new FormData();
        formData.append('file', file);
        const uploadResponse = await fetch('/api/uploads/pdf', { method: 'POST', body: formData });
        const uploadPayload = (await uploadResponse.json().catch(() => ({}))) as { uploadId?: string; error?: string };
        if (!uploadResponse.ok || !uploadPayload.uploadId) {
          throw new Error(uploadPayload.error || text.pdfUploadFailed);
        }
        setDraft((current) => ({
          ...current,
          pdfName: file.name,
          pdfSizeBytes: file.size,
          pdfUploadId: uploadPayload.uploadId,
          uploadedPpt: undefined,
        }));
      } catch (uploadError) {
        window.alert(uploadError instanceof Error ? uploadError.message : text.pdfUploadFailed);
        event.target.value = '';
      } finally {
        setIsUploadingPpt(false);
      }
      return;
    }
    if (isPptByType || isPptByName) {
      try {
        setIsUploadingPpt(true);
        const formData = new FormData();
        formData.append('file', file);
        const uploadResponse = await fetch('/api/video-generation/ppt/upload', { method: 'POST', body: formData });
        const uploadPayload = (await uploadResponse.json().catch(() => ({}))) as { deckId?: string; outputUrl?: string; sourceName?: string; textPreview?: string; error?: string };
        if (!uploadResponse.ok || !uploadPayload.outputUrl || !uploadPayload.deckId) {
          throw new Error(uploadPayload.error || text.pptUploadFailed);
        }
        setDraft((current) => ({ ...current, pdfName: undefined, pdfSizeBytes: undefined, pdfUploadId: undefined, uploadedPpt: { sourceUrl: uploadPayload.outputUrl!, sourceName: uploadPayload.sourceName || file.name, sourceDeckId: uploadPayload.deckId!, text: uploadPayload.textPreview || undefined } }));
      } catch (uploadError) {
        window.alert(uploadError instanceof Error ? uploadError.message : text.pptUploadFailed);
      } finally { setIsUploadingPpt(false); }
      return;
    }
    window.alert(text.selectFileError);
    event.target.value = '';
  };

  const createSessionFromDraft = () => {
    if (!canGenerate) return;
    const matchedPreset = requirementPresets.find((preset) => preset.requirement[draft.language] === draft.requirement);
    const normalizedDraft = draft.promptHints || !matchedPreset ? draft : { ...draft, promptHints: { presetId: matchedPreset.id, classroomPrompt: matchedPreset.classroomPrompt[draft.language], videoPrompt: matchedPreset.videoPrompt[draft.language] } };
    const classroomId = `classroom-${Math.random().toString(36).slice(2, 10)}`;
    const title = deriveClassroomTitle(normalizedDraft);
    const nextSession = { id: createSessionId(), draft: normalizedDraft, classroomId, classroomTitle: title, providerSettings: stripProviderSecrets(loadProviderSettings()), pptDeck: undefined, pptPreview: null };
    saveGenerationSession(nextSession);
    return nextSession;
  };

  const handleStart = () => { const s = createSessionFromDraft(); if (!s) return; router.push('/pptx-preview?autostart=1&next=/generation-preview'); };
  const handlePreviewPptx = () => { const s = createSessionFromDraft(); if (!s) return; router.push('/pptx-preview'); };

  if (!isReady) {
    return (
      <>
        <PlatformNav locale={uiLanguage} onLanguageChange={setLanguage} />
        <main className="uds-page-skeleton" aria-busy="true" aria-label="Loading" />
        <SubscribeFooter locale={uiLanguage} />
      </>
    );
  }

  return (
    <>
    <IslandTask
      id="mymaic-upload"
      icon={FileUp}
      accent={islandLightAccent.sky}
      title={islandCopy.uploadTitle}
      pill={islandCopy.uploadPill}
      detail={islandCopy.uploadDetail}
      settledDetail={attachedSourceName}
      value={null}
      active={isUploadingPpt}
      outcome={uploadedSourceSignal ? 'ok' : 'error'}
      successSignal={uploadedSourceSignal}
      doneLabel={islandCopy.uploadDone}
      errorLabel={islandCopy.uploadFailed}
    />
    <PlatformNav locale={uiLanguage} onLanguageChange={setLanguage} />
    <main className="app-shell app-shell--home app-shell--practice ss-page" style={{ marginTop: '0' }}>
      <style>{`
        body.mymaic-redesign-body .app-shell--practice { border: 0; border-radius: 0; background: var(--settings-page-bg, var(--color-bg, #f6f5f1)); box-shadow: none; overflow: visible; min-height: 0 !important; height: auto !important; padding-bottom: 0 !important; padding-left: var(--plat-progress-inset, 160px) !important; box-sizing: border-box !important; }
        .app-shell .composer-card { background: transparent; border: none; border-radius: 0; box-shadow: none; padding: 0; }
        .apple-hero-layout, .apple-hero-layout--focus-requirement { min-height: 0 !important; height: auto !important; }
        .brand-agent-row { display: flex; flex-direction: column; gap: 12px; }
        .brand-agent-row__label { font-size: 13px; font-weight: 700; color: var(--practice-ink, var(--text)); }
        .brand-agent-row__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .brand-agent-chip { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; padding: 10px 14px; border-radius: 12px !important; border: 1.5px solid var(--practice-chip-border, var(--line)); background: var(--practice-chip-bg, transparent); color: var(--practice-ink, var(--text)); cursor: pointer; font-size: 13px; line-height: 1.3; min-height: 48px; transition: background 0.15s, border-color 0.15s; }
        .brand-agent-chip:hover { border-color: var(--practice-chip-hover-border, var(--line-strong)); }
        .brand-agent-chip--active { border-color: var(--practice-chip-active-border, var(--chip-color, var(--brand))); background: var(--practice-chip-active-bg, color-mix(in srgb, var(--chip-color, var(--brand)) 8%, transparent 92%)); color: var(--practice-chip-active-ink, var(--practice-ink, var(--text))); }
        .brand-agent-chip input[type="checkbox"] { display: none; }
        .brand-agent-chip__name { font-weight: 700; font-size: 13px; color: inherit; }
        .brand-agent-chip__role { color: var(--practice-muted, var(--text-tertiary)); font-size: 11px; }
        .brand-agent-chip--custom { position: relative; }
        .brand-agent-chip__remove { position: absolute; top: -6px; right: -6px; width: 18px; height: 18px; border-radius: 50%; border: 1px solid var(--line-strong); background: var(--surface); color: var(--text-secondary); font-size: 10px; line-height: 16px; text-align: center; cursor: pointer; padding: 0; }
        .brand-agent-chip__remove:hover { background: var(--surface-tint); color: var(--text); }
        .brand-agent-chip--custom-input { display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 0; cursor: default; padding: 10px 8px; }
        .brand-agent-chip__input { flex: 1; min-width: 0; border: none; background: transparent; outline: none; font-size: 13px; font-weight: 600; color: inherit; text-align: center; padding: 0; }
        .brand-agent-chip__input::placeholder { color: var(--practice-muted, var(--text-tertiary)); font-size: 12px; }
        .brand-agent-row__rounds { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--practice-muted, var(--text-secondary)); }
        .brand-agent-row__rounds input { width: 72px; height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--practice-input-border, var(--line)); background: var(--practice-input-bg, var(--surface)); text-align: center; font-size: 14px; font-weight: 600; color: var(--practice-input-ink, var(--text)); box-sizing: border-box; }
        .brand-agent-row__classrooms { display: flex; flex-direction: column; gap: 6px; }
        .classroom-list-select { width: 100%; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--practice-input-border, var(--line)); background: var(--practice-input-bg, var(--surface)); color: var(--practice-input-ink, var(--text)); font-size: 13px; font-weight: 600; cursor: pointer; box-sizing: border-box; }
        /* Override 115-apple-design-system.css forced input/select padding+font-size (beats #main-content rule specificity). */
        html[data-theme] #main-content .brand-agent-row .brand-agent-row__rounds input[type="number"]:not([type="checkbox"]):not(.plat-nav__search-input) { width: 72px !important; height: 36px !important; padding: 0 10px !important; font-size: 14px !important; text-align: center !important; box-sizing: border-box !important; border-radius: 10px !important; }
        html[data-theme] #main-content .brand-agent-row .brand-agent-row__classrooms select.classroom-list-select:not([type="checkbox"]):not(.plat-nav__search-input) { width: 100% !important; height: 40px !important; padding: 0 12px !important; font-size: 13px !important; box-sizing: border-box !important; border-radius: 10px !important; }
        .composer-status-chip { border-radius: 10px !important; }
        .feature-pill { border-radius: 980px !important; }
        @media (max-width: 640px) { .brand-agent-row__grid { grid-template-columns: 1fr; gap: 6px; } .brand-agent-chip { min-height: 40px; padding: 8px 12px; } }
      `}</style>
      <motion.section initial={{ opacity: 1 }} animate={{ opacity: 1 }} transition={{ duration: 0.45 }} className="hero apple-hero-layout apple-hero-layout--focus-requirement">
        <motion.div key="brand-panel" initial={{ opacity: 1 }} animate={{ opacity: 1 }} transition={{ duration: 0.28, ease: 'easeOut' }} className={`hero-panel hero-panel--brand${hasRequirementContent ? '' : ' hero-panel--muted'}`}>
          <div className="hero-showcase" aria-label={text.workflowReference}>
            <figure className="hero-showcase__featured">
              <Image src={featuredFrame.image} alt={draft.language === 'zh-CN' ? featuredFrame.titleZh : draft.language === 'es-ES' ? featuredFrame.titleEs : featuredFrame.titleEn} fill sizes="(max-width: 900px) 100vw, (max-width: 1200px) 70vw, 32vw" priority />
              <figcaption>
                <strong>{draft.language === 'zh-CN' ? featuredFrame.titleZh : draft.language === 'es-ES' ? featuredFrame.titleEs : featuredFrame.titleEn}</strong>
                <span>{draft.language === 'zh-CN' ? featuredFrame.captionZh : draft.language === 'es-ES' ? featuredFrame.captionEs : featuredFrame.captionEn}</span>
              </figcaption>
            </figure>
            <div className="hero-showcase__timeline" role="list">
              {timelineFrames.map((frame) => (
                <article key={frame.id} className="hero-showcase__timeline-item" role="listitem">
                  <div className="hero-showcase__thumb"><Image src={frame.image} alt={draft.language === 'zh-CN' ? frame.titleZh : draft.language === 'es-ES' ? frame.titleEs : frame.titleEn} fill sizes="(max-width: 1200px) 48vw, 12vw" /></div>
                  <div className="hero-showcase__meta"><p className="hero-showcase__meta-title">{draft.language === 'zh-CN' ? frame.titleZh : draft.language === 'es-ES' ? frame.titleEs : frame.titleEn}</p></div>
                </article>
              ))}
            </div>
          </div>
          <div className="brand-agent-row">
            <span className="brand-agent-row__label" style={practiceTextStyle}>{text.rolesLabel}</span>
            <div className="brand-agent-row__grid">
              {visibleAgentProfiles.map((agent) => {
                const checked = selectedAgentIds.includes(agent.id);
                const localizedAgent = localizeAgent(agent);
                return (
                  <label key={agent.id} className={`brand-agent-chip${checked ? ' brand-agent-chip--active' : ''}`} style={{ '--chip-color': agent.accentColor, borderRadius: '12px', ...getPracticeChipStyle(checked) } as React.CSSProperties}>
                    <input type="checkbox" checked={checked} onChange={() => setDraft((current) => { const existing = current.agentConfig?.selectedIds || DEFAULT_SELECTED_AGENT_IDS; if (checked && existing.length <= 1) return current; const next = checked ? existing.filter((id) => id !== agent.id) : [...existing, agent.id]; return { ...current, agentConfig: { mode: current.agentConfig?.mode || 'preset', selectedIds: next, maxDiscussionRounds: current.agentConfig?.maxDiscussionRounds || 10 } }; })} />
                    <span className="brand-agent-chip__name">{localizedAgent.name}</span>
                    <span className="brand-agent-chip__role" style={checked ? undefined : practiceMutedTextStyle}>{agent.role === 'teacher' ? text.roleTeacher : agent.role === 'assistant' ? text.roleAssistant : text.roleStudent}</span>
                  </label>
                );
              })}
            </div>
            <div className="brand-agent-row__rounds" style={practiceMutedTextStyle}>
              <span>{text.maxRounds}</span>
              <input type="number" min={1} max={20} value={roundsText} style={practiceInputStyle} onChange={(event) => handleRoundsChange(event.target.value)} onBlur={handleRoundsBlur} />
            </div>
            <div className="brand-agent-row__classrooms">
              <span className="brand-agent-row__label" style={practiceTextStyle}>{text.recentClassroomsLabel}</span>
              <select
                className="classroom-list-select"
                value=""
                style={practiceInputStyle}
                aria-label={text.recentClassroomsLabel}
                onChange={(event) => handleSelectClassroom(event.target.value)}
              >
                <option value="">{generatedClassrooms.length > 0 ? text.selectClassroom : text.noClassrooms}</option>
                {generatedClassrooms.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {formatClassroomTime(item.updatedAt, draft.language)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </motion.div>
        <div className={`hero-panel hero-panel--composer${hasRequirementContent ? '' : ' hero-panel--composer--focus-requirement'}`}>
          <div className={`composer-card${hasRequirementContent ? '' : ' composer-card--focus-requirement'}`} id="requirement-composer-target">
            <div className="panel-section" style={{ flex: hasRequirementContent ? 1 : undefined, minHeight: 0, overflowY: hasRequirementContent ? 'auto' : undefined }}>
              <p className="panel-section__label">{text.courseRequirement}</p>
              <select className="preset-select" value={selectedPresetId} onChange={(event) => applyPreset(event.target.value)}>
                <option value="">{text.selectPreset}</option>
                {LEARNING_DOMAIN_GROUPS.map((group) => {
                  const options = visiblePresetOptions.filter((preset) => preset.group === group.id);
                  if (options.length === 0) return null;
                  return (
                    <optgroup key={group.id} label={getDomainGroupLabel(group.id, draft.language)}>
                      {options.map((preset) => (<option key={preset.id} value={preset.id}>{preset.label}</option>))}
                    </optgroup>
                  );
                })}
                {openCoursePresetOptions.length > 0 ? (
                  <optgroup label={text.presetGroupOpenCourse}>
                    {openCoursePresetOptions.map((preset) => (<option key={preset.id} value={preset.id}>{preset.label}</option>))}
                  </optgroup>
                ) : null}
              </select>
              {silsChapterUrl ? (
                <p className="composer-hint" style={{ marginTop: 6 }}>
                  <a href={silsChapterUrl} target="_blank" rel="noopener noreferrer">
                    {SILS_LINK_COPY[draft.language]} · #{String(selectedCoursePreset?.silsChapters[0]).padStart(2, '0')} ↗
                  </a>
                </p>
              ) : null}
              {preferredDomains.length > 0 && !hasVisiblePresets ? (
                <p className="composer-hint" role="status">{text.noMatchingPreset}</p>
              ) : null}
              <textarea id="requirement-composer-input" data-guide-focus="requirement-composer-target" ref={requirementTextareaRef} className="composer-textarea" rows={3} value={draft.requirement} aria-label={text.requirementAriaLabel} onChange={(event) => setDraft((current) => ({ ...current, requirement: event.target.value, promptHints: undefined }))} placeholder={text.placeholder} />
              <div className={`composer-reveal-stack${hasRequirementContent ? '' : ' composer-reveal-stack--muted'}`}>
                {!hasRequirementContent ? (<p className="composer-empty-note">{text.emptyNote}</p>) : null}
                <div className="composer-meta"><span>{draft.requirement.trim().length} {text.charUnit}</span><span>{canGenerate ? text.ready : text.needObjective}</span></div>
                <div className="composer-status-grid" aria-label={text.capabilityStatus}>
                  {capabilitySignals.map((signal) => (
                    <div key={signal.key} className={signal.active ? 'composer-status-chip composer-status-chip--active' : 'composer-status-chip'} style={getPracticeChipStyle(signal.active)}>
                      <span>{signal.label}</span>
                      <strong>{signal.active ? text.active : text.off}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className={`composer-reveal-stack${hasRequirementContent ? '' : ' composer-reveal-stack--muted'}`}>
              <div className="panel-divider" />
              <div className="panel-section">
                <p className="panel-section__label">{text.capabilities}</p>
                <div className="composer-toolbar">
                  <button type="button" className={draft.webSearch ? 'feature-pill feature-pill--active' : 'feature-pill'} style={getPracticeChipStyle(draft.webSearch)} aria-pressed={draft.webSearch} disabled={!webSearchAvailable} title={webSearchAvailable ? undefined : text.webSearchUnavailable} onClick={() => setDraft((current) => ({ ...current, webSearch: !current.webSearch }))}>{text.webSearch}</button>
                  <button type="button" className={draft.includeVoice ? 'feature-pill feature-pill--active' : 'feature-pill'} style={getPracticeChipStyle(draft.includeVoice)} aria-pressed={draft.includeVoice} onClick={() => setDraft((current) => ({ ...current, includeVoice: !current.includeVoice }))}>{text.voice}</button>
                  <button type="button" className={draft.includeVideoSearch ? 'feature-pill feature-pill--active' : 'feature-pill'} style={getPracticeChipStyle(draft.includeVideoSearch)} aria-pressed={draft.includeVideoSearch} onClick={() => setDraft((current) => ({ ...current, includeVideoSearch: !current.includeVideoSearch }))}>{text.videoSearch}</button>
                  <button type="button" className={draft.includeVideoGeneration ? 'feature-pill feature-pill--active' : 'feature-pill'} style={getPracticeChipStyle(draft.includeVideoGeneration)} aria-pressed={draft.includeVideoGeneration} onClick={() => setDraft((current) => ({ ...current, includeVideoGeneration: !current.includeVideoGeneration }))}>{text.videoGeneration}</button>
                  <button type="button" className={attachedSourceName ? 'feature-pill feature-pill--active' : 'feature-pill'} style={getPracticeChipStyle(Boolean(attachedSourceName))} aria-pressed={Boolean(attachedSourceName)} onClick={handleAttachSourceClick} disabled={isUploadingPpt}>{isUploadingPpt ? text.uploadingPpt : (attachedSourceName || text.attachSource)}</button>
                  <input ref={sourceInputRef} type="file" accept="application/pdf,.pdf,application/vnd.ms-powerpoint,.ppt,application/vnd.openxmlformats-officedocument.presentationml.presentation,.pptx" onChange={handleSourceSelected} style={{ display: 'none' }} />
                </div>
                {draft.uploadedPpt?.sourceUrl ? (<p className="composer-hint" style={{ marginTop: 8 }}>{text.strictUploadedPptHint}</p>) : null}
              </div>
              <div className="panel-divider" />
              <div className="composer-actions">
                <p className="composer-hint">{text.hint}</p>
                <div className="composer-actions__buttons">
                  <button type="button" className="roundtable-button" data-guide-focus="home-preview-launch" disabled={!canGenerate} onClick={handlePreviewPptx}>{text.previewPptx}</button>
                  <button type="button" className="primary-action" data-guide-focus="home-generate-launch" disabled={!canGenerate} onClick={handleStart}>{text.enterClassroom}</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.section>
    </main>
    <SubscribeFooter locale={uiLanguage} />
    </>
  );
}
