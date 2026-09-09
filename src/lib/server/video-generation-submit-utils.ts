import { z } from 'zod';
import { resolveStoredPptDeck } from '@/lib/server/pptx-preview-extractor';
import type { CourseDraft } from '@/lib/types';
import { spawnSync } from 'node:child_process';

export const MIN_VIDEO_DURATION_SEC = 28;
export const MAX_VIDEO_DURATION_SEC = 35;
export const DEFAULT_VIDEO_DURATION_SEC = 32;
export const SEC_PER_STAGE = 5;

export interface VideoPptSlideInput {
  title?: string;
  bullets?: string[];
  narration?: string;
}

export interface VideoPptInput {
  title?: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  sourceKind?: 'uploaded' | 'generated';
  sourceUrl?: string;
  sourceName?: string;
  sourceDeckId?: string;
  slides?: VideoPptSlideInput[];
}

export interface UploadedPptInput {
  sourceUrl?: string;
  sourceName?: string;
  sourceDeckId?: string;
}

export interface NormalizedUploadedPpt {
  sourceKind: 'uploaded' | 'generated';
  sourceUrl: string;
  sourceName: string;
  sourceDeckId?: string;
}

export interface NormalizedVideoPptSlide {
  title: string;
  bullets: string[];
  narration: string;
}

export interface NormalizedVideoPpt {
  title: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  slides: NormalizedVideoPptSlide[];
}

