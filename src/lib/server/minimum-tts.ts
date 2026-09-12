const DEFAULT_MINIMUM_TTS_TIMEOUT_MS = 180_000;
const FIRST_RUN_MINIMUM_TTS_TIMEOUT_MS = 360_000;
const MINIMUM_BATCH_TIMEOUT_FLOOR_MS = 600_000;
const MINIMUM_BATCH_TIMEOUT_PER_ITEM_MS = 30_000;
import { spawn, spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeSystemTmpDir } from './ensure-tmpdir';

export interface MinimumTTSRuntimeOptions {
  pythonCommand?: string;
  cliPath?: string;
  /** Local filesystem path, or an explicit HuggingFace model ID such as "hf:org/repo". */
  modelDir?: string;
  /**
   * Device strategy for local TTS.
   * - auto: prefer CUDA when available, otherwise CPU
   * - cuda: force CUDA (fails fast when unavailable)
   * - cpu: force CPU
   */
  device?: 'auto' | 'cuda' | 'cpu';
  /** Mirror to use when downloading from HuggingFace. 'hf-mirror' uses hf-mirror.com (China). */
  mirror?: 'huggingface' | 'hf-mirror';
  nfe?: number;
  guidanceMethod?: 'cfg' | 'apg';
  guidanceStrength?: number;
  timeoutMs?: number;
  seed?: number;
}

interface MinimumTTSConfig {
  pythonCommand: string;
  cliPath: string;
  modelDir: string;
  device: 'auto' | 'cuda' | 'cpu';
  mirror: 'huggingface' | 'hf-mirror';
  nfe: number;
  guidanceMethod: 'cfg' | 'apg';
  guidanceStrength: number;
  timeoutMs: number;
  seed?: number;
}

export interface MinimumTTSBatchItem {
  text: string;
  outputPath: string;
}

const BATCH_PROGRESS_PREFIX = '__MIN_TTS_BATCH_PROGRESS__';
const MODEL_CONFIG_FILE = 'config.json';
const MODEL_WEIGHT_FILES = ['model.safetensors', 'pytorch_model.bin'] as const;
const DEFAULT_HF_MODEL_ID = 'meituan-longcat/LongCat-AudioDiT-1B';
const DEFAULT_HF_TOKENIZER_ID = 'google/umt5-base';
const TOKENIZER_DIR_NAME = 'text_encoder';
const TOKENIZER_CONFIG_FILE = 'tokenizer_config.json';
const TOKENIZER_MODEL_FILES = ['spiece.model', 'tokenizer.json'] as const;
const GPU_DETECTION_TIMEOUT_MS = 10_000;
const GPU_STATUS_CACHE_TTL_MS = 30_000;

export const MINIMUM_TTS_GPU_REQUIRED_MESSAGE = '条件（GPU）计算资源不满足使用';

export interface MinimumTTSGpuStatus {
  available: boolean;
  count: number;
  names: string[];
  reason?: string;
}

let gpuStatusCache:
  | {
      cacheKey: string;
      expiresAt: number;
      status: MinimumTTSGpuStatus;
    }
  | null = null;

let resolvedPythonCommandCache:
  | {
      expiresAt: number;
      mirror: 'huggingface' | 'hf-mirror';
      command: string;
    }
  | null = null;

function buildMinimumTTSGpuProbeScript() {
  return [
    'import json',
    'result = {"available": False, "count": 0, "names": []}',
    'try:',
    '    import torch',
    '    cuda = getattr(torch, "cuda", None)',
    '    available = bool(cuda and cuda.is_available())',
    '    count = int(cuda.device_count()) if available else 0',
    '    result["available"] = bool(available and count > 0)',
    '    result["count"] = count',
    '    result["names"] = [cuda.get_device_name(i) for i in range(count)] if count > 0 else []',
    '    if not result["available"]:',
    '        result["reason"] = "CUDA unavailable"',
    'except Exception as exc:',
    '    result["reason"] = str(exc)',
    'print(json.dumps(result, ensure_ascii=False))',
  ].join('\n');
}

