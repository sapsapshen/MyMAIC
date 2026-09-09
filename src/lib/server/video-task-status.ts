import { readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import type { VideoGenerationTask } from '@/lib/types';
import {
  getCachedVideoTask,
  getCachedVideoTaskMeta,
  loadPersistedTaskState,
  savePersistedTaskState,
  setCachedVideoTask,
  setCachedVideoTaskMeta,
  VIDEO_OUTPUT_DIR,
} from '@/lib/server/video-task-state';

const DEBUG_ENV_PATH = `${process.cwd()}/.dbg/video-84-failure.env`;

// #region debug-point D:task-status-helper
function reportVideo84Debug(
  hypothesisId: 'A' | 'B' | 'C' | 'D' | 'E',
  location: string,
  msg: string,
  data?: Record<string, unknown>,
) {
  // Guard: skip debug I/O in production unless explicitly enabled
  if (!process.env.DEBUG_VIDEO_84_FAILURE) return;
  let url = 'http://127.0.0.1:7777/event';
  let sessionId = 'video-84-failure';
  try {
    const env = readFileSync(DEBUG_ENV_PATH, 'utf8');
    url = env.match(/^DEBUG_SERVER_URL=(.+)$/m)?.[1] || url;
    sessionId = env.match(/^DEBUG_SESSION_ID=(.+)$/m)?.[1] || sessionId;
  } catch {}
  void fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId,
      runId: 'post-fix',
      hypothesisId,
      location,
      msg: `[DEBUG] ${msg}`,
      data,
      ts: Date.now(),
    }),
  }).catch(() => undefined);
}
// #endregion

async function reconcileCompletedLocalOutput(task: VideoGenerationTask | null) {
  if (!task) {
    return null;
  }

  if (
    task.status !== 'running'
    || task.mode !== 'local-ppt-slideshow'
    || task.stage !== 'concat'
    || task.progress < 99
    || !/render complete/i.test(task.stageMessage ?? '')
  ) {
    return null;
  }

  const outputPath = path.join(VIDEO_OUTPUT_DIR, `${task.id}.mp4`);
  let outputStats;
  try {
    outputStats = await stat(outputPath);
  } catch {
    return null;
  }

  if (outputStats.size <= 0) {
    return null;
  }

  return {
    ...task,
    status: 'completed' as const,
    progress: 100,
    stage: 'done',
    outputUrl: `/api/video-generation/output/${task.id}`,
    updatedAt: Date.now(),
    error: undefined,
  };
}

export async function getVideoGenerationTask(taskId: string): Promise<VideoGenerationTask | null> {
  let current = getCachedVideoTask(taskId);
  let meta = getCachedVideoTaskMeta(taskId);
  let persisted = await loadPersistedTaskState(taskId);

  // Persisted state is the source of truth across route invocations/processes.
  // Always prefer newer persisted snapshots to avoid stale in-memory progress (e.g. stuck at 10%).
  if (persisted?.task) {
    const shouldUsePersisted = !current || (persisted.task.updatedAt ?? 0) > (current.updatedAt ?? 0);
    if (shouldUsePersisted) {
      current = persisted.task;
      setCachedVideoTask(taskId, current);
    }
  }

  if (persisted?.meta) {
    const shouldUsePersistedMeta = !meta || (persisted.task?.updatedAt ?? 0) >= (current?.updatedAt ?? 0);
    if (shouldUsePersistedMeta) {
      meta = persisted.meta;
      setCachedVideoTaskMeta(taskId, meta);
    }
  }

  if (!current) {
    if (persisted?.task) {
      current = persisted.task;
      setCachedVideoTask(taskId, current);
    }
    if (persisted?.meta) {
      meta = persisted.meta;
      setCachedVideoTaskMeta(taskId, meta);
    }
  }

  if (current?.status === 'completed' || current?.status === 'failed') {
    return current;
  }

  // Local slideshow rendering persists progress in the background. Always prefer the newest persisted snapshot.
  persisted = await loadPersistedTaskState(taskId);
  if (persisted?.task && (persisted.task.updatedAt ?? 0) >= (current?.updatedAt ?? 0)) {
    current = persisted.task;
    setCachedVideoTask(taskId, current);
  }

  if (persisted?.meta) {
    meta = persisted.meta;
    setCachedVideoTaskMeta(taskId, meta);
  }

  const recoveredTask = await reconcileCompletedLocalOutput(current ?? null);
  if (recoveredTask) {
    // #region debug-point D:reconcile-completed-output
    reportVideo84Debug('D', 'src/lib/server/video-task-status.ts:reconcile-completed-output', 'Recovered completed video task from output artifact.', {
      taskId,
      previousStatus: current?.status,
      previousStage: current?.stage,
      recoveredStatus: recoveredTask.status,
      recoveredStage: recoveredTask.stage,
    });
    // #endregion
    current = recoveredTask;
    meta = {
      ...(meta ?? { mode: 'local-ppt-slideshow' as const }),
      outputUrl: recoveredTask.outputUrl,
    };
    setCachedVideoTask(taskId, recoveredTask);
    setCachedVideoTaskMeta(taskId, meta);
    await savePersistedTaskState(recoveredTask, meta);
    return recoveredTask;
  }

  if (current && (current.status === 'failed' || current.status === 'completed' || current.stage === 'concat')) {
    // #region debug-point D:get-video-task-terminal
    reportVideo84Debug('D', 'src/lib/server/video-task-status.ts:getVideoGenerationTask', 'Returned video task snapshot to polling route.', {
      taskId,
      status: current.status,
      stage: current.stage,
      progress: current.progress,
      activeEngine: current.activeEngine,
      error: current.error,
    });
    // #endregion
  }

  return current ?? null;
}