function splitPromptIntoSentences(prompt: string) {
  const normalized = String(prompt || '')
    .replace(/\r\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return [] as string[];

  const parts = (normalized
    .match(/[^。！？.!?；;:：]+[。！？.!?；;:：]?/g)
    ?.map((part) => part.trim().replace(/[。！？.!?；;:：]+$/g, '').trim())
    .filter(Boolean)) ?? [];

  return parts.length > 0 ? parts : [normalized];
}

function chunkSentences(sentences: string[], chunkCount: number) {
  const count = Math.max(1, Math.min(chunkCount, sentences.length));
  const baseSize = Math.floor(sentences.length / count);
  const remainder = sentences.length % count;
  let cursor = 0;

  return Array.from({ length: count }, (_, index) => {
    const sliceSize = baseSize + (index < remainder ? 1 : 0);
    const chunk = sentences.slice(cursor, cursor + sliceSize);
    cursor += sliceSize;
    return chunk;
  }).filter((chunk) => chunk.length > 0);
}

function derivePromptDeckTitle(prompt: string, language: 'zh-CN' | 'en-US' | 'es-ES') {
  const trimmed = String(prompt || '').trim();
  if (!trimmed) {
    return language === 'zh-CN'
      ? '本地视频草稿'
      : language === 'es-ES'
        ? 'Borrador de video local'
        : 'Local Video Draft';
  }

  return trimmed.length > 32 ? `${trimmed.slice(0, 32)}...` : trimmed;
}

export function buildLocalVideoPptFromPrompt(args: {
  prompt: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  slideCount?: number;
  title?: string;
}): NormalizedVideoPpt | null {
  const prompt = String(args.prompt || '').trim();
  if (!prompt) return null;

  const sentences = splitPromptIntoSentences(prompt);
  if (sentences.length === 0) return null;

  const chunks = chunkSentences(sentences, Math.max(1, args.slideCount || sentences.length));
  const slides = chunks.slice(0, 20).map((chunk, index) => {
    const narration = chunk.join(args.language === 'zh-CN' ? '。' : '. ').trim();
    const bullets = chunk.slice(0, 6).map((line) => line.trim()).filter(Boolean);
    const title = bullets[0]
      ? (bullets[0].length > 28 ? `${bullets[0].slice(0, 28)}...` : bullets[0])
      : args.language === 'zh-CN'
        ? `第 ${index + 1} 页`
        : args.language === 'es-ES'
          ? `Diapositiva ${index + 1}`
          : `Slide ${index + 1}`;

    return {
      title,
      bullets,
      narration: narration || title,
    };
  });

  if (slides.length === 0) return null;

  return {
    title: String(args.title || '').trim() || derivePromptDeckTitle(prompt, args.language),
    language: args.language,
    slides,
  };
}

export function toNoPptMaterialMessage(language: 'zh-CN' | 'en-US' | 'es-ES') {
  return language === 'zh-CN'
    ? '没有视频素材（PPTX）。请先完成 PPTX 预览生成，或上传 PPT/PPTX 后再生成视频。'
    : language === 'es-ES'
      ? 'No hay material de video (PPTX). Completa primero la vista previa de PPTX o sube un PPT/PPTX antes de generar el video.'
      : 'No video material (PPTX). Please finish PPTX preview generation or upload a PPT/PPTX before generating video.';
}

export function extractDeckIdFromPptUrl(url: string) {
  const match = String(url || '').trim().match(/^\/api\/video-generation\/ppt\/([^/?#]+)/i);
  return match?.[1] || '';
}

export async function validatePptSourceReadiness(
  ppt: NormalizedUploadedPpt,
): Promise<{ ok: boolean; reason?: string }> {
  const sourceDeckId = String(ppt.sourceDeckId || '').trim();
  const sourceUrl = String(ppt.sourceUrl || '').trim();

  if (!sourceUrl) {
    return { ok: false, reason: 'missing-source-url' };
  }

  if (ppt.sourceKind === 'uploaded') {
    if (sourceDeckId) {
      const resolved = await resolveStoredPptDeck(sourceDeckId);
      if (!resolved) {
        return { ok: false, reason: 'uploaded-deck-not-found' };
      }
    }
    return { ok: true };
  }

  if (!sourceDeckId) {
    return { ok: false, reason: 'generated-missing-deck-id' };
  }

  const deckIdFromUrl = extractDeckIdFromPptUrl(sourceUrl);
  if (!deckIdFromUrl || deckIdFromUrl !== sourceDeckId) {
    return { ok: false, reason: 'generated-url-deck-mismatch' };
  }

  const resolved = await resolveStoredPptDeck(sourceDeckId);
  if (!resolved) {
    return { ok: false, reason: 'generated-deck-not-found' };
  }

  return { ok: true };
}

export function normalizeUploadedPptInput(
  uploaded: UploadedPptInput | undefined,
  ppt: VideoPptInput | undefined,
  draft: CourseDraft | undefined,
): NormalizedUploadedPpt | null {
  const sourceUrlRaw = String(
    uploaded?.sourceUrl
      || ppt?.sourceUrl
      || draft?.uploadedPpt?.sourceUrl
      || '',
  ).trim();
  if (!sourceUrlRaw) return null;

  const sourceName = String(
    uploaded?.sourceName
      || ppt?.sourceName
      || draft?.uploadedPpt?.sourceName
      || 'PPT source',
  ).trim() || 'PPT source';
  const sourceDeckIdExplicit = String(
    uploaded?.sourceDeckId
      || ppt?.sourceDeckId
      || draft?.uploadedPpt?.sourceDeckId
      || '',
  ).trim();
  const sourceDeckIdFromUrl = extractDeckIdFromPptUrl(sourceUrlRaw);
  const sourceDeckId = sourceDeckIdExplicit || sourceDeckIdFromUrl || undefined;
  const sourceKind = uploaded?.sourceUrl || draft?.uploadedPpt?.sourceUrl
    ? 'uploaded'
    : (ppt?.sourceKind === 'generated' ? 'generated' : 'uploaded');

  return {
    sourceKind,
    sourceUrl: sourceUrlRaw,
    sourceName,
    sourceDeckId,
  };
}

export function normalizeVideoPptInput(ppt: VideoPptInput | undefined): NormalizedVideoPpt | null {
  if (!ppt || !Array.isArray(ppt.slides)) return null;

  const slides = ppt.slides
    .slice(0, 20)
    .map((slide, index) => {
      const title = String(slide?.title || '').trim() || `Slide ${index + 1}`;
      const bullets = Array.isArray(slide?.bullets)
        ? slide.bullets.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 6)
        : [];
      const narration = String(slide?.narration || '').trim();

      if (!title && bullets.length === 0 && !narration) return null;

      return {
        title,
        bullets,
        narration,
      };
    })
    .filter((slide): slide is NormalizedVideoPptSlide => Boolean(slide));

  if (slides.length === 0) return null;

  return {
    title: String(ppt.title || '').trim() || 'Classroom Deck',
    language: ppt.language === 'zh-CN' || ppt.language === 'en-US' || ppt.language === 'es-ES'
      ? ppt.language
      : 'zh-CN',
    slides,
  };
}

export function resolveMediaToolchainPreflight(): { ok: boolean; missing: string[]; warnings: string[] } {
  const missing: string[] = [];
  const warnings: string[] = [];

  for (const tool of ['ffmpeg', 'ffprobe'] as const) {
    const envKey = tool.toUpperCase() + '_PATH';
    const cmd = process.env[envKey] || tool;
    const res = spawnSync(cmd, ['-version'], { stdio: 'ignore', timeout: 5000 });
    const err = res.error as NodeJS.ErrnoException | undefined;
    if (err?.code === 'ENOENT') {
      missing.push(tool);
    } else if (res.status !== 0 && !err) {
      warnings.push(`${tool} returned exit code ${res.status} (${cmd})`);
    }
  }

  return { ok: missing.length === 0, missing, warnings };
}

export async function resolveLocalTtsPreflight(body: {
  providerSettings?: {
    ttsProviderId?: string;
    ttsPythonCommand?: string;
    ttsCliPath?: string;
    ttsModelDir?: string;
    ttsDevice?: 'auto' | 'cuda' | 'cpu';
    ttsMirror?: 'huggingface' | 'hf-mirror';
    ttsNfe?: number;
    ttsGuidanceMethod?: 'cfg' | 'apg';
    ttsGuidanceStrength?: number;
    ttsSeed?: number;
    ttsTimeoutMs?: number;
  };
}) {
  const { getEdgeTTSRuntimeCapabilities } = await import('@/lib/server/edge-tts');
  const { getGTTSRuntimeCapabilities } = await import('@/lib/server/gtts');

  const edgeRuntime = getEdgeTTSRuntimeCapabilities({
    timeoutMs: body?.providerSettings?.ttsTimeoutMs,
  });
  const gttsRuntime = getGTTSRuntimeCapabilities();

  // Preflight passes if EITHER engine is available (fallback chain: edge-tts → gTTS)
  const hasAnyTts = edgeRuntime.enabled || gttsRuntime.enabled;
  const providerId = edgeRuntime.enabled ? 'edge-tts' : 'gtts';

  return {
    providerId,
    hasRequestedProvider: hasAnyTts,
    hasMinimum: false,
    minimumRuntime: {
      enabled: false,
    },
    hasEdge: edgeRuntime.enabled,
    edgeRuntime,
    hasGtts: gttsRuntime.enabled,
    gttsRuntime,
  };
}

export function buildExistingPptPromptBlock(
  pptSource: NormalizedUploadedPpt,
  language: 'zh-CN' | 'en-US' | 'es-ES' = 'zh-CN',
): string {
  const zhRules = pptSource.sourceKind === 'uploaded'
    ? [
        '以下为用户上传PPT，必须严格以该文件为唯一来源。',
        '禁止进入“自动生成PPT”流程，禁止改写、增删、重排原文。',
        '只允许添加高亮、焦点移动、翻页转场，并按PPT原文进行温柔舒缓女声旁白。',
        '禁止出现人物、讲师或角色形象。',
      ].join(' ')
    : [
        '以下为平台已生成并经确认的PPT，必须严格复用该文件，不允许再次生成新的PPT版本。',
        '禁止改写、增删、重排原文。',
        '只允许添加高亮、焦点移动、翻页转场，并按PPT原文进行温柔舒缓女声旁白。',
        '禁止出现人物、讲师或角色形象。',
      ].join(' ');

  const enRules = pptSource.sourceKind === 'uploaded'
    ? [
        'The following deck is user-uploaded and must be treated as the only source of truth.',
        'Do not enter any auto PPT generation stage, and do not rewrite, add, remove, or reorder original text.',
        'Only add highlight effects, focus movement, page-turn transitions, and narration in a gentle calm female voice based on original PPT text.',
        'Do not show any human presenter or character.',
      ].join(' ')
    : [
        'The following deck was already generated and approved by the platform preview flow. Reuse this exact file and do not generate a new PPT version.',
        'Do not rewrite, add, remove, or reorder original text.',
        'Only add highlight effects, focus movement, page-turn transitions, and narration in a gentle calm female voice based on original PPT text.',
        'Do not show any human presenter or character.',
      ].join(' ');

  const esRules = pptSource.sourceKind === 'uploaded'
    ? [
        'El siguiente deck fue subido por el usuario y debe tratarse como la unica fuente de verdad.',
        'No entres en ninguna etapa de generacion automatica de PPT y no reescribas, agregues, elimines ni reordenes el texto original.',
        'Solo agrega resaltados, movimiento de foco, transiciones de pagina y narracion con voz femenina suave basada en el texto original del PPT.',
        'No muestres presentadores ni personajes humanos.',
      ].join(' ')
    : [
        'El siguiente deck ya fue generado y aprobado por el flujo de vista previa de la plataforma. Reutiliza exactamente este archivo y no generes una nueva version de PPT.',
        'No reescribas, agregues, elimines ni reordenes el texto original.',
        'Solo agrega resaltados, movimiento de foco, transiciones de pagina y narracion con voz femenina suave basada en el texto original del PPT.',
        'No muestres presentadores ni personajes humanos.',
      ].join(' ');

  return [
    'PPT_INPUT_BEGIN',
    `Deck source: ${pptSource.sourceKind}`,
    `Deck name: ${pptSource.sourceName}`,
    pptSource.sourceDeckId ? `Deck id: ${pptSource.sourceDeckId}` : '',
    `Deck file url: ${pptSource.sourceUrl}`,
    `Rules: ${language === 'zh-CN' ? zhRules : language === 'es-ES' ? esRules : enRules}`,
    'PPT_INPUT_END',
  ].filter(Boolean).join('\n');
}

const videoPptSlideSchema = z.object({
  title: z.string().optional(),
  bullets: z.array(z.string()).optional(),
  narration: z.string().optional(),
}).passthrough();

const videoPptSchema = z.object({
  title: z.string().optional(),
  language: z.enum(['zh-CN', 'en-US', 'es-ES']).optional(),
  sourceKind: z.enum(['uploaded', 'generated']).optional(),
  sourceUrl: z.string().optional(),
  sourceName: z.string().optional(),
  sourceDeckId: z.string().optional(),
  slides: z.array(videoPptSlideSchema).optional(),
}).passthrough();

const uploadedPptSchema = z.object({
  sourceUrl: z.string().optional(),
  sourceName: z.string().optional(),
  sourceDeckId: z.string().optional(),
}).passthrough();

const providerSettingsSchema = z.object({
  generationProvider: z.string().optional(),
  openaiApiKey: z.string().optional(),
  openaiBaseUrl: z.string().optional(),
  openaiModel: z.string().optional(),
  ttsProviderId: z.string().optional(),
  ttsPythonCommand: z.string().optional(),
  ttsCliPath: z.string().optional(),
  ttsModelDir: z.string().optional(),
  ttsDevice: z.enum(['auto', 'cuda', 'cpu']).optional(),
  ttsMirror: z.enum(['huggingface', 'hf-mirror']).optional(),
  ttsNfe: z.number().finite().optional(),
  ttsGuidanceMethod: z.enum(['cfg', 'apg']).optional(),
  ttsGuidanceStrength: z.number().finite().optional(),
  ttsSeed: z.number().int().optional(),
  ttsTimeoutMs: z.number().finite().optional(),
}).passthrough();

export const videoGenerationSubmitBodySchema = z.object({
  draft: z.any().optional(),
  prompt: z.string().optional(),
  stageCount: z.number().finite().optional(),
  ppt: videoPptSchema.optional(),
  uploadedPpt: uploadedPptSchema.optional(),
  aspectRatio: z.enum(['16:9', '1:1', '9:16']).optional(),
  duration: z.number().finite().optional(),
  resolution: z.enum(['480p', '720p', '1080p']).optional(),
  providerSettings: providerSettingsSchema.optional(),
}).passthrough();

export type VideoGenerationSubmitBody = z.infer<typeof videoGenerationSubmitBodySchema>;
