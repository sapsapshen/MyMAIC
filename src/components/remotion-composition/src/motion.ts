/**
 * Pure motion math for the slideshow composition.
 *
 * Kept in a JSX-free module so the same values can be exercised by unit tests
 * without booting Remotion or a browser.
 */

export interface KenBurnsParams {
  /** Always within [1, MAX_KEN_BURNS_SCALE]. */
  scale: number;
  translateX: number;
  translateY: number;
  transformOrigin: string;
}

export const MAX_KEN_BURNS_SCALE = 1.08;
const ZOOM_RANGE = MAX_KEN_BURNS_SCALE - 1;

const ORIGINS = [
  { origin: 'top left', x: 12, y: 9 },
  { origin: 'top right', x: -12, y: 9 },
  { origin: 'bottom right', x: -12, y: -9 },
  { origin: 'bottom left', x: 12, y: -9 },
  { origin: 'center center', x: 8, y: -10 },
] as const;

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(value: number) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

/**
 * Slow Ken Burns push/pull for a page image. Even pages zoom in from 1.0 to
 * 1.08, odd pages ease back out from 1.08 to 1.0. The pan is small enough that
 * an 8% zoom never crops meaningful slide content.
 */
export function getKenBurnsParams(options: {
  index: number;
  localFrame: number;
  durationFrames: number;
}): KenBurnsParams {
  const { index, localFrame, durationFrames } = options;
  const anchor = ORIGINS[((index % ORIGINS.length) + ORIGINS.length) % ORIGINS.length];
  const zoomIn = index % 2 === 0;
  const progress = smoothstep(localFrame / Math.max(1, durationFrames));
  const scale = zoomIn
    ? 1 + ZOOM_RANGE * progress
    : 1 + ZOOM_RANGE * (1 - progress);
  // Pan against the anchor so the visual centre stays put while zooming.
  const sign = zoomIn ? -1 : 1;

  return {
    scale: Math.min(MAX_KEN_BURNS_SCALE, Math.max(1, scale)),
    translateX: anchor.x * sign * progress,
    translateY: anchor.y * sign * progress,
    transformOrigin: anchor.origin,
  };
}

/** Which bullet matches the current narration position. */
export function getActiveBulletIndex(options: {
  localFrame: number;
  audioDurationFrames: number;
  bulletCount: number;
}): number {
  const { localFrame, audioDurationFrames, bulletCount } = options;
  if (bulletCount <= 0) return -1;
  const progress = clamp01(localFrame / Math.max(1, audioDurationFrames));
  return Math.min(bulletCount - 1, Math.floor(progress * bulletCount));
}

/** Crossfade weight for a slide that overlaps its neighbours in time. */
export function getCrossfadeOpacity(options: {
  sequenceFrame: number;
  localFrame: number;
  durationFrames: number;
  crossfadeInFrames: number;
  crossfadeOutFrames: number;
}): number {
  const { sequenceFrame, localFrame, durationFrames, crossfadeInFrames, crossfadeOutFrames } = options;
  let opacity = 1;

  if (crossfadeInFrames > 0 && sequenceFrame < crossfadeInFrames) {
    opacity = Math.min(opacity, clamp01(sequenceFrame / crossfadeInFrames));
  }
  if (crossfadeOutFrames > 0 && localFrame > durationFrames - crossfadeOutFrames) {
    opacity = Math.min(opacity, clamp01((durationFrames - localFrame) / crossfadeOutFrames));
  }

  return clamp01(opacity);
}
