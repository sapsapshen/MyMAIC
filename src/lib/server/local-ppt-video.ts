import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { VideoGenerationTask } from '@/lib/types';
import { renderRemotionComposition } from '@/lib/server/remotion-render';
import type { SlideshowProps, SlideData, SlideTheme } from '@/components/remotion-composition/src/types';
import { buildLipSyncManifest } from '@/lib/server/lip-sync-analyze';
import {
  clearCachedVideoTaskFingerprint,
  getCachedVideoTask,
  getCachedVideoTaskIdByFingerprint,
  loadPersistedTaskState,
  savePersistedTaskState,
  setCachedVideoTask,
  setCachedVideoTaskFingerprint,
  setCachedVideoTaskMeta,
  type VideoTaskMeta,
  VIDEO_OUTPUT_DIR,
  VIDEO_TMP_DIR,
} from '@/lib/server/video-task-state';
import {
  type MinimumTTSRuntimeOptions,
} from '@/lib/server/minimum-tts';
import { buildSlideNarrationScript, normalizeNarrationText } from '@/lib/server/tts-text';

interface LocalPptSlide {
  title: string;
  bullets: string[];
  narration: string;
}

interface LocalPptDocument {
  title: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  slides: LocalPptSlide[];
  sourceDeckId?: string;
}

interface LocalTtsOptions extends MinimumTTSRuntimeOptions {
  providerId?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
  openaiVoice?: string;
}

const VIDEO_WIDTH = 1280;
const VIDEO_HEIGHT = 720;
const VIDEO_FPS = 30;
const SLIDE_GAP_SEC = 0.8;
const REUSABLE_VIDEO_TASK_MAX_AGE_MS = 15 * 60_000;
const DEFAULT_COMMAND_TIMEOUT_MS = 10 * 60_000;
const DEFAULT_CONCAT_TIMEOUT_MS = 30 * 60_000;
const STAGE_HEARTBEAT_INTERVAL_MS = 1_000;
const DEBUG_ENV_PATH = path.join(process.cwd(), '.dbg', 'video-84-failure.env');

// #region debug-point A:local-video-helper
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

function toBoolean(value: string | undefined, fallback = false) {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (!normalized) return fallback;
  if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false;
  return fallback;
}

function toPositiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value || '');
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function getConcatRenderTimeoutMs() {
  return Math.max(
    DEFAULT_COMMAND_TIMEOUT_MS,
    toPositiveInteger(process.env.LOCAL_PPT_CONCAT_TIMEOUT_MS, DEFAULT_CONCAT_TIMEOUT_MS),
  );
}

function shouldExtractDeckSnapshots() {
  return toBoolean(process.env.LOCAL_PPT_ENABLE_DECK_SNAPSHOT, false);
}

function shouldAllowOfficeSnapshotExtraction() {
  // Office-backed conversion can surface desktop-visible app processes on macOS.
  // Keep it blocked unless the operator explicitly opts into the unsafe path.
  return toBoolean(process.env.LOCAL_PPT_ALLOW_UNSAFE_OFFICE_SNAPSHOT, false);
}

interface SlideCompositionTheme {
  canvas: string;
  card: string;
  accent: string;
  text: string;
  subtext: string;
  footer: string;
}

const SLIDE_COMPOSITION_THEMES: SlideCompositionTheme[] = [
  {
    canvas: '0xF4F7FB',
    card: '0xFFFFFF',
    accent: '0x2563EB',
    text: '0x0F172A',
    subtext: '0x334155',
    footer: '0xE0ECFF',
  },
  {
    canvas: '0xFFF7ED',
    card: '0xFFFDF8',
    accent: '0xEA580C',
    text: '0x431407',
    subtext: '0x7C2D12',
    footer: '0xFFEDD5',
  },
  {
    canvas: '0xF3FAF7',
    card: '0xFFFFFF',
    accent: '0x0F766E',
    text: '0x134E4A',
    subtext: '0x285E61',
    footer: '0xD9F99D',
  },
];

type LocalVideoStage =
  | 'prepare'
  | 'snapshot'
  | 'slide-image'
  | 'slide-tts'
  | 'slide-encode'
  | 'concat';

function resolveActiveEngineForStage(stage: LocalVideoStage) {
  switch (stage) {
    case 'prepare':
      return 'local-workspace' as const;
    case 'snapshot':
      return 'deck-snapshot' as const;
    case 'slide-image':
    case 'slide-encode':
      return 'local-compositor' as const;
    case 'slide-tts':
      return 'edge-tts' as const;
    case 'concat':
      return 'remotion' as const;
    default:
      return 'local-workspace' as const;
  }
}

interface SlideRenderJob {
  index: number;
  slide: LocalPptSlide;
  imagePath: string;
  audioPath: string;
  segmentPath: string;
  snapshotImage?: string;
}

interface CommandRunOptions {
  onStdoutLine?: (line: string) => void;
  env?: NodeJS.ProcessEnv;
}

