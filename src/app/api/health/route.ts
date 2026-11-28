import { getASRProviderCapabilities } from '@/lib/server/asr-providers';
import { getTTSProviderCapabilities } from '@/lib/server/tts-providers';
import { normalizeProviderSettings } from '@/lib/provider-settings';
import { createRequestId, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { hasPaidTeacherAccess, isAdminSubject } from '@/lib/account';
import { NextRequest } from 'next/server';
import type { ProviderSettings } from '@/lib/types';

function getCapabilities(providerSettings?: ProviderSettings) {
  const asrOptions = providerSettings
    ? {
        providerId: providerSettings.asr.providerId,
        openaiApiKey: providerSettings.asr.openaiApiKey,
        openaiBaseUrl: providerSettings.asr.openaiBaseUrl,
        openaiModel: providerSettings.asr.openaiModel,
        timeoutMs: providerSettings.asr.timeoutMs,
      }
    : undefined;

  const ttsOptions = providerSettings
    ? {
        providerId: providerSettings.tts.providerId,
        openaiApiKey: providerSettings.tts.openaiApiKey,
        openaiBaseUrl: providerSettings.tts.openaiBaseUrl,
        openaiModel: providerSettings.tts.openaiModel,
        openaiVoice: providerSettings.tts.openaiVoice,
        timeoutMs: providerSettings.tts.timeoutMs,
        device: providerSettings.tts.device,
        mirror: providerSettings.tts.mirror,
        nfe: providerSettings.tts.nfe,
        guidanceMethod: providerSettings.tts.guidanceMethod,
        guidanceStrength: providerSettings.tts.guidanceStrength,
        seed: providerSettings.tts.seed,
      }
    : undefined;

  const generationProvider = 'local-ppt-slideshow';
  const generationEnabled = true;

  return {
    asr: getASRProviderCapabilities(asrOptions),
    tts: getTTSProviderCapabilities(ttsOptions),
    video: {
      externalSearch: true,
      internalSearch: true,
      generation: generationEnabled,
      generationProvider,
    },
  };
}

/**
 * 匿名可读的能力视图只保留“某个能力是否可用”。
 *
 * `/api/health` 曾经原样返回 TTS 的 edge-tts 命令路径、Python 解释器路径、
 * 模型目录和本机用户名——这些是内网资产清单，不是健康检查该公开的内容。
 * 前端只需要 enabled 布尔值（classroom-shell 用它决定语音按钮是否可用），
 * 所以这里按白名单重建一份响应，新增的内部字段默认不会外泄。
 */
function toPublicCapabilities(capabilities: ReturnType<typeof getCapabilities>) {
  return {
    asr: {
      selectedProvider: capabilities.asr.selectedProvider,
      serverTranscriptionConfigured: capabilities.asr.providers['openai-whisper'].enabled,
      providers: {
        mock: { enabled: capabilities.asr.providers.mock.enabled },
        'openai-whisper': { enabled: capabilities.asr.providers['openai-whisper'].enabled },
      },
    },
    tts: {
      selectedProvider: capabilities.tts.selectedProvider,
      gpu: {
        available: capabilities.tts.gpu.available,
        count: capabilities.tts.gpu.count,
      },
      webSearch: {
        available: Boolean(process.env.TAVILY_API_KEY?.trim() || process.env.BING_SEARCH_API_KEY?.trim()),
      },
      providers: {
        mock: { enabled: capabilities.tts.providers.mock.enabled },
        'minimum-local': { enabled: capabilities.tts.providers['minimum-local'].enabled },
        'edge-tts': { enabled: capabilities.tts.providers['edge-tts'].enabled },
        gtts: { enabled: capabilities.tts.providers.gtts.enabled },
      },
    },
    video: capabilities.video,
  };
}

/** Anonymous callers learn only whether a capability exists, not how it is
 *  wired. Even the provider matrix (mock / whisper / edge-tts) is an internal
 *  configuration hint, which is what the assessment report flagged. */
function toAnonymousCapabilities(capabilities: ReturnType<typeof getCapabilities>) {
  return {
    asr: { available: capabilities.asr.providers['openai-whisper'].enabled },
    tts: { available: capabilities.tts.providers['edge-tts'].enabled },
    video: { available: Boolean(capabilities.video) },
    webSearch: { available: Boolean(process.env.TAVILY_API_KEY?.trim() || process.env.BING_SEARCH_API_KEY?.trim()) },
  };
}

export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'health-get', startMs } as const;
  const caps = getCapabilities();
  const session = await getRequestSession(request).catch(() => null);
  const detailed = Boolean(session && (hasPaidTeacherAccess(session) || isAdminSubject(session)));
  return jsonSuccess(requestId, {
    status: 'ok',
    capabilities: detailed ? toPublicCapabilities(caps) : toAnonymousCapabilities(caps),
  }, 200, logContext);
}

export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'health-post', startMs } as const;
  const body = (await request.json().catch(() => ({}))) as { providerSettings?: unknown };
  const providerSettings = normalizeProviderSettings(body.providerSettings);

  const caps = getCapabilities(providerSettings);
  const session = await getRequestSession(request).catch(() => null);
  const detailed = Boolean(session && (hasPaidTeacherAccess(session) || isAdminSubject(session)));
  return jsonSuccess(requestId, {
    status: 'ok',
    capabilities: detailed ? toPublicCapabilities(caps) : toAnonymousCapabilities(caps),
  }, 200, logContext);
}
