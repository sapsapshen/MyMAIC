import { createHash } from 'node:crypto';
import { generateStructuredDeckByLlm } from '@/lib/server/ppt-llm-generator';
import { extractPptxPreviewFromFile, resolveStoredPptDeck } from '@/lib/server/pptx-preview-extractor';
import { generateVideoPptDeck } from '@/lib/server/video-ppt';
import type { CourseDraft, GeneratedPptDeck, PptGenerationTask, PptPreviewSnapshot, ProviderSettings } from '@/lib/types';
import {
  getCachedPptTask,
  getCachedPptTaskIdByFingerprint,
  getPersistedPptTaskIdByFingerprint,
  getCachedPptTaskMeta,
  loadPersistedPptTaskState,
  savePersistedPptTaskState,
  clearCachedPptTaskFingerprint,
  clearPersistedPptTaskFingerprint,
  setCachedPptTask,
  setCachedPptTaskFingerprint,
  setPersistedPptTaskFingerprint,
  setCachedPptTaskMeta,
  type PptTaskMeta,
} from '@/lib/server/ppt-task-state';

const TASK_TIMEOUT_MS = 300_000;
const REUSABLE_TASK_MAX_AGE_MS = 15 * 60_000;
const PPT_GENERATION_PIPELINE_VERSION = 'visual-direction-render-v2';

const runningTaskIds = new Set<string>();
const taskCreationPromises = new Map<string, Promise<PptGenerationTask>>();
let pptTaskQueue = Promise.resolve();

function isZh(language: CourseDraft['language']) {
  return language === 'zh-CN';
}

function pickText(language: CourseDraft['language'], zh: string, en: string) {
  return isZh(language) ? zh : en;
}

function createPptTaskId() {
  return `ppt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, entryValue]) => `${JSON.stringify(key)}:${stableStringify(entryValue)}`).join(',')}}`;
  }

  return JSON.stringify(value);
}

function createPptTaskFingerprint(input: {
  draft: CourseDraft;
  classroomTitle: string;
  providerSettings?: ProviderSettings;
}) {
  return createHash('sha1').update(stableStringify({
    version: PPT_GENERATION_PIPELINE_VERSION,
    input,
  })).digest('hex');
}

function resolvePptTaskLookupKeys(input: {
  draft: CourseDraft;
  classroomTitle: string;
  providerSettings?: ProviderSettings;
  requestKey?: string;
}) {
  const fingerprint = createPptTaskFingerprint(input);
  const requestKey = String(input.requestKey || '').trim();
  return requestKey ? [`${PPT_GENERATION_PIPELINE_VERSION}:${requestKey}`, fingerprint] : [fingerprint];
}

