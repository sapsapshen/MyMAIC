'use client';

import { useEffect, useRef, useState } from 'react';
import { createMouthDriver, type MouthContextLike, type MouthDriver } from '@/lib/lip-sync';

export interface MouthOpennessState {
  /** Smoothed mouth openness in [0, 1] read from the live TTS audio. */
  mouthOpenness: number;
  /** True only while the mouth is actually driven by analysed audio. */
  audioDriven: boolean;
}

function createBrowserAudioContext(): MouthContextLike | null {
  if (typeof window === 'undefined') return null;
  const Constructor = window.AudioContext
    ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Constructor) return null;
  try {
    return new Constructor() as unknown as MouthContextLike;
  } catch {
    return null;
  }
}

let sharedDriver: MouthDriver | null = null;
let sharedDriverUsers = 0;

function acquireDriver(): MouthDriver {
  sharedDriverUsers += 1;
  if (!sharedDriver) {
    sharedDriver = createMouthDriver({ createContext: createBrowserAudioContext });
  }
  return sharedDriver;
}

function releaseDriver() {
  sharedDriverUsers = Math.max(0, sharedDriverUsers - 1);
  if (sharedDriverUsers === 0 && sharedDriver) {
    sharedDriver.dispose();
    sharedDriver = null;
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Drives the classroom mouth from the PCM energy of the active TTS element.
 *
 * - The AudioContext is created and resumed on demand; the click that starts
 *   playback is the user gesture that unlocks it, so the first utterance is
 *   never silent-but-open ("audio with a frozen mouth").
 * - Only elements the analyser can really bind are reported as audio driven;
 *   when WebAudio is unavailable the mouth stays at rest instead of faking a
 *   cadence.
 * - The graph is torn down when playback stops or the avatar unmounts, so no
 *   AudioContext, RAF loop or media node survives the utterance.
 */
export function useAudioMouthOpenness(
  audioElement: HTMLAudioElement | null,
  isSpeaking: boolean,
): MouthOpennessState {
  const [state, setState] = useState<MouthOpennessState>({ mouthOpenness: 0, audioDriven: false });
  const driverRef = useRef<MouthDriver | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    if (prefersReducedMotion()) {
      setState({ mouthOpenness: 0, audioDriven: false });
      return undefined;
    }

    if (!audioElement || !isSpeaking) {
      driverRef.current?.stop();
      driverRef.current = null;
      setState({ mouthOpenness: 0, audioDriven: false });
      return undefined;
    }

    const driver = acquireDriver();
    driverRef.current = driver;
    let cancelled = false;
    let frameId = 0;

    const tick = () => {
      if (cancelled) return;
      const level = driver.sample();
      setState((previous) => (
        previous.audioDriven && previous.mouthOpenness === level
          ? previous
          : { mouthOpenness: level, audioDriven: true }
      ));
      frameId = window.requestAnimationFrame(tick);
    };

    void (async () => {
      const ready = await driver.prepare();
      if (cancelled) return;
      if (!ready) {
        // AudioContext could not run (blocked or unsupported): keep the mouth
        // at rest, the utterance itself still plays through the media element.
        driver.stop();
        setState({ mouthOpenness: 0, audioDriven: false });
        return;
      }
      const attached = driver.attach(audioElement);
      if (cancelled) return;
      setState({ mouthOpenness: 0, audioDriven: attached });
      if (attached) frameId = window.requestAnimationFrame(tick);
    })();

    return () => {
      cancelled = true;
      if (frameId) window.cancelAnimationFrame(frameId);
      driver.stop();
      driverRef.current = null;
      releaseDriver();
      setState({ mouthOpenness: 0, audioDriven: false });
    };
  }, [audioElement, isSpeaking]);

  return state;
}
