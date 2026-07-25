'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type BrowserSpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface ASRState {
  isSupported: boolean;
  isRecording: boolean;
  transcript: string;
  error: string | null;
  start: () => void;
  stop: () => void;
  clear: () => void;
}

function getRecognitionCtor(): BrowserSpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;

  const maybeCtor = (
    window as typeof window & {
      SpeechRecognition?: BrowserSpeechRecognitionCtor;
      webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
    }
  ).SpeechRecognition;

  const maybeWebkitCtor = (
    window as typeof window & {
      SpeechRecognition?: BrowserSpeechRecognitionCtor;
      webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
    }
  ).webkitSpeechRecognition;

  return maybeCtor ?? maybeWebkitCtor ?? null;
}

export function useBrowserASR(language: 'zh-CN' | 'en-US' | 'es-ES' = 'zh-CN'): ASRState {
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recognitionCtor = useMemo(() => getRecognitionCtor(), []);
  const isSupported = Boolean(recognitionCtor);

  // Cleanup on unmount: abort recognition if active
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }
    };
  }, []);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsRecording(false);
  }, []);

  const start = useCallback(() => {
    if (!recognitionCtor) {
      setError('Browser ASR is not supported in this environment.');
      return;
    }

    setError(null);

    const recognition = new recognitionCtor();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      const typed = event as {
        results: ArrayLike<{
          0: { transcript: string };
          isFinal?: boolean;
        }>;
      };

      let full = '';
      for (let i = 0; i < typed.results.length; i += 1) {
        const segment = typed.results[i]?.[0]?.transcript ?? '';
        full += segment;
      }
      setTranscript(full.trim());
    };

    recognition.onerror = () => {
      setError('Voice recognition failed. Please retry.');
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  }, [language, recognitionCtor]);

  const clear = useCallback(() => {
    setTranscript('');
    setError(null);
  }, []);

  return {
    isSupported,
    isRecording,
    transcript,
    error,
    start,
    stop,
    clear,
  };
}