function parseMinimumTTSGpuProbeOutput(stdout: string | null | undefined): MinimumTTSGpuStatus {
  try {
    const parsed = JSON.parse(stdout?.trim() || '{}') as Partial<MinimumTTSGpuStatus>;
    return {
      available: Boolean(parsed.available),
      count: Number.isFinite(parsed.count) ? Number(parsed.count) : 0,
      names: Array.isArray(parsed.names) ? parsed.names.map((item) => String(item)) : [],
      reason: parsed.reason ? String(parsed.reason) : undefined,
    };
  } catch {
    return {
      available: false,
      count: 0,
      names: [],
      reason: stdout?.trim() || 'Unable to parse GPU probe output.',
    };
  }
}

function probeMinimumTTSGpuStatusForCommand(
  pythonCommand: string,
  mirror: 'huggingface' | 'hf-mirror',
): MinimumTTSGpuStatus {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HF_MIRROR: mirror,
  };

  if (mirror === 'hf-mirror') {
    env.HF_ENDPOINT = 'https://hf-mirror.com';
  } else {
    delete env.HF_ENDPOINT;
  }

  const execution = spawnSync(pythonCommand, ['-c', buildMinimumTTSGpuProbeScript()], {
    cwd: process.cwd(),
    env,
    encoding: 'utf8',
    timeout: GPU_DETECTION_TIMEOUT_MS,
    windowsHide: true,
  });

  if (execution.error) {
    return {
      available: false,
      count: 0,
      names: [],
      reason: execution.error.message,
    };
  }

  if ((execution.status ?? 1) !== 0) {
    return {
      available: false,
      count: 0,
      names: [],
      reason: execution.stderr?.trim() || execution.stdout?.trim() || `GPU probe exited with code ${execution.status}`,
    };
  }

  return parseMinimumTTSGpuProbeOutput(execution.stdout);
}

function listWindowsPythonCandidates() {
  const execution = spawnSync('where.exe', ['python'], {
    cwd: process.cwd(),
    encoding: 'utf8',
    timeout: GPU_DETECTION_TIMEOUT_MS,
    windowsHide: true,
  });

  if (execution.error || (execution.status ?? 1) !== 0) {
    return [] as string[];
  }

  const seen = new Set<string>();
  const candidates: string[] = [];

  for (const line of execution.stdout.split(/\r?\n/)) {
    const candidate = line.trim();
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    candidates.push(candidate);
  }

  return candidates;
}

function resolveAutoMinimumTTSPythonCommand(mirror: 'huggingface' | 'hf-mirror') {
  const now = Date.now();
  if (resolvedPythonCommandCache && resolvedPythonCommandCache.mirror === mirror && resolvedPythonCommandCache.expiresAt > now) {
    return resolvedPythonCommandCache.command;
  }

  if (process.platform !== 'win32') {
    return 'python3';
  }

  const candidates = listWindowsPythonCandidates();
  const usableCandidates = candidates.filter((candidate) => !candidate.includes('WindowsApps'));
  const orderedCandidates = usableCandidates.length > 0 ? usableCandidates : candidates;

  for (const candidate of orderedCandidates) {
    const status = probeMinimumTTSGpuStatusForCommand(candidate, mirror);
    if (status.available) {
      resolvedPythonCommandCache = {
        expiresAt: now + GPU_STATUS_CACHE_TTL_MS,
        mirror,
        command: candidate,
      };
      return candidate;
    }
  }

  const fallback = orderedCandidates[0] || 'python';
  resolvedPythonCommandCache = {
    expiresAt: now + GPU_STATUS_CACHE_TTL_MS,
    mirror,
    command: fallback,
  };
  return fallback;
}

function normalizeHFRepoId(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (candidate.startsWith('hf://')) {
    candidate = candidate.slice(5);
  } else if (candidate.startsWith('hf:')) {
    candidate = candidate.slice(3);
  } else {
    return null;
  }

  return /^[\w.-]+\/[\w.-]+$/.test(candidate) ? candidate : null;
}

