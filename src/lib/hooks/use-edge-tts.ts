'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type VoiceLanguage = 'zh-CN' | 'en-US' | 'es-ES';

interface EdgeSpeakOptions {
  language?: VoiceLanguage;
  rate?: number;
  volume?: number;
  timeoutMs?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export interface EdgeTTSState {
  isSupported: boolean;
  isSpeaking: boolean;
  /** Advances when the Edge audio starts or emits playback progress. */
  speechBoundary: number;
  /** The active Edge-generated audio, used to drive the classroom avatar. */
  audioElement: HTMLAudioElement | null;
  speak: (text: string, options?: EdgeSpeakOptions) => Promise<void>;
  stop: () => void;
}

interface TTSFailurePayload {
  error?: string;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

/**
 * Plays only audio synthesized by the server-side Edge TTS runtime. The hook
 * deliberately does not fall back to browser SpeechSynthesis, so classroom
 * quick actions always use the configured Microsoft Edge neural voice.
 */
export function useEdgeTTS(): EdgeTTSState {
  const isSupported = useMemo(
    () => typeof window !== 'undefined' && typeof window.Audio !== 'undefined',
    [],
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechBoundary, setSpeechBoundary] = useState(0);
  const [audioElement, setAudioElement] = useState<HTMLAudioElement | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const requestTokenRef = useRef(0);

  const releaseActiveAudio = useCallback(() => {
    const audio = activeAudioRef.current;
    if (audio) {
      audio.pause();
      audio.onplaying = null;
      audio.ontimeupdate = null;
      audio.onended = null;
      audio.onerror = null;
      audio.removeAttribute('src');
      audio.load();
    }

    activeAudioRef.current = null;
    setAudioElement(null);

    const objectUrl = activeObjectUrlRef.current;
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      activeObjectUrlRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    requestTokenRef.current += 1;
    releaseActiveAudio();
    setIsSpeaking(false);
    setSpeechBoundary((current) => current + 1);
  }, [releaseActiveAudio]);

  const speak = useCallback(async (text: string, options: EdgeSpeakOptions = {}) => {
    if (!isSupported || !text.trim()) {
      throw new Error('Edge TTS audio playback is not supported by this browser.');
    }

    stop();
    const requestToken = ++requestTokenRef.current;
    const language = options.language ?? 'zh-CN';
    const rate = clamp(options.rate ?? 1, 0.5, 2);
    const volume = clamp(options.volume ?? 1, 0, 1);

    let response: Response;
    try {
      response = await fetch('/api/tts/audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text.trim(),
          language,
          rate,
          volume,
          providerId: 'edge-tts',
          providerOptions: {
            timeoutMs: options.timeoutMs,
          },
        }),
      });
    } catch {
      if (requestToken === requestTokenRef.current) {
        options.onError?.();
      }
      throw new Error('Edge TTS request could not be completed.');
    }

    if (!response.ok) {
      const failure = (await response.json().catch(() => ({}))) as TTSFailurePayload;
      if (requestToken === requestTokenRef.current) {
        options.onError?.();
      }
      throw new Error(failure.error || 'Edge TTS synthesis failed.');
    }

    const blob = await response.blob();
    if (requestToken !== requestTokenRef.current) return;

    const objectUrl = URL.createObjectURL(blob);
    const audio = new Audio(objectUrl);
    // Volume and rate are rendered by Edge TTS. Keep browser playback neutral
    // so those requested values are applied exactly once.
    audio.volume = 1;
    audio.preload = 'auto';

    const finish = (didError: boolean) => {
      if (requestToken !== requestTokenRef.current) return;
      activeAudioRef.current = null;
      setAudioElement(null);
      setIsSpeaking(false);
      setSpeechBoundary((current) => current + 1);
      URL.revokeObjectURL(objectUrl);
      if (activeObjectUrlRef.current === objectUrl) {
        activeObjectUrlRef.current = null;
      }
      if (didError) {
        options.onError?.();
      } else {
        options.onEnd?.();
      }
    };

    audio.onplaying = () => {
      if (requestToken !== requestTokenRef.current) return;
      setIsSpeaking(true);
      setSpeechBoundary((current) => current + 1);
      options.onStart?.();
    };
    audio.ontimeupdate = () => {
      if (requestToken === requestTokenRef.current) {
        setSpeechBoundary((current) => current + 1);
      }
    };
    audio.onended = () => finish(false);
    audio.onerror = () => finish(true);

    activeAudioRef.current = audio;
    activeObjectUrlRef.current = objectUrl;
    setAudioElement(audio);

    try {
      await audio.play();
    } catch (error) {
      if (requestToken === requestTokenRef.current) {
        finish(true);
      }
      throw error instanceof Error ? error : new Error('Edge TTS audio playback failed.');
    }
  }, [isSupported, stop]);

  useEffect(() => stop, [stop]);

  return {
    isSupported,
    isSpeaking,
    speechBoundary,
    audioElement,
    speak,
    stop,
  };
}
