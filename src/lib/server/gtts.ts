import { spawn, spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { makeSystemTmpDir } from './ensure-tmpdir';

export interface GTTSRuntimeOptions {
  gttsCommand?: string;
  timeoutMs?: number;
}

interface GTTSConfig {
  gttsCommand: string;
  timeoutMs: number;
}

const DEFAULT_GTTS_TIMEOUT_MS = 90_000;
const CAPABILITY_CACHE_TTL_MS = 5 * 60_000;

export interface GTTSCapabilities {
  enabled: boolean;
  commandExists: boolean;
  gttsCommand: string;
}

let cachedCapabilities: { result: GTTSCapabilities; checkedAt: number } | null = null;

function resolveGTTSConfig(options?: GTTSRuntimeOptions): GTTSConfig {
  return {
    gttsCommand: String(options?.gttsCommand || process.env.GTTS_COMMAND || 'gtts-cli').trim() || 'gtts-cli',
    timeoutMs: Math.max(
      5_000,
      Number(options?.timeoutMs ?? process.env.GTTS_TIMEOUT_MS) > 0
        ? Number(options?.timeoutMs ?? process.env.GTTS_TIMEOUT_MS)
        : DEFAULT_GTTS_TIMEOUT_MS,
    ),
  };
}

function isCommandExecutable(command: string): boolean {
  const normalized = String(command || '').trim();
  if (!normalized) return false;
  const probe = spawnSync(normalized, ['--help'], {
    stdio: 'ignore',
    env: process.env,
    timeout: 8000,
    shell: process.platform === 'win32',
  });
  const error = probe.error as NodeJS.ErrnoException | undefined;
  return error?.code !== 'ENOENT';
}

export function getGTTSRuntimeCapabilities(options?: GTTSRuntimeOptions): GTTSCapabilities {
  const config = resolveGTTSConfig(options);
  const now = Date.now();

  if (cachedCapabilities && now - cachedCapabilities.checkedAt < CAPABILITY_CACHE_TTL_MS) {
    return cachedCapabilities.result;
  }

  const commandExists = isCommandExecutable(config.gttsCommand);

  const result: GTTSCapabilities = {
    enabled: commandExists,
    commandExists,
    gttsCommand: config.gttsCommand,
  };

  cachedCapabilities = { result, checkedAt: now };
  return result;
}

function resolveGTTSLang(language: 'zh-CN' | 'en-US' | 'es-ES'): string {
  switch (language) {
    case 'zh-CN':
      return 'zh-cn';
    case 'en-US':
      return 'en';
    case 'es-ES':
      return 'es';
    default:
      return 'en';
  }
}

const NETWORK_ERROR_PATTERNS = [
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'network',
  'socket hang up',
  'connection',
  'urlopen',
  'urlerror',
];

function isTransientNetworkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  return NETWORK_ERROR_PATTERNS.some((pattern) => lower.includes(pattern.toLowerCase()));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Synthesize speech using gTTS (Google Text-to-Speech) CLI.
 * Output is transcoded from MP3 to 48kHz 16-bit PCM WAV for Remotion compatibility.
 */
export async function synthesizeGTTSSpeechToFile(params: {
  text: string;
  outputPath: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  rate?: number;
  options?: GTTSRuntimeOptions;
}) {
  const config = resolveGTTSConfig(params.options);
  const runtime = getGTTSRuntimeCapabilities(params.options);

  if (!runtime.enabled) {
    throw new Error(
      `gTTS runtime is not ready. gttsCommand=${config.gttsCommand}, commandExists=${runtime.commandExists}`,
    );
  }

  const finalText = String(params.text || '').replace(/\s+/g, ' ').trim() || 'Default narration.';
  const language = params.language || 'zh-CN';
  const lang = resolveGTTSLang(language);
  // gTTS supports --slow for slower speech; rate < 0.9 triggers it
  const useSlow = typeof params.rate === 'number' && params.rate < 0.9;

  await fs.mkdir(path.dirname(params.outputPath), { recursive: true });

  const tmpDir = await makeSystemTmpDir('gtts-');
  const textFilePath = path.join(tmpDir, 'input.txt');

  try {
    await fs.writeFile(textFilePath, finalText, 'utf8');

    const rawOutputPath = path.join(tmpDir, 'raw-output.mp3');

    const args = [
      '-f', textFilePath,
      '--lang', lang,
      '--output', rawOutputPath,
    ];
    if (useSlow) {
      args.push('--slow');
    }

    const runGTTSProcess = () =>
      new Promise<void>((resolve, reject) => {
        const child = spawn(config.gttsCommand, args, {
          stdio: ['ignore', 'ignore', 'pipe'],
          env: process.env,
          shell: process.platform === 'win32',
        });

        let stderr = '';
        const timeout = setTimeout(() => {
          child.kill('SIGTERM');
          reject(new Error(`gTTS timed out after ${config.timeoutMs}ms.`));
        }, config.timeoutMs);

        child.stderr.on('data', (chunk: Buffer) => {
          stderr += chunk.toString();
          if (stderr.length > 12_000) {
            stderr = stderr.slice(-12_000);
          }
        });

        child.on('error', (error) => {
          clearTimeout(timeout);
          reject(new Error(`Failed to start gTTS process: ${error.message}`));
        });

        child.on('close', (code) => {
          clearTimeout(timeout);
          if (code === 0) {
            resolve();
            return;
          }
          reject(new Error(`gTTS exited with code ${code}. ${stderr.trim()}`));
        });
      });

    try {
      await runGTTSProcess();
    } catch (error) {
      if (isTransientNetworkError(error)) {
        await delay(1500);
        await runGTTSProcess();
      } else {
        throw error;
      }
    }

    // Transcode gTTS MP3 to 48kHz 16-bit PCM WAV for Remotion Audio decoding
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

      child.stderr.on('data', (chunk: Buffer) => {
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

export async function synthesizeGTTSSpeechBatchToFiles(params: {
  items: Array<{
    text: string;
    outputPath: string;
    language?: 'zh-CN' | 'en-US' | 'es-ES';
    rate?: number;
  }>;
  options?: GTTSRuntimeOptions;
  onProgress?: (progress: { completed: number; total: number; outputPath: string }) => void | Promise<void>;
}) {
  const items = params.items.filter(
    (item) => String(item.text || '').trim() && String(item.outputPath || '').trim(),
  );
  const total = items.length;

  if (total === 0) {
    throw new Error('gTTS batch requires at least one output item.');
  }

  let completed = 0;
  // gTTS hits Google servers; keep concurrency low to avoid rate limiting
  const concurrency = 2;
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const currentIndex = index++;
      const item = items[currentIndex];

      await synthesizeGTTSSpeechToFile({
        text: item.text,
        outputPath: item.outputPath,
        language: item.language,
        rate: item.rate,
        options: params.options,
      });

      completed += 1;
      await params.onProgress?.({ completed, total, outputPath: item.outputPath });
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
}
