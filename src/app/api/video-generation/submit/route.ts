import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { buildVideoPromptConstraints, resolveVideoPrompt } from '@/lib/prompt-mapping';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import {
  buildLocalVideoPptFromPrompt,
  DEFAULT_VIDEO_DURATION_SEC,
  MAX_VIDEO_DURATION_SEC,
  MIN_VIDEO_DURATION_SEC,
  normalizeUploadedPptInput,
  normalizeVideoPptInput,
  resolveLocalTtsPreflight,
  resolveMediaToolchainPreflight,
  SEC_PER_STAGE,
  toNoPptMaterialMessage,
  validatePptSourceReadiness,
  videoGenerationSubmitBodySchema,
  type VideoGenerationSubmitBody,
} from '@/lib/server/video-generation-submit-utils';
import type { CourseDraft } from '@/lib/types';

const DEBUG_ENV_PATH = `${process.cwd()}/.dbg/video-84-failure.env`;

// #region debug-point A:submit-route-helper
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

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'video-generation-submit', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({ key: 'video-generation-submit', identifier: ip, limit: 15, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const body = await parseJsonBody<VideoGenerationSubmitBody>(request);
  const parsedBody = videoGenerationSubmitBodySchema.safeParse(body || {});
  if (!parsedBody.success) {
    return jsonError(
      requestId,
      'Invalid request payload for video generation submit.',
      400,
      'VIDEO_SUBMIT_INVALID_PAYLOAD',
      {
        issues: parsedBody.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      logContext,
    );
  }
  const payload = parsedBody.data;

  const uploadedPpt = normalizeUploadedPptInput(payload.uploadedPpt, payload.ppt, payload.draft as CourseDraft | undefined);
  const providedPpt = normalizeVideoPptInput(payload.ppt);
  const language = payload.draft?.language || payload.ppt?.language || 'zh-CN';

  const contentPrompt = String(payload.prompt || resolveVideoPrompt(payload.draft as CourseDraft | undefined) || '').trim();
  const videoPrompt = buildVideoPromptConstraints(payload.draft?.language || providedPpt?.language).trim();
  if (!contentPrompt && !providedPpt?.slides.length) {
    return jsonError(requestId, 'Missing video prompt', 400, 'MISSING_VIDEO_PROMPT', undefined, logContext);
  }

  const requestedDuration = typeof payload.duration === 'number' && Number.isFinite(payload.duration) && payload.duration > 0
    ? payload.duration
    : undefined;
  const normalizedStageCount = typeof payload.stageCount === 'number' && Number.isFinite(payload.stageCount)
    ? Math.max(1, Math.floor(payload.stageCount))
    : undefined;
  const inferredStageCount = normalizedStageCount ?? providedPpt?.slides.length;
  const stageBasedDuration = inferredStageCount ? inferredStageCount * SEC_PER_STAGE : undefined;
  const envDurationRaw = Number(process.env.VIDEO_GENERATION_DEFAULT_DURATION_SEC);
  const envDuration = Number.isFinite(envDurationRaw) && envDurationRaw > 0 ? envDurationRaw : undefined;
  const rawDurationSec = requestedDuration ?? stageBasedDuration ?? envDuration ?? DEFAULT_VIDEO_DURATION_SEC;
  const effectiveDurationSec = Math.min(MAX_VIDEO_DURATION_SEC, Math.max(rawDurationSec, MIN_VIDEO_DURATION_SEC));

  if (uploadedPpt) {
    if (uploadedPpt.sourceKind !== 'uploaded' && uploadedPpt.sourceKind !== 'generated') {
      return jsonError(
        requestId,
        'Invalid PPT source kind for video generation.',
        400,
        'VIDEO_PPT_SOURCE_INVALID',
        undefined,
        logContext,
      );
    }

    const sourceValidation = await validatePptSourceReadiness(uploadedPpt);
    if (!sourceValidation.ok) {
      return jsonError(
        requestId,
        toNoPptMaterialMessage(language),
        400,
        'VIDEO_PPT_SOURCE_NOT_READY',
        { reason: sourceValidation.reason },
        logContext,
      );
    }
  }

  const normalizedPpt = providedPpt || buildLocalVideoPptFromPrompt({
    prompt: contentPrompt,
    language,
    slideCount: Math.max(1, Math.round(effectiveDurationSec / SEC_PER_STAGE)),
    title: payload.ppt?.title,
  });

  if (!normalizedPpt?.slides.length) {
    return jsonError(
      requestId,
      language === 'zh-CN'
        ? '无法从当前提示词构建本地视频页面。'
        : language === 'es-ES'
          ? 'No se pudieron construir diapositivas locales a partir del prompt actual.'
          : 'Unable to build local video slides from the current prompt.',
      400,
      'VIDEO_LOCAL_SLIDES_REQUIRED',
      undefined,
      logContext,
    );
  }

  const tts = await resolveLocalTtsPreflight({ providerSettings: payload.providerSettings });
  if (!tts.hasRequestedProvider) {
    const edgeCommandMissing = !tts.edgeRuntime.commandExists;
    return jsonError(
      requestId,
      language === 'zh-CN'
        ? edgeCommandMissing
          ? `Edge TTS 命令行不可用（${tts.edgeRuntime.edgeTtsCommand}）。请在服务器上安装 edge-tts：pip install edge-tts。`
          : 'Edge TTS 运行时不可用。请确认 edge-tts 已安装且可访问 speech.platform.bing.com。'
        : edgeCommandMissing
          ? `Edge TTS command is not available (${tts.edgeRuntime.edgeTtsCommand}). Install edge-tts on the server: pip install edge-tts.`
          : 'Edge TTS runtime is not ready. Ensure edge-tts is installed and can reach speech.platform.bing.com.',
      400,
      'VIDEO_TTS_EDGE_RUNTIME_MISSING',
      { providerId: 'edge-tts', runtime: tts.edgeRuntime },
      logContext,
    );
  }

  const toolchain = resolveMediaToolchainPreflight();
  if (!toolchain.ok) {
    return jsonError(
      requestId,
      language === 'zh-CN'
        ? `媒体工具链不可用：缺少 ${toolchain.missing.join(', ')}。请在服务器上安装（apt-get install ffmpeg）或设置 FFMPEG_PATH/FFPROBE_PATH 环境变量。`
        : language === 'es-ES'
          ? `Cadena de herramientas multimedia no disponible: falta ${toolchain.missing.join(', ')}. Instale en el servidor (apt-get install ffmpeg) o configure FFMPEG_PATH/FFPROBE_PATH.`
          : `Media toolchain unavailable: missing ${toolchain.missing.join(', ')}. Install on the server (apt-get install ffmpeg) or set FFMPEG_PATH/FFPROBE_PATH env vars.`,
      503,
      'VIDEO_MEDIA_TOOLCHAIN_MISSING',
      { missing: toolchain.missing, warnings: toolchain.warnings },
      logContext,
    );
  }
  for (const w of toolchain.warnings) {
    console.warn('[video-generation/submit] media toolchain warning:', w);
  }

  try {
    const { submitLocalPptSlideshowTask } = await import('@/lib/server/local-ppt-video');
    const task = await submitLocalPptSlideshowTask(
      {
        title: normalizedPpt.title,
        language: normalizedPpt.language,
        slides: normalizedPpt.slides,
        sourceDeckId: uploadedPpt?.sourceDeckId,
      },
      {
        prompt: videoPrompt,
        tts: {
          providerId: 'edge-tts',
          pythonCommand: payload.providerSettings?.ttsPythonCommand,
          cliPath: payload.providerSettings?.ttsCliPath,
          modelDir: payload.providerSettings?.ttsModelDir,
          device: payload.providerSettings?.ttsDevice,
          mirror: payload.providerSettings?.ttsMirror,
          nfe: payload.providerSettings?.ttsNfe,
          guidanceMethod: payload.providerSettings?.ttsGuidanceMethod,
          guidanceStrength: payload.providerSettings?.ttsGuidanceStrength,
          seed: payload.providerSettings?.ttsSeed,
          timeoutMs: payload.providerSettings?.ttsTimeoutMs,
        },
      },
    );

    // #region debug-point A:submit-route-success
    reportVideo84Debug('A', 'src/app/api/video-generation/submit/route.ts:submit-success', 'Local slideshow task accepted.', {
      requestId,
      taskId: task.id,
      status: task.status,
      stage: task.stage,
      progress: task.progress,
      slideCount: normalizedPpt.slides.length,
      hasUploadedPpt: Boolean(uploadedPpt?.sourceDeckId),
    });
    // #endregion

    return jsonSuccess(requestId, {
      task,
      ppt: uploadedPpt
        ? {
            id: uploadedPpt.sourceDeckId || null,
            outputUrl: uploadedPpt.sourceUrl,
            slideCount: normalizedPpt?.slides.length ?? null,
            source: uploadedPpt.sourceKind,
          }
        : {
            id: null,
            outputUrl: '',
            slideCount: normalizedPpt.slides.length,
            source: 'generated',
          },
    }, 200, {
      ...logContext,
      mode: task.mode,
      activeEngine: task.activeEngine,
      renderEngine: task.renderEngine,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Video generation submit failed.';

    // #region debug-point D:submit-route-failure
    reportVideo84Debug('D', 'src/app/api/video-generation/submit/route.ts:submit-failure', 'Local slideshow submit threw before task creation.', {
      requestId,
      error: message,
      title: normalizedPpt.title,
      slideCount: normalizedPpt.slides.length,
      hasUploadedPpt: Boolean(uploadedPpt?.sourceDeckId),
    });
    // #endregion

    return jsonError(
      requestId,
      'Local video generation submit failed.',
      502,
      'VIDEO_LOCAL_SUBMIT_FAILED',
      { detail: message },
      logContext,
    );
  }
}