function isBareHFRepoId(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('hf:') || trimmed.startsWith('hf://')) return false;
  if (!/^[\w.-]+\/[\w.-]+$/.test(trimmed)) return false;

  const [org, repo] = trimmed.split('/', 2);
  return org.includes('-')
    || repo.includes('-')
    || /[A-Z]/.test(repo)
    || /\d/.test(repo);
}

function toFiniteNumber(value: unknown, fallback: number) {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function resolveGuidanceMethod(value: unknown): 'cfg' | 'apg' {
  return String(value || '').trim().toLowerCase() === 'cfg' ? 'cfg' : 'apg';
}

function resolveOptionalSeed(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) ? parsed : undefined;
}

function getDefaultCliPath() {
  return path.join(process.cwd(), 'minimum', 'cli.py');
}

function hasLocalModelWeights(modelDir: string) {
  return MODEL_WEIGHT_FILES.some((fileName) => existsSync(path.join(modelDir, fileName)));
}

function hasLocalTokenizerAssets(modelDir: string) {
  const tokenizerDir = path.join(modelDir, TOKENIZER_DIR_NAME);
  const hasTokenizerConfig = existsSync(path.join(tokenizerDir, TOKENIZER_CONFIG_FILE));
  const hasTokenizerModel = TOKENIZER_MODEL_FILES.some((fileName) => existsSync(path.join(tokenizerDir, fileName)));
  return hasTokenizerConfig && hasTokenizerModel;
}

function hasLocalModelAssets(modelDir: string) {
  return existsSync(path.join(modelDir, MODEL_CONFIG_FILE))
    && hasLocalModelWeights(modelDir)
    && hasLocalTokenizerAssets(modelDir);
}

/**
 * Returns true when the value looks like a HuggingFace model ID ("org/repo")
 * rather than a local filesystem path.
 */
function isHFModelIdentifier(value: string): boolean {
  return normalizeHFRepoId(value) !== null || isBareHFRepoId(value);
}

function resolveMirror(value: unknown): 'huggingface' | 'hf-mirror' {
  return String(value || '').trim().toLowerCase() === 'hf-mirror' ? 'hf-mirror' : 'huggingface';
}

function resolveDevice(value: unknown): 'auto' | 'cuda' | 'cpu' {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'cuda' || normalized === 'cpu') return normalized;
  return 'auto';
}

function resolveBooleanFlag(value: unknown) {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
}

function getHuggingFaceCacheRoots() {
  const roots = new Set<string>();
  const explicitHubCache = String(process.env.HUGGINGFACE_HUB_CACHE || '').trim();
  const explicitHome = String(process.env.HF_HOME || '').trim();
  const localAppData = String(process.env.LOCALAPPDATA || '').trim();
  const repoLocalMinimumModel = path.join(process.cwd(), 'minimum', 'model');

  if (explicitHubCache) {
    roots.add(path.resolve(explicitHubCache));
  }

  if (explicitHome) {
    roots.add(path.resolve(explicitHome, 'hub'));
  }

  roots.add(path.join(os.homedir(), '.cache', 'huggingface', 'hub'));
  roots.add(repoLocalMinimumModel);

  if (localAppData) {
    roots.add(path.join(localAppData, 'huggingface', 'hub'));
  }

  return Array.from(roots);
}

function getHuggingFaceRepoCacheDir(modelId: string) {
  return `models--${modelId.trim().replace('/', '--')}`;
}

function hasCachedHuggingFaceRepoAssets(
  modelId: string,
  validator: (snapshotDir: string) => boolean,
  cacheRoots = getHuggingFaceCacheRoots(),
) {
  const repoDirName = getHuggingFaceRepoCacheDir(modelId);

  for (const cacheRoot of cacheRoots) {
    const snapshotsDir = path.join(cacheRoot, repoDirName, 'snapshots');
    if (!existsSync(snapshotsDir)) {
      continue;
    }

    try {
      const snapshotDirs = readdirSync(snapshotsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(snapshotsDir, entry.name));

      for (const snapshotDir of snapshotDirs) {
        if (validator(snapshotDir)) {
          return true;
        }
      }
    } catch {
      continue;
    }
  }

  return false;
}

