/**
 * Remotion render service — replaces the HyperFrames CLI render pipeline.
 *
 * Uses @remotion/bundler to bundle the React composition and @remotion/renderer
 * to render it to MP4. Provides progress callbacks compatible with the existing
 * video generation task system.
 */

import path from 'node:path';
import fs from 'node:fs';
import { bundle, type WebpackConfiguration } from '@remotion/bundler';
import { renderMedia, getCompositions } from '@remotion/renderer';
import { REMOTION_COMPOSITION_DIR } from '@/lib/server/server-paths';
import type { SlideshowProps } from '@/components/remotion-composition/src/types';
import { FEMALE_TEACHER_AVATAR_STATIC } from '@/lib/teacher-avatar';

const DEFAULT_CONCAT_TIMEOUT_MS = 30 * 60_000;
const MAX_RENDER_ATTEMPTS = 2;
const DEBUG_ENV_PATH = path.join(process.cwd(), '.dbg', 'video-84-failure.env');

type CopyPluginPattern = {
  from?: unknown;
  globOptions?: {
    ignore?: string[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

type CopyPluginLike = {
  patterns?: CopyPluginPattern[];
  constructor?: { name?: string };
};

function isCopyPluginLike(plugin: unknown): plugin is CopyPluginLike {
  return typeof plugin === 'object' && plugin !== null;
}

// #region debug-point B:remotion-helper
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
    const env = fs.readFileSync(DEBUG_ENV_PATH, 'utf8');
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

function getConcatTimeoutMs(): number {
  const envVal = process.env.LOCAL_PPT_CONCAT_TIMEOUT_MS;
  const parsed = Number(envVal || '');
  return Math.max(
    10 * 60_000,
    Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_CONCAT_TIMEOUT_MS,
  );
}

function isRetryableRemotionError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error || '');
  return /Target closed|Page\.bringToFront|Protocol error|Expected end of object|deserialization/i.test(message);
}

/** Cached resolved Chrome path to avoid repeated fs.existsSync scans across render calls. */
let resolvedChromePath: string | undefined | null = null;

/**
 * Resolve a usable Chrome/Chromium executable for Remotion rendering.
 *
 * Priority order:
 *  1. REMOTION_CHROME_PATH env var (if the file actually exists)
 *  2. Remotion-bundled Chrome in node_modules/.remotion
 *  3. Playwright-browsers Chromium
 *  4. System chromium-browser / google-chrome-stable / google-chrome
 *
 * Caches the result so only one scan is performed per process lifetime.
 * Returns `undefined` when no path can be resolved (Remotion will attempt auto-download).
 */
export function resolveChromePath(): string | undefined {
  if (resolvedChromePath !== null) return resolvedChromePath;

  const candidates = [
    process.env.REMOTION_CHROME_PATH,
    path.join(process.cwd(), 'node_modules', '.remotion', 'chrome-headless-shell', 'linux64', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
  ];

  // Scan Playwright-browsers directory for any chromium_headless_shell-* folders
  try {
    const playwrightDir = path.join(process.cwd(), '.playwright-browsers');
    if (fs.existsSync(playwrightDir)) {
      const entries = fs.readdirSync(playwrightDir);
      for (const entry of entries) {
        if (entry.startsWith('chromium_headless_shell-')) {
          candidates.push(path.join(playwrightDir, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
          break; // only use the first match
        }
      }
    }
  } catch { /* ignore read errors */ }

  // System-level fallbacks (Linux)
  candidates.push('/usr/bin/chromium-browser');
  candidates.push('/usr/bin/google-chrome-stable');
  candidates.push('/usr/bin/google-chrome');

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      resolvedChromePath = candidate;
      console.log('[Remotion] Resolved Chrome path:', candidate);
      return candidate;
    }
  }

  resolvedChromePath = undefined;
  console.warn('[Remotion] WARNING: No Chrome executable found on any candidate path. Remotion may attempt to auto-download.');
  return undefined;
}

/**
 * Render a slideshow composition to MP4 using Remotion.
 *
 * @param inputProps - The slideshow data (slides, audio paths, themes, etc.)
 * @param outputPath - Absolute path for the output MP4 file
 * @param onProgress - Optional progress callback (percent 0-100, stage description)
 */
export async function renderRemotionComposition(
  inputProps: SlideshowProps,
  outputPath: string,
  onProgress?: (progress: { percent: number; stage: string }) => Promise<void> | void,
): Promise<void> {
  const timeoutMs = getConcatTimeoutMs();
  const compositionEntry = path.join(REMOTION_COMPOSITION_DIR, 'src', 'index.ts');
  const chromePath = resolveChromePath();

  // Log Chrome configuration for debugging
  console.log('[Remotion] REMOTION_CHROME_PATH:', chromePath || '(not set)');
  console.log('[Remotion] PUPPETEER_SKIP_DOWNLOAD:', process.env.PUPPETEER_SKIP_DOWNLOAD || '(not set)');

  // Validate Chrome path before starting render
  if (chromePath) {
    if (!fs.existsSync(chromePath)) {
      throw new Error(
        `REMOTION_CHROME_PATH is set to '${chromePath}' but the file does not exist. ` +
          `Please check the path or remove the environment variable to let Remotion download Chrome automatically.`,
      );
    }
    console.log('[Remotion] Chrome path exists and will be used:', chromePath);
  } else {
    console.log('[Remotion] WARNING: REMOTION_CHROME_PATH not set, Remotion may attempt to download Chrome');
  }

  // Register task-scoped audio asset names and copy them into the actual bundle output later.
  const audioFiles: Map<string, string> = new Map(); // original path -> filename
  const imageFiles: Map<string, string> = new Map(); // original path -> filename
  for (const slide of inputProps.slides) {
    if (slide.audioSrc && fs.existsSync(slide.audioSrc)) {
      const audioFilename = `audio-${slide.index}.wav`;
      audioFiles.set(slide.audioSrc, audioFilename);
      // Update audioSrc to use the relative path for staticFile()
      slide.audioSrc = audioFilename;
    }
    // Slide page images live in the task temp dir; copy them into the bundle's
    // public dir and rewrite to a staticFile()-compatible relative name.
    // Inline data: URLs (text-slide fallback) need no copying.
    if (
      slide.snapshotImage
      && !slide.snapshotImage.startsWith('data:')
      && fs.existsSync(slide.snapshotImage)
    ) {
      const imageFilename = `snapshot-${slide.index}.png`;
      imageFiles.set(slide.snapshotImage, imageFilename);
      slide.snapshotImage = imageFilename;
    }
  }

  let lastError: unknown = null;

  for (let attempt = 1; attempt <= MAX_RENDER_ATTEMPTS; attempt += 1) {
    try {
      // #region debug-point E:render-attempt-start
      reportVideo84Debug('E', 'src/lib/server/remotion-render.ts:attempt-start', 'Starting Remotion render attempt.', {
        attempt,
        maxAttempts: MAX_RENDER_ATTEMPTS,
        timeoutMs,
        outputPath,
        chromePath: chromePath || null,
        slideCount: inputProps.slides.length,
        totalDurationFrames: inputProps.totalDurationFrames,
      });
      // #endregion
      await onProgress?.({
        percent: attempt === 1 ? 2 : 6,
        stage: attempt === 1
          ? 'Bundling Remotion composition'
          : `Retrying Remotion render (${attempt}/${MAX_RENDER_ATTEMPTS})`,
      });

      const bundleLocation = await bundle({
        entryPoint: compositionEntry,
        // Disable persistent webpack cache to avoid corrupted pack files crashing/retrying forever.
        webpackOverride: (config: WebpackConfiguration) => {
          const nextConfig: WebpackConfiguration = {
            ...config,
            cache: false,
          };

          if (nextConfig.plugins && Array.isArray(nextConfig.plugins)) {
            nextConfig.plugins = nextConfig.plugins.map((plugin) => {
              if (isCopyPluginLike(plugin) && (plugin.constructor?.name === 'CopyPlugin' || plugin.patterns)) {
                if (plugin.patterns && Array.isArray(plugin.patterns)) {
                  plugin.patterns = plugin.patterns.map((pattern) => {
                    if (!pattern || typeof pattern !== 'object') return pattern;
                    if (typeof pattern === 'object' && pattern.from) {
                      return {
                        ...pattern,
                        globOptions: {
                          ...pattern.globOptions,
                          ignore: [
                            ...(pattern.globOptions?.ignore || []),
                            '**/*.tar.gz',
                            '**/*.zip',
                            '**/*.mp4',
                          ],
                        },
                      };
                    }
                    return pattern;
                  });
                }
              }
              return plugin;
            });
          }

          return nextConfig;
        },
      });

      // #region debug-point B:bundle-done
      reportVideo84Debug('B', 'src/lib/server/remotion-render.ts:bundle-done', 'Bundled Remotion composition.', {
        attempt,
        bundleLocation,
      });
      // #endregion

      const bundlePublicDir = path.join(bundleLocation, 'public');
      fs.mkdirSync(bundlePublicDir, { recursive: true });
      for (const [sourcePath, audioFilename] of audioFiles.entries()) {
        fs.copyFileSync(sourcePath, path.join(bundlePublicDir, audioFilename));
      }
      for (const [sourcePath, imageFilename] of imageFiles.entries()) {
        fs.copyFileSync(sourcePath, path.join(bundlePublicDir, imageFilename));
      }

      const teacherAvatarCandidates = [
        path.join(process.cwd(), 'public', 'avatars', FEMALE_TEACHER_AVATAR_STATIC),
        path.join(REMOTION_COMPOSITION_DIR, 'public', FEMALE_TEACHER_AVATAR_STATIC),
      ];
      for (const candidate of teacherAvatarCandidates) {
        if (fs.existsSync(candidate)) {
          fs.copyFileSync(candidate, path.join(bundlePublicDir, FEMALE_TEACHER_AVATAR_STATIC));
          break;
        }
      }
      // #region debug-point C:bundle-audio-copied
      reportVideo84Debug('C', 'src/lib/server/remotion-render.ts:bundle-audio-copied', 'Copied task audio assets into bundle public directory.', {
        attempt,
        bundlePublicDir,
        audioAssetCount: audioFiles.size,
        imageAssetCount: imageFiles.size,
      });
      // #endregion

      console.log('[Remotion] getCompositions - browserExecutable:', chromePath || 'UNDEFINED');
      // #region debug-point B:get-compositions-start
      reportVideo84Debug('B', 'src/lib/server/remotion-render.ts:get-compositions-start', 'Calling getCompositions.', {
        attempt,
        bundleLocation,
        browserExecutable: chromePath || null,
      });
      // #endregion
      const compositions = await getCompositions(bundleLocation, {
        inputProps: inputProps as unknown as Record<string, unknown>,
        browserExecutable: chromePath || undefined,
        chromiumOptions: {},
      });

      // #region debug-point B:get-compositions-done
      reportVideo84Debug('B', 'src/lib/server/remotion-render.ts:get-compositions-done', 'Resolved Remotion compositions.', {
        attempt,
        compositionIds: compositions.map((composition) => composition.id),
        compositionCount: compositions.length,
      });
      // #endregion

      const composition = compositions.find((c) => c.id === 'Slideshow');
      if (!composition) {
        throw new Error(
          `Remotion composition "Slideshow" not found. Available: ${compositions.map((c) => c.id).join(', ')}`,
        );
      }

      composition.durationInFrames = inputProps.totalDurationFrames;
      composition.width = inputProps.width;
      composition.height = inputProps.height;
      composition.fps = inputProps.fps;

      // #region debug-point C:render-media-start
      reportVideo84Debug('C', 'src/lib/server/remotion-render.ts:render-media-start', 'Starting renderMedia.', {
        attempt,
        compositionId: composition.id,
        durationInFrames: composition.durationInFrames,
        fps: composition.fps,
        width: composition.width,
        height: composition.height,
        outputPath,
      });
      // #endregion

      let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
      let loggedFirstProgress = false;
      const renderPromise = renderMedia({
        composition,
        serveUrl: bundleLocation,
        codec: 'h264',
        outputLocation: outputPath,
        inputProps: inputProps as unknown as Record<string, unknown>,
        browserExecutable: chromePath || undefined,
        chromiumOptions: {},
        onProgress: ({ progress }) => {
          const percent = Math.round(progress * 100);
          if (!loggedFirstProgress && percent > 0) {
            loggedFirstProgress = true;
            // #region debug-point B:render-media-progress
            reportVideo84Debug('B', 'src/lib/server/remotion-render.ts:render-media-progress', 'Remotion render emitted first progress.', {
              attempt,
              percent,
            });
            // #endregion
          }
          void onProgress?.({
            percent,
            stage: `Rendering frame ${Math.round(progress * composition.durationInFrames)}/${composition.durationInFrames}`,
          });
        },
      });
      renderPromise.catch(() => undefined);

      try {
        await Promise.race([
          renderPromise,
          new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(() => {
              reject(
                new Error(
                  `Remotion render timed out after ${timeoutMs}ms. Increase LOCAL_PPT_CONCAT_TIMEOUT_MS for longer renders.`,
                ),
              );
            }, timeoutMs);
          }),
        ]);
      } finally {
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
        }
      }

      // #region debug-point B:render-complete
      reportVideo84Debug('B', 'src/lib/server/remotion-render.ts:render-complete', 'Remotion render attempt completed.', {
        attempt,
        outputPath,
      });
      // #endregion
      await onProgress?.({ percent: 100, stage: 'Render complete' });
      return;
    } catch (error) {
      lastError = error;
      // #region debug-point B:render-attempt-failed
      reportVideo84Debug('B', 'src/lib/server/remotion-render.ts:attempt-failed', 'Remotion render attempt failed.', {
        attempt,
        retryable: isRetryableRemotionError(error),
        error: error instanceof Error ? error.message : String(error),
        outputPath,
      });
      // #endregion
      console.error(`[Remotion] Render attempt ${attempt} failed:`, error);
      if (!isRetryableRemotionError(error) || attempt >= MAX_RENDER_ATTEMPTS) {
        break;
      }
      if (fs.existsSync(outputPath)) {
        fs.rmSync(outputPath, { force: true });
      }
      await onProgress?.({
        percent: 8,
        stage: `Remotion retry after transient failure: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Remotion render failed.');
}