function buildStageMessage(
  language: LocalPptDocument['language'],
  stage: LocalVideoStage,
  slideIndex?: number,
  totalSlides?: number,
) {
  const pageText = typeof slideIndex === 'number' && typeof totalSlides === 'number'
    ? ` (${slideIndex + 1}/${totalSlides})`
    : '';

  if (language === 'zh-CN') {
    switch (stage) {
      case 'prepare':
        return '准备视频渲染环境';
      case 'snapshot':
        return '提取 PPT 页面快照';
      case 'slide-image':
        return `构建 Remotion 页面场景${pageText}`;
      case 'slide-tts':
        return `合成页面旁白${pageText}`;
      case 'slide-encode':
        return `准备 Remotion 资源${pageText}`;
      case 'concat':
        return '使用 Remotion 渲染最终视频（此阶段可能持续数分钟）';
      default:
        return '视频生成中';
    }
  }

  if (language === 'es-ES') {
    switch (stage) {
      case 'prepare':
        return 'Preparando entorno de render';
      case 'snapshot':
        return 'Extrayendo capturas de diapositivas';
      case 'slide-image':
        return `Construyendo escenas Remotion${pageText}`;
      case 'slide-tts':
        return `Sintetizando narracion${pageText}`;
      case 'slide-encode':
        return `Preparando recursos de Remotion${pageText}`;
      case 'concat':
        return 'Renderizando el video final con Remotion (esta fase puede tardar varios minutos)';
      default:
        return 'Generando video';
    }
  }

  switch (stage) {
    case 'prepare':
      return 'Preparing render workspace';
    case 'snapshot':
      return 'Extracting PPT slide snapshots';
    case 'slide-image':
      return `Building Remotion scene${pageText}`;
    case 'slide-tts':
      return `Synthesizing narration${pageText}`;
    case 'slide-encode':
      return `Preparing Remotion assets${pageText}`;
    case 'concat':
      return 'Rendering the final video with Remotion (this stage can take several minutes)';
    default:
      return 'Generating video';
  }
}
function resolveSlideshowTtsOptions(ttsOptions?: LocalTtsOptions): LocalTtsOptions {
  return {
    ...ttsOptions,
    providerId: ttsOptions?.providerId || 'edge-tts',
    seed: ttsOptions?.seed ?? 1024,
    nfe: ttsOptions?.nfe ?? 6,
    guidanceMethod: ttsOptions?.guidanceMethod ?? 'apg',
    guidanceStrength: ttsOptions?.guidanceStrength ?? 4,
  };
}

function sanitizeFileSegment(value: string) {
  return value
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
}

