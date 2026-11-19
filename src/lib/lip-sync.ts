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

/* ------------------------------------------------------------------ *
 * Audio-driven mouth openness
 *
 * The classroom avatar is driven by the PCM energy of the Edge TTS
 * <audio> element. Levels are mapped on a dBFS scale instead of a raw
 * RMS gain: raw gains saturate on normal speech, which made the mouth
 * sit permanently wide open ("always shouting"). The scale below keeps
 * normal speech around 0.45–0.8, a shout below 0.9, and room noise at 0.
 * ------------------------------------------------------------------ */

/** Below this RMS level the signal is treated as silence (about -44 dBFS). */
export const MOUTH_SILENCE_GATE_DB = -44;
/** Level that maps to the loudest mouth opening (about -11 dBFS). */
export const MOUTH_FULL_SCALE_DB = -11;
/** The mouth never opens completely: a full shout stays visually restrained. */
export const MOUTH_MAX_OPENNESS = 0.9;
/** After this much continuous silence the mouth is snapped shut. */
export const MOUTH_SILENCE_SNAP_MS = 90;
/** Fast attack, slow release: speech reads crisp without a buzzing mouth. */
export const MOUTH_ATTACK_MS = 26;
export const MOUTH_RELEASE_MS = 55;

export interface OpennessMappingOptions {
  silenceGateDb?: number;
  fullScaleDb?: number;
  maxOpenness?: number;
}

/**
 * Maps a normalised RMS (0–1) to a mouth openness in [0, maxOpenness].
 * Returns 0 for silence so no fake cadence is needed to animate the mouth.
 */
export function rmsToOpenness(rms: number, options: OpennessMappingOptions = {}): number {
  const gateDb = options.silenceGateDb ?? MOUTH_SILENCE_GATE_DB;
  const fullDb = options.fullScaleDb ?? MOUTH_FULL_SCALE_DB;
  const maxOpenness = options.maxOpenness ?? MOUTH_MAX_OPENNESS;

  if (!Number.isFinite(rms) || rms <= 0) return 0;
  const db = 20 * Math.log10(rms);
  if (db <= gateDb) return 0;

  const linear = Math.min(1, (db - gateDb) / (fullDb - gateDb));
  // A slight curve keeps quiet syllables from looking like a shout.
  const shaped = Math.pow(linear, 1.15);
  return Math.min(maxOpenness, shaped * maxOpenness);
}

export interface OpennessSmoothingOptions {
  attackMs?: number;
  releaseMs?: number;
}

/**
 * One smoothing step towards `target`. Opening reacts quickly, closing decays
 * faster than a typical release so a stopped utterance is shut within ~150 ms.
 */
export function stepOpenness(
  previous: number,
  target: number,
  deltaMs: number,
  options: OpennessSmoothingOptions = {},
): number {
  const from = clampOpenness(previous);
  const to = clampOpenness(target);
  const attackMs = options.attackMs ?? MOUTH_ATTACK_MS;
  const releaseMs = options.releaseMs ?? MOUTH_RELEASE_MS;
  const dt = Number.isFinite(deltaMs) ? Math.min(64, Math.max(1, deltaMs)) : 1000 / 60;
  const tau = to > from ? attackMs : releaseMs;
  const factor = 1 - Math.exp(-dt / tau);
  const next = from + (to - from) * factor;
  if (to <= 0 && next < 0.02) return 0;
  return clampOpenness(next);
}

/* Minimal structural types so the driver can be unit tested with a fake
 * AudioContext, without pulling the DOM lib into the test. */
export interface MouthAnalyserLike {
  fftSize: number;
  smoothingTimeConstant: number;
  frequencyBinCount: number;
  getByteTimeDomainData(array: Uint8Array<ArrayBuffer>): void;
  connect(node: unknown): void;
  disconnect(): void;
}

export interface MouthSourceLike {
  connect(node: unknown): void;
  disconnect(): void;
}

export interface MouthContextLike {
  state: string;
  destination: unknown;
  createAnalyser(): MouthAnalyserLike;
  createMediaElementSource(element: unknown): MouthSourceLike;
  resume(): Promise<void> | void;
  close(): Promise<void> | void;
}