function hasCachedHuggingFaceModelAssets(modelId: string) {
  return hasCachedHuggingFaceRepoAssets(modelId, (snapshotDir) => {
    const hasConfig = existsSync(path.join(snapshotDir, MODEL_CONFIG_FILE));
    const hasWeights = MODEL_WEIGHT_FILES.some((weightFile) => existsSync(path.join(snapshotDir, weightFile)));
    return hasConfig && hasWeights;
  });
}

function hasCachedHuggingFaceTokenizerAssets(modelId: string) {
  return hasCachedHuggingFaceRepoAssets(modelId, (snapshotDir) => {
    const hasTokenizerConfig = existsSync(path.join(snapshotDir, TOKENIZER_CONFIG_FILE));
    const hasTokenizerModel = TOKENIZER_MODEL_FILES.some((fileName) => existsSync(path.join(snapshotDir, fileName)));
    return hasTokenizerConfig && hasTokenizerModel;
  });
}

export function resolveMinimumTTSConfig(options?: MinimumTTSRuntimeOptions): MinimumTTSConfig {
  const mirror = resolveMirror(options?.mirror ?? process.env.MINIMUM_TTS_MIRROR);
  const explicitPythonCommand = String(options?.pythonCommand || process.env.MINIMUM_TTS_PYTHON || '').trim();
  const pythonCommand = explicitPythonCommand || resolveAutoMinimumTTSPythonCommand(mirror);
  const cliPath = path.resolve(String(options?.cliPath || process.env.MINIMUM_TTS_CLI || getDefaultCliPath()));

  // modelDir may be a local path or an explicit HuggingFace model ID (hf:org/repo).
  const rawModelDir = String(options?.modelDir || process.env.MINIMUM_TTS_MODEL_DIR || path.join(process.cwd(), 'minimum', 'model')).trim();
  const normalizedHFRepoId = normalizeHFRepoId(rawModelDir);
  const modelDir = normalizedHFRepoId ? rawModelDir : (isBareHFRepoId(rawModelDir) ? rawModelDir : path.resolve(rawModelDir));
  const usingHuggingFaceId = isHFModelIdentifier(modelDir);

  const device = resolveDevice(options?.device ?? process.env.MINIMUM_TTS_DEVICE);
  // Lower default NFE to speed up local narration synthesis in slideshow mode.
  const nfe = Math.max(1, Math.round(toFiniteNumber(options?.nfe ?? process.env.MINIMUM_TTS_NFE, 6)));
  const guidanceMethod = resolveGuidanceMethod(options?.guidanceMethod ?? process.env.MINIMUM_TTS_GUIDANCE_METHOD);
  const guidanceStrength = toFiniteNumber(options?.guidanceStrength ?? process.env.MINIMUM_TTS_GUIDANCE_STRENGTH, 4);
  const needsInitialLocalDownload = !usingHuggingFaceId && !hasLocalModelAssets(modelDir);
  // First run with remote downloads can exceed the normal local synthesis timeout.
  const defaultTimeoutMs = usingHuggingFaceId || needsInitialLocalDownload
    ? FIRST_RUN_MINIMUM_TTS_TIMEOUT_MS
    : DEFAULT_MINIMUM_TTS_TIMEOUT_MS;
  const minTimeoutMs = usingHuggingFaceId || needsInitialLocalDownload ? FIRST_RUN_MINIMUM_TTS_TIMEOUT_MS : 5_000;
  const timeoutMs = Math.max(
    minTimeoutMs,
    Math.round(toFiniteNumber(options?.timeoutMs ?? process.env.MINIMUM_TTS_TIMEOUT_MS, defaultTimeoutMs)),
  );
  const seed = resolveOptionalSeed(options?.seed ?? process.env.MINIMUM_TTS_SEED);

  return {
    pythonCommand,
    cliPath,
    modelDir,
    device,
    mirror,
    nfe,
    guidanceMethod,
    guidanceStrength,
    timeoutMs,
    seed,
  };
}