function createTaskId(title: string) {
  const base = sanitizeFileSegment(title) || 'ppt-video';
  return `ppt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}`;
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

function createVideoTaskFingerprint(ppt: LocalPptDocument, ttsOptions?: LocalTtsOptions) {
  return createHash('sha1').update(stableStringify({ ppt, ttsOptions })).digest('hex');
}

async function findReusableVideoTask(ppt: LocalPptDocument, ttsOptions?: LocalTtsOptions) {
  const fingerprint = createVideoTaskFingerprint(ppt, ttsOptions);
  const existingTaskId = getCachedVideoTaskIdByFingerprint(fingerprint);
  if (!existingTaskId) {
    return null;
  }

  const existingTask = getCachedVideoTask(existingTaskId)
    ?? (await loadPersistedTaskState(existingTaskId))?.task
    ?? null;

  if (!existingTask) {
    clearCachedVideoTaskFingerprint(fingerprint, existingTaskId);
    return null;
  }

  if (!existingTask.mode || !existingTask.activeEngine || !existingTask.renderEngine) {
    clearCachedVideoTaskFingerprint(fingerprint, existingTask.id);
    return null;
  }

  const ageMs = Date.now() - existingTask.updatedAt;
  if (existingTask.status === 'failed' || ageMs > REUSABLE_VIDEO_TASK_MAX_AGE_MS) {
    clearCachedVideoTaskFingerprint(fingerprint, existingTask.id);
    return null;
  }

  setCachedVideoTask(existingTask.id, existingTask);
  return existingTask;
}

function sanitizeCaptionArtifacts(value: string, language: LocalPptDocument['language']) {
  const cleaned = String(value || '')
    .normalize('NFC')
    .replace(/[\uFFFD□▢▣◻◼◽]/g, ' ')
    .replace(/(?<=[。！？.!?；;:：])\s*口(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return normalizeNarrationText(cleaned, language) || cleaned;
}
function getSofficeCommand() {
  return process.env.SOFFICE_PATH || 'soffice';
}

function getPdftoppmCommand() {
  return process.env.PDFTOPPM_PATH || 'pdftoppm';
}

function parseNumericSuffix(fileName: string, fallback: number) {
  const match = fileName.match(/-(\d+)\.png$/i);
  return match ? Number.parseInt(match[1], 10) : fallback;
}

function resolveSlideTheme(index: number) {
  return SLIDE_COMPOSITION_THEMES[index % SLIDE_COMPOSITION_THEMES.length];
}

async function renderSlideSnapshotsFromDeck(
  sourceDeckId: string,
  workDir: string,
  options?: { safeHeadless?: boolean },
) {
  const { resolveStoredPptDeck } = await import('@/lib/server/pptx-preview-extractor');
  const resolved = await resolveStoredPptDeck(sourceDeckId);
  if (!resolved) return [] as string[];

  const sofficeCmd = getSofficeCommand();
  const deckFileName = path.basename(resolved.filePath);
  const deckBaseName = path.parse(deckFileName).name;
  const pdfPath = path.join(workDir, `${deckBaseName}.pdf`);
  const imagePrefix = path.join(workDir, 'deck-slide');

  let sofficeArgs = [
    '--headless',
    '--convert-to',
    'pdf',
    '--outdir',
    workDir,
    resolved.filePath,
  ];
  let commandEnv: NodeJS.ProcessEnv | undefined;

  if (options?.safeHeadless) {
    // Safe fallback: isolated LO profile + the headless svp plugin keeps the
    // conversion off the desktop, so it does not need the unsafe Office opt-in.
    const profileDir = path.join(workDir, `soffice-profile-${Date.now()}`);
    await fs.mkdir(profileDir, { recursive: true });
    sofficeArgs = [
      `-env:UserInstallation=${pathToFileURL(profileDir).href}`,
      ...sofficeArgs,
    ];
    commandEnv = { ...process.env, SAL_USE_VCLPLUGIN: 'svp' };
  }

  await runCommand(sofficeCmd, sofficeArgs, undefined, undefined, { env: commandEnv });

  await fs.access(pdfPath);

  return renderSlideSnapshotsFromPdf(pdfPath, workDir, 'deck-slide');
}

/**
 * pdftoppm-only path: turn an already available PDF into PNG page images
 * without invoking soffice at all. Used as the fallback when Office conversion
 * is disabled or unavailable but a source PDF is already on disk.
 */
async function renderSlideSnapshotsFromPdf(pdfPath: string, workDir: string, prefixName = 'pdf-slide') {
  const imagePrefix = path.join(workDir, prefixName);
  await runCommand(getPdftoppmCommand(), [
    '-png',
    '-r',
    '180',
    pdfPath,
    imagePrefix,
  ]);

  const files = await fs.readdir(workDir);
  const pattern = new RegExp(`^${prefixName}-\\d+\\.png$`, 'i');
  return files
    .filter((name) => pattern.test(name))
    .sort((a, b) => parseNumericSuffix(a, 0) - parseNumericSuffix(b, 0))
    .map((name) => path.join(workDir, name));
}

/** Look for an existing source PDF so pdftoppm can run without soffice. */
async function findExistingDeckPdf(sourceDeckId: string, workDir: string): Promise<string | null> {
  const { resolveStoredPptDeck } = await import('@/lib/server/pptx-preview-extractor');
  const resolved = await resolveStoredPptDeck(sourceDeckId);
  if (!resolved) return null;

  const deckBaseName = path.parse(path.basename(resolved.filePath)).name;
  const candidates = [
    path.join(workDir, `${deckBaseName}.pdf`),
    path.join(path.dirname(resolved.filePath), `${sourceDeckId}.pdf`),
    path.join(path.dirname(resolved.filePath), `${deckBaseName}.pdf`),
  ];

  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Keep probing the next candidate.
    }
  }
  return null;
}

/** Last-resort page frame: a structured slide card instead of an abstract placeholder. */
function buildTextSlideFrame(
  slide: LocalPptSlide,
  index: number,
  language: LocalPptDocument['language'],
): string {
  const theme = resolveSlideTheme(index);
  const accent = hexColorFromTheme(theme.accent);
  const escapeXml = (value: string) => value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

  const lines = (slide.bullets.length > 0 ? slide.bullets : [slide.narration])
    .slice(0, 5)
    .map((bullet, bulletIndex) => {
      const safe = escapeXml(String(bullet).slice(0, 60));
      return `<text x="64" y="${272 + bulletIndex * 56}" font-size="24" fill="#334155" font-family="sans-serif">${safe}</text>`;
    })
    .join('');
  const label = language === 'zh-CN' ? `第 ${index + 1} 页` : `Slide ${index + 1}`;

  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">',
    `<rect width="960" height="540" fill="#ffffff"/>`,
    `<rect x="0" y="0" width="960" height="12" fill="${accent}"/>`,
    `<text x="64" y="96" font-size="20" font-weight="700" fill="${accent}" font-family="sans-serif">${escapeXml(label)}</text>`,
    `<text x="64" y="170" font-size="40" font-weight="700" fill="#0f172a" font-family="sans-serif">${escapeXml(String(slide.title).slice(0, 44))}</text>`,
    `<line x1="64" y1="212" x2="896" y2="212" stroke="#e2e8f0" stroke-width="2"/>`,
    lines,
    '</svg>',
  ].join('');

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function hexColorFromTheme(value: string) {
  return value.startsWith('0x') ? `#${value.slice(2)}` : value;
}

/** Materialize every slide's page image at `imagePath` so it can be composed reliably. */
async function materializeSlideImages(args: {
  jobs: SlideRenderJob[];
  snapshotImages: string[];
  language: LocalPptDocument['language'];
}) {
  for (const job of args.jobs) {
    const source = args.snapshotImages[job.index];
    if (source) {
      try {
        if (path.resolve(source) !== path.resolve(job.imagePath)) {
          await fs.copyFile(source, job.imagePath);
        }
        job.snapshotImage = job.imagePath;
        continue;
      } catch (error) {
        console.warn(`[local-ppt-video] Failed to materialize slide image ${job.imagePath}:`, error);
      }
    }
    job.snapshotImage = buildTextSlideFrame(job.slide, job.index, args.language);
  }
}

function mapRemotionProgressToTaskProgress(percent: number) {
  return Math.max(84, Math.min(99, 84 + Math.round((percent / 100) * 15)));
}



async function runCommand(
  command: string,
  args: string[],
  cwd?: string,
  timeoutMs?: number,
  options?: CommandRunOptions,
) {
  await new Promise<void>((resolve, reject) => {
    const envTimeoutMs = Number(process.env.LOCAL_PPT_COMMAND_TIMEOUT_MS || '');
    const commandTimeoutMs = Math.max(
      5_000,
      timeoutMs ?? (Number.isFinite(envTimeoutMs) && envTimeoutMs > 0 ? envTimeoutMs : DEFAULT_COMMAND_TIMEOUT_MS),
    );
    const child = spawn(command, args, {
      cwd,
      env: options?.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const timeoutHandle = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`${command} timed out after ${commandTimeoutMs}ms.`));
    }, commandTimeoutMs);

    let stdoutBuffer = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdoutBuffer += chunk.toString();
      const parts = stdoutBuffer.split(/\r|\n/);
      stdoutBuffer = parts.pop() ?? '';
      for (const part of parts) {
        options?.onStdoutLine?.(part);
      }
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 12000) {
        stderr = stderr.slice(-12000);
      }
    });

    child.on('error', (error) => {
      clearTimeout(timeoutHandle);
      reject(new Error(`Failed to execute ${command}: ${error.message}`));
    });

    child.on('close', (code) => {
      clearTimeout(timeoutHandle);
      if (stdoutBuffer.trim()) {
        options?.onStdoutLine?.(stdoutBuffer);
      }
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${command} exited with code ${code}. ${stderr.trim()}`));
    });
  });
}

function buildSlideCaptionText(slide: LocalPptSlide, language: LocalPptDocument['language']) {
  return sanitizeCaptionArtifacts(buildSlideNarrationText(slide, language), language);
}

async function synthesizeNarrationAudio(slide: LocalPptSlide, language: LocalPptDocument['language'], outputPath: string, options?: LocalTtsOptions) {
  const finalText = buildSlideNarrationText(slide, language);
  const { synthesizeSpeechToFile } = await import('@/lib/server/tts-providers');

  await synthesizeSpeechToFile({
    providerId: options?.providerId,
    text: finalText,
    outputPath,
    language,
    runtimeOptions: options,
  });
}

function buildSlideNarrationText(slide: LocalPptSlide, language: LocalPptDocument['language']) {
  return buildSlideNarrationScript({
    title: slide.title,
    bullets: slide.bullets,
    narration: slide.narration,
    language,
  }) || (language === 'zh-CN' ? '本页内容讲解。' : language === 'es-ES' ? 'Explicacion de esta diapositiva.' : 'Explanation for this slide.');
}
async function probeMediaDurationSec(mediaPath: string) {
  const ffprobeCmd = process.env.FFPROBE_PATH || 'ffprobe';

  return await new Promise<number>((resolve, reject) => {
    const child = spawn(ffprobeCmd, [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      mediaPath,
    ], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (error) => {
      reject(new Error(`Failed to execute ${ffprobeCmd}: ${error.message}`));
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`${ffprobeCmd} exited with code ${code}. ${stderr.trim()}`));
        return;
      }

      const duration = Number.parseFloat(stdout.trim());
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error(`Unable to read media duration from ${mediaPath}.`));
        return;
      }

      resolve(duration);
    });
  });
}



/** Read "5 分钟 / 5 minutes / 5-minute" out of the generation prompt. */
export function parseTargetDurationSec(prompt: string | undefined): number | undefined {
  const match = String(prompt || '').match(/(\d{1,3}(?:\.\d+)?)[\s-]*(?:分钟|分|minutes?|min\b)/i);
  if (!match) return undefined;
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return Math.min(3600, Math.max(60, Math.round(value * 60)));
}

async function buildRemotionInputProps(args: {
  ppt: LocalPptDocument;
  jobs: SlideRenderJob[];
  workDir: string;
  teacher?: {
    name: string;
    accentColor: string;
  };
  /** Hard ceiling from the prompt; the renderer trims instead of overrunning. */
  maxDurationSec?: number;
}): Promise<{ inputProps: SlideshowProps; totalDurationSec: number }> {
  const slideTimings: Array<{
    index: number;
    startSec: number;
    totalDurationSec: number;
    audioDurationSec: number;
    snapshotImage?: string;
    audioPath: string;
    slide: LocalPptSlide;
  }> = [];

  let currentStartSec = 0;
  for (const job of args.jobs) {
    const audioDurationSec = await probeMediaDurationSec(job.audioPath);
    const totalDurationSec = Math.max(2.8, audioDurationSec + SLIDE_GAP_SEC);
    slideTimings.push({
      index: job.index,
      startSec: currentStartSec,
      totalDurationSec,
      audioDurationSec,
      snapshotImage: job.snapshotImage,
      audioPath: job.audioPath,
      slide: job.slide,
    });
    currentStartSec += totalDurationSec;
  }

  // Honor the requested lesson length. Speech is generated per slide before
  // this point, so the only safe trim is a timeline cut: keep whole slides
  // until the ceiling and clamp the slide that crosses it. Audio is trimmed to
  // the same duration by the composition, so the video never runs past the
  // duration the teacher asked for.
  if (args.maxDurationSec && slideTimings.length > 0) {
    const kept: typeof slideTimings = [];
    for (const timing of slideTimings) {
      if (timing.startSec >= args.maxDurationSec - 0.5) break;
      const remaining = args.maxDurationSec - timing.startSec;
      if (timing.totalDurationSec > remaining) {
        kept.push({
          ...timing,
          totalDurationSec: Math.max(1.5, remaining),
          audioDurationSec: Math.min(timing.audioDurationSec, Math.max(1.5, remaining)),
        });
        break;
      }
      kept.push(timing);
    }
    if (kept.length) slideTimings.splice(0, slideTimings.length, ...kept);
  }

  const totalDurationSec = slideTimings.length > 0
    ? slideTimings[slideTimings.length - 1].startSec + slideTimings[slideTimings.length - 1].totalDurationSec
    : 3;
  const totalDurationFrames = Math.ceil(totalDurationSec * VIDEO_FPS);

  const lipSyncManifest = await buildLipSyncManifest({
    fps: VIDEO_FPS,
    segments: slideTimings.map((timing) => ({
      slideIndex: timing.index,
      startSec: timing.startSec,
      audioDurationSec: timing.audioDurationSec,
      wavPath: timing.audioPath,
    })),
  });
  const slides: SlideData[] = slideTimings.map((timing) => {
    const theme = resolveSlideTheme(timing.index);
    const title = String(timing.slide.title || '').trim() || `Slide ${timing.index + 1}`;
    const bullets = timing.slide.bullets.length > 0 ? timing.slide.bullets.slice(0, 6) : ['(No bullet points)'];
    const narration = buildSlideCaptionText(timing.slide, args.ppt.language) || title;
    const kicker = args.ppt.language === 'zh-CN'
      ? `第 ${timing.index + 1} 页 / 共 ${slideTimings.length} 页`
      : args.ppt.language === 'es-ES'
        ? `Pagina ${timing.index + 1} de ${slideTimings.length}`
        : `Slide ${timing.index + 1} of ${slideTimings.length}`;
    const startFrame = Math.round(timing.startSec * VIDEO_FPS);
    const durationFrames = Math.round(timing.totalDurationSec * VIDEO_FPS);
    const audioStartFrame = startFrame;
    const audioDurationFrames = Math.round(timing.audioDurationSec * VIDEO_FPS);
    const lipSyncSegment = lipSyncManifest.segments.find((segment) => segment.slideIndex === timing.index);

    const slideTheme: SlideTheme = {
      canvas: theme.canvas,
      card: theme.card,
      accent: theme.accent,
      text: theme.text,
      subtext: theme.subtext,
      footer: theme.footer,
    };

    return {
      id: `slide-${timing.index + 1}`,
      index: timing.index,
      title,
      bullets,
      narration,
      kicker,
      audioSrc: timing.audioPath,
      snapshotImage: timing.snapshotImage,
      startFrame,
      durationFrames,
      audioStartFrame,
      audioDurationFrames,
      lipSyncOpenness: lipSyncSegment?.frames ?? [],
      theme: slideTheme,
      language: args.ppt.language,
      totalSlides: slideTimings.length,
    };
  });

  const teacher = args.teacher ?? {
    name: args.ppt.language === 'zh-CN' ? '林老师' : args.ppt.language === 'es-ES' ? 'Prof. Lin' : 'Ms. Lin',
    accentColor: '#2563EB',
  };

  const inputProps: SlideshowProps = {
    title: args.ppt.title,
    language: args.ppt.language,
    slides,
    totalDurationFrames,
    width: VIDEO_WIDTH,
    height: VIDEO_HEIGHT,
    fps: VIDEO_FPS,
    teacher,
  };

  return { inputProps, totalDurationSec };
}

async function updateTask(task: VideoGenerationTask, meta: VideoTaskMeta) {
  setCachedVideoTask(task.id, task);
  setCachedVideoTaskMeta(task.id, meta);
  try {
    await savePersistedTaskState(task, meta);
    if (task.stage === 'concat' || task.status === 'failed' || task.status === 'completed') {
      // #region debug-point A:update-task-persisted
      reportVideo84Debug('A', 'src/lib/server/local-ppt-video.ts:update-task', 'Video task state persisted.', {
        taskId: task.id,
        status: task.status,
        stage: task.stage,
        progress: task.progress,
        activeEngine: task.activeEngine,
        error: task.error,
      });
      // #endregion
    }
  } catch (error) {
    // #region debug-point A:update-task-persist-failed
    reportVideo84Debug('A', 'src/lib/server/local-ppt-video.ts:update-task-error', 'Persisting video task state failed.', {
      taskId: task.id,
      status: task.status,
      stage: task.stage,
      progress: task.progress,
      error: error instanceof Error ? error.message : String(error),
    });
    // #endregion
    throw error;
  }
}

async function buildSlideshowInBackground(
  task: VideoGenerationTask,
  ppt: LocalPptDocument,
  meta: VideoTaskMeta,
  ttsOptions?: LocalTtsOptions,
) {
  const workDir = path.join(VIDEO_TMP_DIR, task.id);
  const outputPath = path.join(VIDEO_OUTPUT_DIR, `${task.id}.mp4`);
  const targetDurationSec = parseTargetDurationSec(task.prompt);

  try {
    let taskUpdateChain = Promise.resolve();
    let currentTask = task;
    const enqueueTaskUpdate = async (patch: Partial<VideoGenerationTask>) => {
      taskUpdateChain = taskUpdateChain.then(async () => {
        currentTask = {
          ...currentTask,
          ...patch,
          updatedAt: Date.now(),
        };
        await updateTask(currentTask, meta);
      });
      await taskUpdateChain;
      task = currentTask;
    };

    const preparingTask: VideoGenerationTask = {
      ...task,
      status: 'running',
      progress: Math.max(task.progress, 10),
      stage: 'prepare',
      stageMessage: buildStageMessage(ppt.language, 'prepare'),
      activeEngine: resolveActiveEngineForStage('prepare'),
      updatedAt: Date.now(),
    };
    await updateTask(preparingTask, meta);
    task = preparingTask;

    await fs.mkdir(workDir, { recursive: true });
    await fs.mkdir(VIDEO_OUTPUT_DIR, { recursive: true });

    const enableDeckSnapshots = shouldExtractDeckSnapshots();
    const allowOfficeSnapshotExtraction = shouldAllowOfficeSnapshotExtraction();
    let snapshotImages: string[] = [];
    if (ppt.sourceDeckId && enableDeckSnapshots && allowOfficeSnapshotExtraction) {
      const snapshotTask: VideoGenerationTask = {
        ...task,
        status: 'running',
        progress: Math.max(task.progress, 14),
        stage: 'snapshot',
        stageMessage: buildStageMessage(ppt.language, 'snapshot'),
        activeEngine: resolveActiveEngineForStage('snapshot'),
        updatedAt: Date.now(),
      };
      await updateTask(snapshotTask, meta);
      task = snapshotTask;

      let snapshotHeartbeat: ReturnType<typeof setInterval> | null = null;
      try {
        snapshotHeartbeat = setInterval(() => {
          void enqueueTaskUpdate({
            status: 'running',
            progress: Math.min(21, Math.max(task.progress + 1, 15)),
            stage: 'snapshot',
            stageMessage: buildStageMessage(ppt.language, 'snapshot'),
            activeEngine: resolveActiveEngineForStage('snapshot'),
          });
        }, STAGE_HEARTBEAT_INTERVAL_MS);

        snapshotImages = await renderSlideSnapshotsFromDeck(ppt.sourceDeckId, workDir);
      } catch (error) {
        snapshotImages = [];
        console.warn(`[local-ppt-video] Deck snapshot rendering failed for ${ppt.sourceDeckId}:`, error);
      } finally {
        if (snapshotHeartbeat) {
          clearInterval(snapshotHeartbeat);
        }
      }
    } else if (ppt.sourceDeckId) {
      console.info(
        '[local-ppt-video] Unsafe Office snapshot is disabled; trying safe headless / pdftoppm-only page images instead.',
      );
    }

    // Explicit fallback: the flags only gate the bare Office conversion. Slide
    // page images are still produced so the video never falls back to an
    // abstract placeholder. Prefer an existing PDF (pdftoppm, no soffice),
    // then a safe isolated-profile soffice conversion.
    if (ppt.sourceDeckId && snapshotImages.length === 0) {
      try {
        const existingPdf = await findExistingDeckPdf(ppt.sourceDeckId, workDir);
        if (existingPdf) {
          snapshotImages = await renderSlideSnapshotsFromPdf(existingPdf, workDir);
        }
      } catch (error) {
        console.warn(`[local-ppt-video] pdftoppm-only snapshot failed for ${ppt.sourceDeckId}:`, error);
      }
    }
    if (ppt.sourceDeckId && snapshotImages.length === 0) {
      try {
        snapshotImages = await renderSlideSnapshotsFromDeck(ppt.sourceDeckId, workDir, { safeHeadless: true });
      } catch (error) {
        console.warn(`[local-ppt-video] Safe headless snapshot failed for ${ppt.sourceDeckId}:`, error);
      }
    }

    const slideshowTtsOptions = resolveSlideshowTtsOptions(ttsOptions);
    const jobs: SlideRenderJob[] = ppt.slides.map((slide, index) => ({
      index,
      slide,
      imagePath: path.join(workDir, `slide-${index + 1}.png`),
      audioPath: path.join(workDir, `slide-${index + 1}.wav`),
      segmentPath: path.join(workDir, `segment-${index + 1}.mp4`),
    }));
    // Do not synthesize narration for slides that cannot fit: at ~30s per
    // slide, a 5-minute request can only use about 10 slides.
    if (targetDurationSec) {
      const maxJobs = Math.max(3, Math.ceil(targetDurationSec / 30));
      if (jobs.length > maxJobs) jobs.splice(maxJobs);
    }
    await materializeSlideImages({ jobs, snapshotImages, language: ppt.language });
    const totalSlides = jobs.length;
    const safeTotalSlides = Math.max(totalSlides, 1);

    for (const [slideIndex, job] of jobs.entries()) {
      const slideStartProgress = 22 + Math.round((slideIndex / safeTotalSlides) * 38);
      const slideEndProgress = 22 + Math.round(((slideIndex + 1) / safeTotalSlides) * 38);
      await enqueueTaskUpdate({
        status: 'running',
        progress: Math.max(task.progress, slideStartProgress),
        stage: 'slide-tts',
        stageMessage: buildStageMessage(ppt.language, 'slide-tts', slideIndex, totalSlides),
        activeEngine: resolveActiveEngineForStage('slide-tts'),
      });

      let ttsHeartbeat: ReturnType<typeof setInterval> | null = null;
      try {
        ttsHeartbeat = setInterval(() => {
          void enqueueTaskUpdate({
            status: 'running',
            progress: Math.min(slideEndProgress - 1, Math.max(task.progress + 1, slideStartProgress)),
            stage: 'slide-tts',
            stageMessage: buildStageMessage(ppt.language, 'slide-tts', slideIndex, totalSlides),
            activeEngine: resolveActiveEngineForStage('slide-tts'),
          });
        }, STAGE_HEARTBEAT_INTERVAL_MS);

        await synthesizeNarrationAudio(job.slide, ppt.language, job.audioPath, slideshowTtsOptions);
      } finally {
        if (ttsHeartbeat) {
          clearInterval(ttsHeartbeat);
        }
      }

      await enqueueTaskUpdate({
        status: 'running',
        progress: Math.max(task.progress, slideEndProgress),
        stage: 'slide-tts',
        stageMessage: buildStageMessage(ppt.language, 'slide-tts', slideIndex, totalSlides),
        activeEngine: resolveActiveEngineForStage('slide-tts'),
      });
    }

    await enqueueTaskUpdate({
      status: 'running',
      progress: Math.max(task.progress, 64),
      stage: 'slide-image',
      stageMessage: buildStageMessage(ppt.language, 'slide-image'),
      activeEngine: resolveActiveEngineForStage('slide-image'),
    });
    const { inputProps } = await buildRemotionInputProps({
      ppt,
      jobs,
      workDir,
      maxDurationSec: targetDurationSec,
    });

    await enqueueTaskUpdate({
      status: 'running',
      progress: Math.max(task.progress, 78),
      stage: 'slide-image',
      stageMessage: buildStageMessage(ppt.language, 'slide-image'),
      activeEngine: resolveActiveEngineForStage('slide-image'),
    });

    const concatTask: VideoGenerationTask = {
      ...task,
      status: 'running',
      progress: Math.max(task.progress, 84),
      stage: 'concat',
      stageMessage: buildStageMessage(ppt.language, 'concat'),
      activeEngine: resolveActiveEngineForStage('concat'),
      updatedAt: Date.now(),
    };
    await updateTask(concatTask, meta);
    task = concatTask;

    // #region debug-point C:concat-input-ready
    reportVideo84Debug('C', 'src/lib/server/local-ppt-video.ts:concat-input-ready', 'Prepared Remotion concat inputs.', {
      taskId: task.id,
      outputPath,
      workDir,
      slideCount: inputProps.slides.length,
      totalDurationFrames: inputProps.totalDurationFrames,
      fps: inputProps.fps,
      width: inputProps.width,
      height: inputProps.height,
      missingAudioCount: inputProps.slides.filter((slide) => !slide.audioSrc).length,
      snapshotCount: inputProps.slides.filter((slide) => Boolean(slide.snapshotImage)).length,
      timeoutMs: getConcatRenderTimeoutMs(),
    });
    // #endregion

    await renderRemotionComposition(inputProps, outputPath, async ({ percent, stage }) => {
      await enqueueTaskUpdate({
        status: 'running',
        progress: mapRemotionProgressToTaskProgress(percent),
        stage: 'concat',
        stageMessage: `${buildStageMessage(ppt.language, 'concat')} [Remotion ${percent}%: ${stage}]`,
        activeEngine: resolveActiveEngineForStage('concat'),
      });
    });

    const completedMeta: VideoTaskMeta = {
      ...meta,
      outputUrl: `/api/video-generation/output/${task.id}`,
    };
    const completedTask: VideoGenerationTask = {
      ...task,
      status: 'completed',
      progress: 100,
      stage: 'done',
      stageMessage: ppt.language === 'zh-CN' ? '视频生成完成' : ppt.language === 'es-ES' ? 'Video completado' : 'Video generation completed',
      activeEngine: 'remotion',
      outputUrl: completedMeta.outputUrl,
      updatedAt: Date.now(),
    };
    await updateTask(completedTask, completedMeta);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Local PPT slideshow generation failed.';
    const isConcatTimeout = task.stage === 'concat' && /timed out after/i.test(errorMessage);
    // #region debug-point D:background-failure
    reportVideo84Debug('D', 'src/lib/server/local-ppt-video.ts:buildSlideshowInBackground-catch', 'Background slideshow generation failed.', {
      taskId: task.id,
      stage: task.stage,
      progress: task.progress,
      outputPath,
      workDir,
      error: errorMessage,
    });
    // #endregion
    const failedTask: VideoGenerationTask = {
      ...task,
      status: 'failed',
      progress: Math.max(task.progress, 30),
      error: isConcatTimeout
        ? `${errorMessage} Final Remotion rendering did not finish before timeout. Increase LOCAL_PPT_CONCAT_TIMEOUT_MS for longer renders.`
        : errorMessage,
      updatedAt: Date.now(),
    };
    await updateTask(failedTask, meta);
  }
}

export async function submitLocalPptSlideshowTask(
  ppt: LocalPptDocument,
  options?: {
    prompt?: string;
    tts?: LocalTtsOptions;
  },
): Promise<VideoGenerationTask> {
  if (!ppt.slides.length) {
    throw new Error('No PPT slides available for slideshow video generation.');
  }

  const requestedPrompt = String(options?.prompt || '').trim();
  const reusableTask = await findReusableVideoTask(ppt, options?.tts);
  if (reusableTask) {
    if (requestedPrompt && reusableTask.prompt !== requestedPrompt) {
      const refreshedTask: VideoGenerationTask = {
        ...reusableTask,
        prompt: requestedPrompt,
        updatedAt: Date.now(),
      };
      await updateTask(refreshedTask, { mode: 'local-ppt-slideshow' });
      return refreshedTask;
    }
    return reusableTask;
  }

  const taskId = createTaskId(ppt.title);
  const fingerprint = createVideoTaskFingerprint(ppt, options?.tts);
  const now = Date.now();
  const task: VideoGenerationTask = {
    id: taskId,
    status: 'running',
    progress: 10,
    stage: 'prepare',
    stageMessage: buildStageMessage(ppt.language, 'prepare'),
    mode: 'local-ppt-slideshow',
    activeEngine: resolveActiveEngineForStage('prepare'),
    renderEngine: 'remotion',
    prompt: requestedPrompt || `Local slideshow render for ${ppt.title}`,
    createdAt: now,
    updatedAt: now,
  };

  const meta: VideoTaskMeta = {
    mode: 'local-ppt-slideshow',
  };

  setCachedVideoTaskFingerprint(fingerprint, taskId);
  await updateTask(task, meta);
  // #region debug-point A:task-created
  reportVideo84Debug('A', 'src/lib/server/local-ppt-video.ts:submitLocalPptSlideshowTask', 'Created local slideshow task.', {
    taskId,
    title: ppt.title,
    language: ppt.language,
    slideCount: ppt.slides.length,
    hasSourceDeckId: Boolean(ppt.sourceDeckId),
  });
  // #endregion
  void buildSlideshowInBackground(task, ppt, meta, options?.tts);
  return task;
}