export interface MouthDriverOptions {
  createContext: () => MouthContextLike | null;
  now?: () => number;
}

export interface MouthDriver {
  /** Creates and resumes the AudioContext. Resolves true when it is running. */
  prepare(): Promise<boolean>;
  /** Binds the analyser to a media element. Returns false when unavailable. */
  attach(element: unknown): boolean;
  /** Reads the analyser and returns the smoothed openness in [0, 1]. */
  sample(nowMs?: number): number;
  /** Detaches the graph, closes the context and returns the mouth to rest. */
  stop(): void;
  dispose(): void;
  readonly level: number;
  readonly state: string;
}

const DEFAULT_FRAME_MS = 1000 / 60;

/**
 * Owns the WebAudio graph for one mouth. A single element is bound at a time;
 * the context is created and closed per utterance so the classroom never keeps
 * a live AudioContext after playback stops.
 */
export function createMouthDriver(options: MouthDriverOptions): MouthDriver {
  const now = options.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  let context: MouthContextLike | null = null;
  let analyser: MouthAnalyserLike | null = null;
  let source: MouthSourceLike | null = null;
  let samples: Uint8Array<ArrayBuffer> | null = null;
  let boundElement: unknown = null;
  let level = 0;
  let lastAt = 0;
  let silenceMs = 0;

  const detach = () => {
    try {
      source?.disconnect();
    } catch {
      // A closed context already dropped the connection.
    }
    try {
      analyser?.disconnect();
    } catch {
      // Same as above.
    }
    source = null;
    analyser = null;
    samples = null;
    boundElement = null;
    silenceMs = 0;
  };

  const driver: MouthDriver = {
    async prepare() {
      if (context && context.state !== 'closed') {
        if (context.state !== 'running') await context.resume();
        return context.state === 'running';
      }
      context = options.createContext();
      if (!context) return false;
      if (context.state !== 'running') await context.resume();
      return context.state === 'running';
    },

    attach(element) {
      if (!context || context.state === 'closed' || context.state !== 'running') return false;
      if (!element) return false;
      if (boundElement === element && analyser) return true;
      detach();
      try {
        const nextAnalyser = context.createAnalyser();
        nextAnalyser.fftSize = 512;
        // Time-domain data is not smoothed by the analyser itself; the driver
        // owns the smoothing so attack/release stay predictable.
        nextAnalyser.smoothingTimeConstant = 0;
        const nextSource = context.createMediaElementSource(element);
        nextSource.connect(nextAnalyser);
        nextAnalyser.connect(context.destination);
        analyser = nextAnalyser;
        source = nextSource;
        samples = new Uint8Array(nextAnalyser.fftSize);
        boundElement = element;
        lastAt = now();
        return true;
      } catch {
        // createMediaElementSource throws when the element is already bound.
        // Keep the audio playing and leave the mouth closed rather than
        // breaking playback.
        detach();
        return false;
      }
    },

    sample(nowMs) {
      if (!analyser || !samples) return 0;
      const stamp = typeof nowMs === 'number' ? nowMs : now();
      const dt = lastAt > 0 ? stamp - lastAt : DEFAULT_FRAME_MS;
      lastAt = stamp;

      analyser.getByteTimeDomainData(samples);
      let squareSum = 0;
      for (let i = 0; i < samples.length; i += 1) {
        const normalized = (samples[i] - 128) / 128;
        squareSum += normalized * normalized;
      }
      const rms = Math.sqrt(squareSum / samples.length);
      const target = rmsToOpenness(rms);

      if (target <= 0) {
        silenceMs += Math.max(0, dt);
        if (silenceMs >= MOUTH_SILENCE_SNAP_MS) {
          level = 0;
          return level;
        }
      } else {
        silenceMs = 0;
      }

      level = stepOpenness(level, target, dt);
      return level;
    },

    stop() {
      detach();
      level = 0;
      lastAt = 0;
      const closing = context;
      context = null;
      if (closing && closing.state !== 'closed') {
        try {
          void Promise.resolve(closing.close()).catch(() => undefined);
        } catch {
          // Already closed.
        }
      }
    },

    dispose() {
      driver.stop();
    },

    get level() {
      return level;
    },

    get state() {
      return context?.state ?? 'closed';
    },
  };

  return driver;
}