async function findReusablePptGenerationTask(input: {
  draft: CourseDraft;
  classroomTitle: string;
  providerSettings?: ProviderSettings;
  requestKey?: string;
}): Promise<PptGenerationTask | null> {
  const lookupKeys = resolvePptTaskLookupKeys(input);
  let existingTaskId: string | null = null;

  for (const lookupKey of lookupKeys) {
    const candidateTaskId = getCachedPptTaskIdByFingerprint(lookupKey)
      ?? await getPersistedPptTaskIdByFingerprint(lookupKey);
    if (candidateTaskId) {
      existingTaskId = candidateTaskId;
      break;
    }
  }

  if (!existingTaskId) {
    return null;
  }

  const existingTask = getCachedPptTask(existingTaskId)
    ?? (await loadPersistedPptTaskState(existingTaskId))?.task
    ?? null;

  if (!existingTask) {
    for (const lookupKey of lookupKeys) {
      clearCachedPptTaskFingerprint(lookupKey, existingTaskId);
      await clearPersistedPptTaskFingerprint(lookupKey, existingTaskId);
    }
    return null;
  }

  const ageMs = Date.now() - existingTask.updatedAt;
  if (existingTask.status === 'failed' || ageMs > REUSABLE_TASK_MAX_AGE_MS) {
    for (const lookupKey of lookupKeys) {
      clearCachedPptTaskFingerprint(lookupKey, existingTask.id);
      await clearPersistedPptTaskFingerprint(lookupKey, existingTask.id);
    }
    return null;
  }

  setCachedPptTask(existingTask.id, existingTask);
  for (const lookupKey of lookupKeys) {
    setCachedPptTaskFingerprint(lookupKey, existingTask.id);
  }
  return existingTask;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out.`)), timeoutMs);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

async function updateTask(
  task: PptGenerationTask,
  patch: Partial<PptGenerationTask>,
  meta?: PptTaskMeta,
): Promise<PptGenerationTask> {
  const next: PptGenerationTask = {
    ...task,
    ...patch,
    updatedAt: Date.now(),
  };
  setCachedPptTask(next.id, next);
  if (meta) {
    setCachedPptTaskMeta(next.id, meta);
  }
  await savePersistedPptTaskState(next, meta);
  return next;
}

async function resolveUploadedPptPreview(args: {
  draft: CourseDraft;
  classroomTitle: string;
}): Promise<{ ppt: GeneratedPptDeck; preview: PptPreviewSnapshot | null }> {
  const uploadedPpt = args.draft.uploadedPpt;
  let preview: PptPreviewSnapshot | null = null;

  if (uploadedPpt?.sourceDeckId) {
    const storedDeck = await resolveStoredPptDeck(uploadedPpt.sourceDeckId);
    if (storedDeck?.ext === '.pptx') {
      preview = await extractPptxPreviewFromFile({
        filePath: storedDeck.filePath,
        language: args.draft.language,
        sourceName: uploadedPpt.sourceName,
        fallbackTitle: args.classroomTitle || 'Uploaded PPT',
      });
    }
  }

  return {
    ppt: {
      id: uploadedPpt?.sourceDeckId || null,
      outputUrl: uploadedPpt?.sourceUrl || '',
      slideCount: null,
      source: 'uploaded',
      sourceName: uploadedPpt?.sourceName || 'Uploaded PPT',
    },
    preview,
  };
}

async function processPptTask(task: PptGenerationTask, meta: PptTaskMeta) {
  let current = task;
  const language = meta.draft.language;
  try {
    current = await updateTask(current, {
      status: 'running',
      stage: 'llm',
      progress: 18,
      message: pickText(language, '正在生成结构化幻灯片内容...', 'Generating structured slide content...'),
    }, meta);

    if (meta.draft.uploadedPpt?.sourceUrl) {
      current = await updateTask(current, {
        stage: 'preview',
        progress: 82,
        message: pickText(language, '正在提取上传 PPT 的预览内容...', 'Extracting preview from uploaded PPT...'),
      }, meta);

      const uploaded = await withTimeout(
        resolveUploadedPptPreview({ draft: meta.draft, classroomTitle: meta.classroomTitle }),
        TASK_TIMEOUT_MS,
        pickText(language, 'PPT 预览提取', 'PPT preview extraction'),
      );

      await updateTask(current, {
        status: 'completed',
        stage: 'done',
        progress: 100,
        message: pickText(language, '预览已就绪。', 'Preview ready.'),
        result: {
          ...uploaded,
        },
      }, meta);
      return;
    }

    // Heartbeat: increment progress every 10 s while the LLM call is in flight
    // so the frontend never appears frozen at 18%.
    let heartbeatProgress = current.progress;
    const llmHeartbeat = setInterval(() => {
      heartbeatProgress = Math.min(heartbeatProgress + 4, 56);
      updateTask(current, { progress: heartbeatProgress }, meta).catch(() => undefined);
    }, 10_000);

    let structuredDeck;
    try {
      structuredDeck = await withTimeout(
        generateStructuredDeckByLlm({
          draft: meta.draft,
          classroomTitle: meta.classroomTitle,
        }),
        TASK_TIMEOUT_MS,
        pickText(language, 'LLM 结构化内容生成', 'LLM deck generation'),
      );
    } finally {
      clearInterval(llmHeartbeat);
    }

    current = await updateTask(current, {
      stage: 'pptx',
      progress: 62,
      message: pickText(language, '正在写入 PPTX 文件...', 'Writing PPTX file...'),
    }, meta);

    const deck = await withTimeout(
      generateVideoPptDeck(structuredDeck),
      TASK_TIMEOUT_MS,
      pickText(language, 'PPTX 写入', 'PPTX write'),
    );

    current = await updateTask(current, {
      stage: 'preview',
      progress: 86,
      message: pickText(language, '正在准备预览幻灯片...', 'Preparing preview slides...'),
    }, meta);

    const preview: PptPreviewSnapshot = {
      title: structuredDeck.title,
      language: structuredDeck.language,
      slides: structuredDeck.slides.map((slide) => ({
        kind: slide.kind,
        chapterTitle: slide.chapterTitle,
        title: slide.title,
        bullets: slide.bullets,
        narration: slide.narration,
        visual: slide.visual,
      })),
    };

    await updateTask(current, {
      status: 'completed',
      stage: 'done',
      progress: 100,
      message: pickText(language, '预览已就绪。', 'Preview ready.'),
      result: {
        ppt: {
          id: deck.deckId,
          outputUrl: deck.outputUrl,
          slideCount: deck.slideCount,
          source: 'generated',
          sourceName: `${structuredDeck.title}.pptx`,
        },
        preview,
      },
    }, meta);
  } catch (error) {
    await updateTask(current, {
      status: 'failed',
      stage: 'done',
      progress: Math.max(current.progress, 12),
      error: error instanceof Error
        ? error.message
        : pickText(language, 'PPT 生成失败。', 'PPT generation failed.'),
      message: pickText(language, '生成失败。', 'Generation failed.'),
    }, meta);
  } finally {
    runningTaskIds.delete(task.id);
  }
}

function enqueuePptTask(task: PptGenerationTask, meta: PptTaskMeta) {
  pptTaskQueue = pptTaskQueue
    .catch(() => undefined)
    .then(() => processPptTask(task, meta));
  return pptTaskQueue;
}

export async function submitPptGenerationTask(input: {
  draft: CourseDraft;
  classroomTitle: string;
  providerSettings?: ProviderSettings;
  requestKey?: string;
}): Promise<PptGenerationTask> {
  const lookupKeys = resolvePptTaskLookupKeys(input);
  const inFlightCreation = lookupKeys
    .map((lookupKey) => taskCreationPromises.get(lookupKey))
    .find((promise): promise is Promise<PptGenerationTask> => Boolean(promise));
  if (inFlightCreation) {
    return inFlightCreation;
  }

  const creationPromise = (async () => {
    const reusableTask = await findReusablePptGenerationTask(input);
    if (reusableTask) {
      return reusableTask;
    }

    const language = input.draft.language;
    const taskId = createPptTaskId();
    const now = Date.now();
    const task: PptGenerationTask = {
      id: taskId,
      status: 'queued',
      progress: 5,
      stage: 'init',
      message: pickText(language, '正在排队生成任务...', 'Queueing generation task...'),
      createdAt: now,
      updatedAt: now,
    };

    const meta: PptTaskMeta = {
      draft: input.draft,
      classroomTitle: input.classroomTitle,
      providerSettings: input.providerSettings,
    };

    setCachedPptTask(taskId, task);
    setCachedPptTaskMeta(taskId, meta);
    for (const lookupKey of lookupKeys) {
      setCachedPptTaskFingerprint(lookupKey, taskId);
      await setPersistedPptTaskFingerprint(lookupKey, taskId);
    }
    await savePersistedPptTaskState(task, meta);

    runningTaskIds.add(taskId);
    void enqueuePptTask(task, meta);

    return task;
  })();

  for (const lookupKey of lookupKeys) {
    taskCreationPromises.set(lookupKey, creationPromise);
  }

  try {
    return await creationPromise;
  } finally {
    for (const lookupKey of lookupKeys) {
      if (taskCreationPromises.get(lookupKey) === creationPromise) {
        taskCreationPromises.delete(lookupKey);
      }
    }
  }
}

export async function getPptGenerationTask(taskId: string): Promise<PptGenerationTask | null> {
  let current = getCachedPptTask(taskId);
  let meta = getCachedPptTaskMeta(taskId);
  const persisted = await loadPersistedPptTaskState(taskId);
  if (!persisted?.task && !current) return null;

  // Persisted state is the source of truth across route invocations/processes.
  // Always prefer newer persisted snapshots to avoid stale progress (e.g. stuck at 5%).
  if (persisted?.task) {
    const shouldUsePersisted = !current || (persisted.task.updatedAt ?? 0) >= (current.updatedAt ?? 0);
    if (shouldUsePersisted) {
      current = persisted.task;
      setCachedPptTask(taskId, current);
    }
  }

  if (persisted?.meta) {
    meta = persisted.meta;
    setCachedPptTaskMeta(taskId, meta);
  }

  if (!current) {
    return null;
  }

  if (
    meta
    && (current.status === 'queued' || current.status === 'running')
    && !runningTaskIds.has(taskId)
  ) {
    runningTaskIds.add(taskId);
    void enqueuePptTask(current, meta);
  }

  return current;
}
