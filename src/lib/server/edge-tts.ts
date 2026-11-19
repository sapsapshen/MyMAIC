import { spawn, spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { makeSystemTmpDir } from './ensure-tmpdir';

export interface EdgeTTSRuntimeOptions {
  voice?: string;
  voiceZh?: string;
  voiceEn?: string;
  voiceEs?: string;
  timeoutMs?: number;
  edgeTtsCommand?: string;
}

interface EdgeTTSConfig {
  voiceZh: string;
  voiceEn: string;
  voiceEs: string;
  timeoutMs: number;
  edgeTtsCommand: string;
}

const DEFAULT_EDGE_TTS_TIMEOUT_MS = 60_000;

/**
 * edge-tts < 7.3.0 computes the old Sec-MS-GEC token. Microsoft rotated the
 * token in 2026-11, so older builds complete the WSS handshake with a 403.
 */
const MIN_EDGE_TTS_VERSION = '7.3.0';

const CAPABILITY_CACHE_TTL_MS = 5 * 60_000;

interface EdgeTTSCapabilities {
  enabled: boolean;
  commandExists: boolean;
  edgeTtsCommand: string;
  version: string | null;
  versionSupported: boolean;
  voiceZh: string;
  voiceEn: string;
  voiceEs: string;
}

let cachedCapabilities: { result: EdgeTTSCapabilities; checkedAt: number } | null = null;

function toPositiveInteger(value: unknown, fallback: number) {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveVoice(value: unknown, fallback: string) {
  const trimmed = String(value || '').trim();
  return trimmed || fallback;
}

function isCommandExecutable(command: string) {
  const normalized = String(command || '').trim();
  if (!normalized) return false;
  const probe = spawnSync(normalized, ['--help'], {
    stdio: 'ignore',
    env: process.env,
    timeout: 5000,
  });
  const error = probe.error as NodeJS.ErrnoException | undefined;
  return error?.code !== 'ENOENT';
}

function parseEdgeTtsVersion(output: string): string | null {
  const match = String(output || '').match(/(\d+)\.(\d+)\.(\d+)/);
  return match ? `${match[1]}.${match[2]}.${match[3]}` : null;
}

function isVersionAtLeast(version: string | null, minimum: string) {
  if (!version) return false;
  const current = version.split('.').map(Number);
  const target = minimum.split('.').map(Number);
  for (let index = 0; index < target.length; index += 1) {
    const delta = (current[index] ?? 0) - target[index];
    if (delta !== 0) return delta > 0;
  }
  return true;
}

function probeEdgeTtsVersion(command: string): string | null {
  const probe = spawnSync(command, ['--version'], {
    encoding: 'utf8',
    env: process.env,
    timeout: 5000,
  });
  const output = `${probe.stdout || ''}\n${probe.stderr || ''}`;
  return parseEdgeTtsVersion(output);
}

export function resolveEdgeTTSConfig(options?: EdgeTTSRuntimeOptions): EdgeTTSConfig {
  return {
    voiceZh: resolveVoice(
      options?.voiceZh ?? options?.voice ?? process.env.EDGE_TTS_VOICE_ZH,
      'zh-CN-XiaoxiaoNeural',
    ),
    voiceEn: resolveVoice(
      options?.voiceEn ?? process.env.EDGE_TTS_VOICE_EN,
      'en-US-JennyNeural',
    ),
    voiceEs: resolveVoice(
      options?.voiceEs ?? process.env.EDGE_TTS_VOICE_ES,
      'es-ES-ElviraNeural',
    ),
    timeoutMs: Math.max(
      5_000,
      toPositiveInteger(options?.timeoutMs ?? process.env.EDGE_TTS_TIMEOUT_MS, DEFAULT_EDGE_TTS_TIMEOUT_MS),
    ),
    edgeTtsCommand: String(
      options?.edgeTtsCommand || process.env.EDGE_TTS_COMMAND || 'edge-tts',
    ).trim() || 'edge-tts',
  };
}

export function getEdgeTTSRuntimeCapabilities(options?: EdgeTTSRuntimeOptions): EdgeTTSCapabilities {
  const config = resolveEdgeTTSConfig(options);
  const now = Date.now();

  if (cachedCapabilities && now - cachedCapabilities.checkedAt < CAPABILITY_CACHE_TTL_MS) {
    return cachedCapabilities.result;
  }

  const commandExists = isCommandExecutable(config.edgeTtsCommand);
  const version = commandExists ? probeEdgeTtsVersion(config.edgeTtsCommand) : null;

  const result = {
    enabled: commandExists,
    commandExists,
    edgeTtsCommand: config.edgeTtsCommand,
    version,
    versionSupported: isVersionAtLeast(version, MIN_EDGE_TTS_VERSION),
    voiceZh: config.voiceZh,
    voiceEn: config.voiceEn,
    voiceEs: config.voiceEs,
  };

  cachedCapabilities = { result, checkedAt: now };
  return result;
}

function resolveVoiceForLanguage(config: EdgeTTSConfig, language: 'zh-CN' | 'en-US' | 'es-ES') {
  switch (language) {
    case 'zh-CN':
      return config.voiceZh;
    case 'en-US':
      return config.voiceEn;
    case 'es-ES':
      return config.voiceEs;
    default:
      return config.voiceEn;
  }
}

function buildRateArg(rate: number) {
  const ratePercent = Math.round((rate - 1) * 100);
  return ratePercent >= 0 ? `+${ratePercent}%` : `${ratePercent}%`;
}

function buildVolumeArg(volume: number) {
  const volumePercent = Math.round((volume - 1) * 100);
  return volumePercent >= 0 ? `+${volumePercent}%` : `${volumePercent}%`;
}

const NETWORK_ERROR_PATTERNS = [
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'network',
  'socket hang up',
  'WebSocket',
  'connection',
];

function isTransientNetworkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  // A 403 from Microsoft means the Sec-MS-GEC token was rejected; retrying the
  // same outdated client only burns the timeout budget.
  if (lower.includes('403') || lower.includes('wsserverhandshakeerror')) return false;
  return NETWORK_ERROR_PATTERNS.some((pattern) => lower.includes(pattern.toLowerCase()));
}

function describeEdgeTtsFailure(stderr: string, runtime: EdgeTTSCapabilities, code: number | null) {
  const rejected = /403|WSServerHandshakeError/i.test(stderr);
  if (!rejected) {
    return `Edge TTS exited with code ${code}. ${stderr.trim()}`;
  }
  const installed = runtime.version ?? 'unknown';
  if (runtime.versionSupported) {
    return (
      `Edge TTS exited with code ${code}. Microsoft rejected the WebSocket handshake with 403 while ` +
      `edge-tts ${installed} is current: the server IP is likely blocked, or Microsoft rotated the token again. ${stderr.trim()}`
    );
  }
  return (
    `Edge TTS exited with code ${code}. Microsoft rejected the WebSocket handshake with 403: ` +
    `installed edge-tts ${installed} is older than the required ${MIN_EDGE_TTS_VERSION}. Upgrade with: ` +
    `python3 -m pip install -U "edge-tts>=7.3.1". ${stderr.trim()}`
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function synthesizeEdgeSpeechToFile(params: {
  text: string;
  outputPath: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  rate?: number;
  volume?: number;
  options?: EdgeTTSRuntimeOptions;
}) {
  const config = resolveEdgeTTSConfig(params.options);
  const runtime = getEdgeTTSRuntimeCapabilities(params.options);

  if (!runtime.enabled) {
    throw new Error(
      `Edge TTS runtime is not ready. edgeTtsCommand=${config.edgeTtsCommand}, commandExists=${runtime.commandExists}`,
    );
  }

  const finalText = String(params.text || '').replace(/\s+/g, ' ').trim() || 'Default narration.';
  const language = params.language || 'zh-CN';
  const rate = typeof params.rate === 'number' ? Math.min(2, Math.max(0.5, params.rate)) : 1.0;
  const volume = typeof params.volume === 'number' ? Math.min(1, Math.max(0, params.volume)) : 1.0;
  const voice = resolveVoiceForLanguage(config, language);

  await fs.mkdir(path.dirname(params.outputPath), { recursive: true });

  const tmpDir = await makeSystemTmpDir('edge-tts-');
  const textFilePath = path.join(tmpDir, 'input.txt');

  try {
    await fs.writeFile(textFilePath, finalText, 'utf8');

    const rawOutputPath = path.join(tmpDir, 'raw-output.mp3');

    const args = [
      '--voice', voice,
      '--file', textFilePath,
      '--write-media', rawOutputPath,
    ];

    if (rate !== 1.0) {
      // A negative percentage begins with "-" and is otherwise parsed as a
      // new CLI flag by edge-tts. Keep the value attached to its option so
      // both slower and faster classroom narration are valid.
      args.push(`--rate=${buildRateArg(rate)}`);
    }
    if (volume !== 1.0) {
      args.push(`--volume=${buildVolumeArg(volume)}`);
    }

    const runEdgeTtsProcess = () =>
      new Promise<void>((resolve, reject) => {
        const child = spawn(config.edgeTtsCommand, args, {
          stdio: ['ignore', 'ignore', 'pipe'],
          env: process.env,
        });

        let stderr = '';
        const timeout = setTimeout(() => {
          child.kill('SIGTERM');
          reject(new Error(`Edge TTS timed out after ${config.timeoutMs}ms.`));
        }, config.timeoutMs);

        child.stderr.on('data', (chunk) => {
          stderr += chunk.toString();
          if (stderr.length > 12_000) {
            stderr = stderr.slice(-12_000);
          }
        });

        child.on('error', (error) => {
          clearTimeout(timeout);
          reject(new Error(`Failed to start Edge TTS process: ${error.message}`));
        });

        child.on('close', (code) => {
          clearTimeout(timeout);
          if (code === 0) {
            resolve();
            return;
          }
          reject(new Error(describeEdgeTtsFailure(stderr, runtime, code)));
        });
      });

    try {
      await runEdgeTtsProcess();
    } catch (error) {
      if (isTransientNetworkError(error)) {
        await delay(1000);
        await runEdgeTtsProcess();
      } else {
        throw error;
      }
    }

    // Transcode edge-tts MP3 (24kHz MPEG-2 Layer 3) to proper WAV
    // for reliable Remotion Audio decoding
    await new Promise<void>((resolve, reject) => {
      const ffmpegCmd = process.env.FFMPEG_PATH || 'ffmpeg';
      const child = spawn(ffmpegCmd, [
        '-y',
        '-i', rawOutputPath,
        '-acodec', 'pcm_s16le',
        '-ar', '48000',
        '-ac', '1',
        params.outputPath,
      ], {
        stdio: ['ignore', 'ignore', 'pipe'],
        env: process.env,
      });

      let stderr = '';
      const timeout = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`ffmpeg transcode timed out after ${config.timeoutMs}ms.`));
      }, config.timeoutMs);

      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
      });

      child.on('error', (error) => {
        clearTimeout(timeout);
        reject(new Error(`Failed to start ffmpeg: ${error.message}`));
      });

      child.on('close', (code) => {
        clearTimeout(timeout);
        if (code === 0) {
          resolve();
          return;
        }
        reject(new Error(`ffmpeg transcode exited with code ${code}. ${stderr.trim()}`));
      });
    });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

export async function synthesizeEdgeSpeechBatchToFiles(params: {
  items: Array<{
    text: string;
    outputPath: string;
    language?: 'zh-CN' | 'en-US' | 'es-ES';
    rate?: number;
    volume?: number;
  }>;
  options?: EdgeTTSRuntimeOptions;
  onProgress?: (progress: { completed: number; total: number; outputPath: string }) => void | Promise<void>;
}) {
  const items = params.items.filter(
    (item) => String(item.text || '').trim() && String(item.outputPath || '').trim(),
  );
  const total = items.length;

  if (total === 0) {
    throw new Error('Edge TTS batch requires at least one output item.');
  }

  let completed = 0;
  const concurrency = 3;
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const currentIndex = index++;
      const item = items[currentIndex];

      await synthesizeEdgeSpeechToFile({
        text: item.text,
        outputPath: item.outputPath,
        language: item.language,
        rate: item.rate,
        volume: item.volume,
        options: params.options,
      });

      completed += 1;
      await params.onProgress?.({ completed, total, outputPath: item.outputPath });
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
}
