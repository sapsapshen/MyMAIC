'use client';

import { useCallback, useMemo, useState } from 'react';

interface SpeakOptions {
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  rate?: number;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

interface TTSState {
  isSupported: boolean;
  isSpeaking: boolean;
  speak: (text: string, options?: SpeakOptions) => void;
  stop: () => void;
}

export function useBrowserTTS(): TTSState {
  const isSupported = useMemo(
    () => typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined',
    [],
  );
  const [isSpeaking, setIsSpeaking] = useState(false);

  const stop = useCallback(() => {
    if (!isSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [isSupported]);

  const speak = useCallback(
    (text: string, options: SpeakOptions = {}) => {
      if (!isSupported || !text.trim()) return;

      const {
        language = 'zh-CN',
        rate = 1,
        volume = 1,
        onStart,
        onEnd,
        onError,
      } = options;

      stop();
      const utterance = new SpeechSynthesisUtterance(text.trim());
      utterance.lang = language;
      utterance.rate = Math.min(2, Math.max(0.5, rate));
      utterance.volume = Math.min(1, Math.max(0, volume));
      utterance.pitch = 1;

      utterance.onstart = () => {
        setIsSpeaking(true);
        onStart?.();
      };
      utterance.onend = () => {
        setIsSpeaking(false);
        onEnd?.();
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        onError?.();
      };

      window.speechSynthesis.speak(utterance);
    },
    [isSupported, stop],
  );

  return {
    isSupported,
    isSpeaking,
    speak,
    stop,
  };
}