export function getMinimumTTSRuntimeCapabilities(options?: MinimumTTSRuntimeOptions) {
  const config = resolveMinimumTTSConfig(options);
  const cliExists = existsSync(config.cliPath);
  const gpu = detectMinimumTTSGpuStatus(config);
  const usingHuggingFaceId = isHFModelIdentifier(config.modelDir);
  const resolvedHFRepoId = normalizeHFRepoId(config.modelDir) ?? config.modelDir;
  const explicitHFSelection = usingHuggingFaceId;
  const localModelExists = usingHuggingFaceId ? false : hasLocalModelAssets(config.modelDir);
  const modelSourceId = String(process.env.MINIMUM_TTS_MODEL_SOURCE || DEFAULT_HF_MODEL_ID).trim() || DEFAULT_HF_MODEL_ID;
  const tokenizerSourceId = String(process.env.MINIMUM_TTS_TEXT_ENCODER_MODEL || DEFAULT_HF_TOKENIZER_ID).trim() || DEFAULT_HF_TOKENIZER_ID;
  const localCacheRoots = [config.modelDir];
  const autoDownloadAvailable = !usingHuggingFaceId && Boolean(String(process.env.MINIMUM_TTS_MODEL_SOURCE || DEFAULT_HF_MODEL_ID).trim());
  const cachedModelExists = usingHuggingFaceId
    ? hasCachedHuggingFaceModelAssets(resolvedHFRepoId)
    : hasCachedHuggingFaceRepoAssets(modelSourceId, (snapshotDir) => {
      const hasConfig = existsSync(path.join(snapshotDir, MODEL_CONFIG_FILE));
      const hasWeights = MODEL_WEIGHT_FILES.some((weightFile) => existsSync(path.join(snapshotDir, weightFile)));
      return hasConfig && hasWeights;
    }, localCacheRoots);
  const cachedTokenizerExists = usingHuggingFaceId
    ? (explicitHFSelection ? true : hasCachedHuggingFaceTokenizerAssets(tokenizerSourceId))
    : hasCachedHuggingFaceRepoAssets(tokenizerSourceId, (snapshotDir) => {
      const hasTokenizerConfig = existsSync(path.join(snapshotDir, TOKENIZER_CONFIG_FILE));
      const hasTokenizerModel = TOKENIZER_MODEL_FILES.some((fileName) => existsSync(path.join(snapshotDir, fileName)));
      return hasTokenizerConfig && hasTokenizerModel;
    }, localCacheRoots);
  const allowRemoteModelDownload = usingHuggingFaceId && (explicitHFSelection || resolveBooleanFlag(process.env.MINIMUM_TTS_ALLOW_REMOTE_DOWNLOAD));
  const modelExists = usingHuggingFaceId
    ? cachedModelExists && cachedTokenizerExists
    : localModelExists || (cachedModelExists && cachedTokenizerExists);

  return {
    enabled: cliExists && (modelExists || allowRemoteModelDownload || autoDownloadAvailable),
    cliExists,
    gpu,
    modelExists,
    localModelExists,
    cachedModelExists,
    cachedTokenizerExists,
    autoDownloadAvailable,
    allowRemoteModelDownload,
    modelSource: usingHuggingFaceId ? 'huggingface-id' : 'local-path',
    pythonCommand: config.pythonCommand,
    cliPath: config.cliPath,
    modelDir: config.modelDir,
    effectiveDevice: gpu.available ? 'cuda' : config.device,
    mirror: config.mirror,
  };
}

