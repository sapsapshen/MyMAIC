export interface LipSyncSegment {
  slideIndex: number;
  startSec: number;
  durationSec: number;
  /** Per-frame mouth openness in [0, 1], aligned to manifest fps. */
  frames: number[];
}

export interface LipSyncManifest {
  version: 1;
  fps: number;
  segments: LipSyncSegment[];
}

export function clampOpenness(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function smoothOpennessSeries(values: number[], radius = 1): number[] {
  if (values.length === 0) return [];
  if (radius <= 0) return values.map(clampOpenness);

  return values.map((_, index) => {
    let sum = 0;
    let count = 0;
    for (let offset = -radius; offset <= radius; offset += 1) {
      const sample = values[index + offset];
      if (typeof sample === 'number') {
        sum += sample;
        count += 1;
      }
    }
    return clampOpenness(count > 0 ? sum / count : 0);
  });
}
