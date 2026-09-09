import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { CourseDraft, PptGenerationTask, ProviderSettings } from '@/lib/types';

export interface PptTaskMeta {
  draft: CourseDraft;
  classroomTitle: string;
  providerSettings?: ProviderSettings;
}

interface PersistedPptTaskState {
  task: PptGenerationTask;
  meta?: PptTaskMeta;
}

type PersistedPptFingerprintState = Record<string, string>;

const PPT_TMP_DIR = path.join('.tmp', 'video-generation');
const PPT_STATE_DIR = path.join(PPT_TMP_DIR, 'ppt-state');
const PPT_FINGERPRINT_INDEX_PATH = path.join(PPT_STATE_DIR, 'fingerprints.json');

const pptTaskStore = new Map<string, PptGenerationTask>();
const pptTaskMetaStore = new Map<string, PptTaskMeta>();
const pptTaskFingerprintStore = new Map<string, string>();

function getTaskStatePath(taskId: string) {
  return path.join(PPT_STATE_DIR, `${taskId}.json`);
}

async function loadPersistedFingerprintState(): Promise<PersistedPptFingerprintState> {
  try {
    const raw = await fs.readFile(PPT_FINGERPRINT_INDEX_PATH, 'utf8');
    const parsed = JSON.parse(raw) as PersistedPptFingerprintState;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function savePersistedFingerprintState(state: PersistedPptFingerprintState) {
  await fs.mkdir(PPT_STATE_DIR, { recursive: true });
  await fs.writeFile(PPT_FINGERPRINT_INDEX_PATH, JSON.stringify(state), 'utf8');
}

export function getCachedPptTask(taskId: string) {
  return pptTaskStore.get(taskId);
}

export function getCachedPptTaskMeta(taskId: string) {
  return pptTaskMetaStore.get(taskId);
}

export function setCachedPptTask(taskId: string, task: PptGenerationTask) {
  pptTaskStore.set(taskId, task);
}

export function setCachedPptTaskMeta(taskId: string, meta: PptTaskMeta) {
  pptTaskMetaStore.set(taskId, meta);
}

export function getCachedPptTaskIdByFingerprint(fingerprint: string) {
  return pptTaskFingerprintStore.get(fingerprint);
}

export async function getPersistedPptTaskIdByFingerprint(fingerprint: string) {
  const state = await loadPersistedFingerprintState();
  const taskId = state[fingerprint];
  if (taskId) {
    pptTaskFingerprintStore.set(fingerprint, taskId);
  }
  return taskId;
}

export function setCachedPptTaskFingerprint(fingerprint: string, taskId: string) {
  pptTaskFingerprintStore.set(fingerprint, taskId);
}

export async function setPersistedPptTaskFingerprint(fingerprint: string, taskId: string) {
  const state = await loadPersistedFingerprintState();
  state[fingerprint] = taskId;
  pptTaskFingerprintStore.set(fingerprint, taskId);
  await savePersistedFingerprintState(state);
}

export function clearCachedPptTaskFingerprint(fingerprint: string, taskId?: string) {
  if (taskId && pptTaskFingerprintStore.get(fingerprint) !== taskId) {
    return;
  }
  pptTaskFingerprintStore.delete(fingerprint);
}

export async function clearPersistedPptTaskFingerprint(fingerprint: string, taskId?: string) {
  const state = await loadPersistedFingerprintState();
  if (taskId && state[fingerprint] !== taskId) {
    return;
  }
  delete state[fingerprint];
  pptTaskFingerprintStore.delete(fingerprint);
  await savePersistedFingerprintState(state);
}

export async function savePersistedPptTaskState(task: PptGenerationTask, meta?: PptTaskMeta) {
  await fs.mkdir(PPT_STATE_DIR, { recursive: true });
  const payload: PersistedPptTaskState = { task, meta };
  await fs.writeFile(getTaskStatePath(task.id), JSON.stringify(payload), 'utf8');
}

export async function loadPersistedPptTaskState(taskId: string): Promise<PersistedPptTaskState | null> {
  try {
    const raw = await fs.readFile(getTaskStatePath(taskId), 'utf8');
    const parsed = JSON.parse(raw) as PersistedPptTaskState;
    if (!parsed?.task?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}