function buildMinimumTTSArgs(
  config: MinimumTTSConfig,
  outputPath: string,
  extraArgs: string[] = [],
) {
  const args = [
    config.cliPath,
    '--output_audio',
    path.resolve(outputPath),
    '--model_dir',
    config.modelDir,
    '--device',
    config.device,
    '--nfe',
    String(config.nfe),
    '--guidance_method',
    config.guidanceMethod,
    '--guidance_strength',
    String(config.guidanceStrength),
    '--mirror',
    config.mirror,
  ];

  if (typeof config.seed === 'number') {
    args.push('--seed', String(config.seed));
  }

  args.push(...extraArgs);

  return args;
}

function buildMinimumTTSEnv(config: MinimumTTSConfig) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HF_MIRROR: config.mirror,
  };

  if (config.mirror === 'hf-mirror') {
    env.HF_ENDPOINT = 'https://hf-mirror.com';
  } else {
    delete env.HF_ENDPOINT;
  }

  return env;
}

function detectMinimumTTSGpuStatus(config: MinimumTTSConfig): MinimumTTSGpuStatus {
  const cacheKey = `${config.pythonCommand}::${config.cliPath}`;
  const now = Date.now();

  if (gpuStatusCache && gpuStatusCache.cacheKey === cacheKey && gpuStatusCache.expiresAt > now) {
    return gpuStatusCache.status;
  }

  const status = probeMinimumTTSGpuStatusForCommand(config.pythonCommand, config.mirror);

  gpuStatusCache = {
    cacheKey,
    expiresAt: now + GPU_STATUS_CACHE_TTL_MS,
    status,
  };

  return status;
}

export async function synthesizeMinimumSpeechToFile(params: {
  text: string;
  outputPath: string;
  options?: MinimumTTSRuntimeOptions;
}) {
  const config = resolveMinimumTTSConfig(params.options);
  const runtime = getMinimumTTSRuntimeCapabilities(params.options);
  if (false) {
    throw new Error(MINIMUM_TTS_GPU_REQUIRED_MESSAGE);
  }
  if (!runtime.enabled) {
    throw new Error(
      `Minimum local TTS runtime is not ready. cliExists=${runtime.cliExists}, modelExists=${runtime.modelExists}, modelSource=${runtime.modelSource}, cliPath=${runtime.cliPath}, modelDir=${runtime.modelDir}`,
    );
  }

  const finalText = String(params.text || '').replace(/\s+/g, ' ').trim() || '默认语音内容。';
  await fs.mkdir(path.dirname(params.outputPath), { recursive: true });
  const args = buildMinimumTTSArgs({ ...config, device: 'cuda' }, params.outputPath);

  await new Promise<void>((resolve, reject) => {
    const child = spawn(config.pythonCommand, args, {
      stdio: ['pipe', 'ignore', 'pipe'],
      cwd: process.cwd(),
      env: buildMinimumTTSEnv(config),
    });

    let stderr = '';
    const timeout = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(
        `Minimum local TTS timed out after ${config.timeoutMs}ms. `
        + `If this is the first run, model download may take longer; increase ttsTimeoutMs or MINIMUM_TTS_TIMEOUT_MS.`,
      ));
    }, config.timeoutMs);

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 12_000) {
        stderr = stderr.slice(-12_000);
      }
    });

    child.on('error', (error) => {
      clearTimeout(timeout);
      reject(new Error(`Failed to start Minimum local TTS process: ${error.message}`));
    });

    child.on('close', (code) => {
      clearTimeout(timeout);
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`Minimum local TTS exited with code ${code}. ${stderr.trim()}`));
    });

    child.stdin.write(finalText);
    child.stdin.end();
  });
}

