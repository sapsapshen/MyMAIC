'use client';

import { useEffect, useRef, useState } from 'react';
import { clampOpenness } from '@/lib/lip-sync';

/**
 * A restrained fallback mouth cadence for sources that do not expose PCM data.
 * It closes immediately when narration stops.
 */
export function useSpeakingMouthOpenness(isSpeaking: boolean, speechBoundary = 0) {
  const [mouthOpenness, setMouthOpenness] = useState(0);
  const boundaryRef = useRef({ token: speechBoundary, at: 0 });

  useEffect(() => {
    if (boundaryRef.current.token !== speechBoundary) {
      boundaryRef.current = { token: speechBoundary, at: performance.now() };
    }
  }, [speechBoundary]);

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isSpeaking || reduceMotion) {
      setMouthOpenness(0);
      return;
    }

    const startedAt = performance.now();
    let frameId = 0;
    let previousUpdate = 0;
    let current = 0;

    const tick = (now: number) => {
      const elapsed = (now - startedAt) / 1000;
      if (now - previousUpdate >= 1000 / 30) {
        const syllable = 0.48
          + Math.sin(elapsed * 14.2) * 0.25
          + Math.sin(elapsed * 25.7 + 0.8) * 0.17;
        const briefClosure = Math.sin(elapsed * 4.1 + 0.35) < -0.83 ? 0.16 : 1;
        // A short playback-progress pulse keeps the portrait coupled to the
        // current utterance while this cadence remains the fallback.
        const boundaryElapsed = boundaryRef.current.at > 0
          ? now - boundaryRef.current.at
          : Number.POSITIVE_INFINITY;
        const boundaryPulse = boundaryElapsed < 180
          ? (1 - boundaryElapsed / 180) * 0.3
          : 0;
        const target = clampOpenness(syllable * briefClosure + boundaryPulse);
        current += (target - current) * 0.48;
        setMouthOpenness(current);
        previousUpdate = now;
      }
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
      setMouthOpenness(0);
    };
  }, [isSpeaking]);

  return mouthOpenness;
}

/**
 * Uses the PCM energy from the Edge-generated HTMLAudioElement when available.
 * This gives the classroom avatar a real audio-driven mouth, while callers can
 * retain the cadence fallback for non-audio sources.
 */
export function useAudioMouthOpenness(audioElement: HTMLAudioElement | null, isSpeaking: boolean) {
  const [mouthOpenness, setMouthOpenness] = useState(0);

  useEffect(() => {
    if (!audioElement || !isSpeaking || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMouthOpenness(0);
      return;
    }

    const AudioContextConstructor = window.AudioContext
      ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return;

    const context = new AudioContextConstructor();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.68;
    const samples = new Uint8Array(analyser.fftSize);
    let source: MediaElementAudioSourceNode;
    let frameId = 0;
    let previous = 0;

    try {
      source = context.createMediaElementSource(audioElement);
      source.connect(analyser);
      analyser.connect(context.destination);
      void context.resume().catch(() => undefined);
    } catch {
      void context.close().catch(() => undefined);
      return;
    }

    const tick = () => {
      analyser.getByteTimeDomainData(samples);
      let squareSum = 0;
      for (const sample of samples) {
        const normalized = (sample - 128) / 128;
        squareSum += normalized * normalized;
      }
      const rms = Math.sqrt(squareSum / samples.length);
      const target = clampOpenness((rms - 0.012) * 13.5);
      previous += (target - previous) * 0.42;
      setMouthOpenness(previous);
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
      source.disconnect();
      analyser.disconnect();
      void context.close().catch(() => undefined);
      setMouthOpenness(0);
    };
  }, [audioElement, isSpeaking]);

  return mouthOpenness;
}
