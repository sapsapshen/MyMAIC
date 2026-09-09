import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { VideoGenerationTask } from '@/lib/types';

export interface VideoTaskMeta {
  mode: 'local-ppt-slideshow';
  outputUrl?: string;
}

export interface PersistedVideoTaskState {
  task: VideoGenerationTask;
  meta?: VideoTaskMeta;
}

export const VIDEO_TMP_DIR = path.join(os.tmpdir(), 'mymaic', 'video-generation');
export const VIDEO_OUTPUT_DIR = path.join(VIDEO_TMP_DIR, 'outputs');
export const VIDEO_STATE_DIR = path.join(VIDEO_TMP_DIR, 'state');

const videoTaskStore = new Map<string, VideoGenerationTask>();
const videoTaskMetaStore = new Map<string, VideoTaskMeta>();
const videoTaskFingerprintStore = new Map<string, string>();

function getTaskStatePath(taskId: string) {
  return path.join(VIDEO_STATE_DIR, `${taskId}.json`);
}

export function getCachedVideoTask(taskId: string) {
  return videoTaskStore.get(taskId);
}

export function getCachedVideoTaskMeta(taskId: string) {
  return videoTaskMetaStore.get(taskId);
}

export function setCachedVideoTask(taskId: string, task: VideoGenerationTask) {
  videoTaskStore.set(taskId, task);
}

export function setCachedVideoTaskMeta(taskId: string, meta: VideoTaskMeta) {
  videoTaskMetaStore.set(taskId, meta);
}

export function getCachedVideoTaskIdByFingerprint(fingerprint: string) {
  return videoTaskFingerprintStore.get(fingerprint);
}

export function setCachedVideoTaskFingerprint(fingerprint: string, taskId: string) {
  videoTaskFingerprintStore.set(fingerprint, taskId);
}

export function clearCachedVideoTaskFingerprint(fingerprint: string, taskId?: string) {
  if (taskId && videoTaskFingerprintStore.get(fingerprint) !== taskId) {
    return;
  }
  videoTaskFingerprintStore.delete(fingerprint);
}

export async function savePersistedTaskState(task: VideoGenerationTask, meta?: VideoTaskMeta) {
  await fs.mkdir(VIDEO_STATE_DIR, { recursive: true });
  const payload: PersistedVideoTaskState = { task, meta };
  await fs.writeFile(getTaskStatePath(task.id), JSON.stringify(payload), 'utf8');
}

export async function loadPersistedTaskState(taskId: string): Promise<PersistedVideoTaskState | null> {
  try {
    const raw = await fs.readFile(getTaskStatePath(taskId), 'utf8');
    const parsed = JSON.parse(raw) as PersistedVideoTaskState;
    if (!parsed?.task?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}