export async function synthesizeMinimumSpeechBatchToFiles(params: {
  items: MinimumTTSBatchItem[];
  options?: MinimumTTSRuntimeOptions;
  onProgress?: (progress: { completed: number; total: number; outputPath: string }) => void | Promise<void>;
}) {
  const config = resolveMinimumTTSConfig(params.options);
  const runtime = getMinimumTTSRuntimeCapabilities(params.options);
  if (false) {
    throw new Error(MINIMUM_TTS_GPU_REQUIRED_MESSAGE);
  }
  if (!runtime.enabled) {
    throw new Error(
      `Minimum local TTS runtime is not ready. cliExists=${runtime.cliExists}, modelExists=${runtime.modelExists}, modelSource=${runtime.modelSource}, cliPath=${runtime.cliPath}, modelDir=${runtime.modelDir}`,
    );
  }

  const items = params.items
    .map((item) => ({
      text: String(item.text || '').replace(/\s+/g, ' ').trim(),
      outputPath: path.resolve(item.outputPath),
    }))
    .filter((item) => item.text && item.outputPath);

  if (!items.length) {
    throw new Error('Minimum local TTS batch requires at least one output item.');
  }

  const tempDir = await makeSystemTmpDir('minimum-tts-batch-');
  const manifestPath = path.join(tempDir, 'manifest.json');
  const placeholderOutputPath = path.join(tempDir, 'batch-placeholder.wav');
  const timeoutMs = Math.max(
    MINIMUM_BATCH_TIMEOUT_FLOOR_MS,
    config.timeoutMs + items.length * MINIMUM_BATCH_TIMEOUT_PER_ITEM_MS,
  );

  try {
    await Promise.all(items.map((item) => fs.mkdir(path.dirname(item.outputPath), { recursive: true })));
    await fs.writeFile(
      manifestPath,
      JSON.stringify(
        items.map((item) => ({
          text: item.text,
          output_audio: item.outputPath,
        })),
      ),
      'utf8',
    );

    const args = buildMinimumTTSArgs({ ...config, device: 'cuda' }, placeholderOutputPath, ['--batch_manifest', manifestPath]);

    await new Promise<void>((resolve, reject) => {
      const child = spawn(config.pythonCommand, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        cwd: process.cwd(),
        env: buildMinimumTTSEnv(config),
      });

      let stderr = '';
      let stdoutBuffer = '';
      let progressChain = Promise.resolve();
      let progressError: Error | null = null;
      const timeout = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(
          `Minimum local TTS batch timed out after ${timeoutMs}ms. Increase ttsTimeoutMs or MINIMUM_TTS_TIMEOUT_MS if the local runtime is unusually slow.`,
        ));
      }, timeoutMs);

      const handleStdoutLine = (line: string) => {
        if (!line.startsWith(BATCH_PROGRESS_PREFIX)) {
          return;
        }

        try {
          const payload = JSON.parse(line.slice(BATCH_PROGRESS_PREFIX.length)) as {
            completed?: number;
            total?: number;
            output_audio?: string;
          };

          if (!payload.completed || !payload.total || !payload.output_audio) {
            return;
          }

          progressChain = progressChain.then(async () => {
            await params.onProgress?.({
              completed: payload.completed as number,
              total: payload.total as number,
              outputPath: String(payload.output_audio),
            });
          }).catch((error) => {
            progressError = error instanceof Error ? error : new Error(String(error));
            child.kill('SIGTERM');
          });
        } catch (error) {
          progressError = error instanceof Error ? error : new Error(String(error));
          child.kill('SIGTERM');
        }
      };

      child.stdout.on('data', (chunk) => {
        stdoutBuffer += chunk.toString();
        const lines = stdoutBuffer.split(/\r?\n/);
        stdoutBuffer = lines.pop() || '';
        for (const line of lines) {
          handleStdoutLine(line.trim());
        }
      });

      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
        if (stderr.length > 12_000) {
          stderr = stderr.slice(-12_000);
        }
      });

      child.on('error', (error) => {
        clearTimeout(timeout);
        reject(new Error(`Failed to start Minimum local TTS batch process: ${error.message}`));
      });

      child.on('close', (code) => {
        clearTimeout(timeout);
        if (stdoutBuffer.trim()) {
          handleStdoutLine(stdoutBuffer.trim());
        }

        void progressChain.then(() => {
          if (progressError) {
            reject(progressError);
            return;
          }

          if (code === 0) {
            resolve();
            return;
          }

          reject(new Error(`Minimum local TTS batch exited with code ${code}. ${stderr.trim()}`));
        });
      });
    });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}
