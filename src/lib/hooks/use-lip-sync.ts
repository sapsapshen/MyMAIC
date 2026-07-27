'use client';

import { useEffect, useState } from 'react';
import { clampOpenness } from '@/lib/lip-sync';

/**
 * Browser SpeechSynthesis does not expose its PCM stream. This creates a
 * restrained, speech-like mouth cadence while the browser reports active TTS,
 * and closes the mouth immediately when narration stops.
 */
export function useSpeakingMouthOpenness(isSpeaking: boolean) {
  const [mouthOpenness, setMouthOpenness] = useState(0);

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
        const target = clampOpenness(syllable * briefClosure);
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
