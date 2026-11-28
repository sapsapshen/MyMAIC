'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface RecorderState {
  isSupported: boolean;
  isRecording: boolean;
  error: string | null;
  start: () => Promise<void>;
  stop: () => Promise<Blob | null>;
}

interface RecorderMessages {
  unsupported?: string;
  denied?: string;
}

export function useAudioRecorder(messages: RecorderMessages = {}): RecorderState {
  const unsupportedMessage = messages.unsupported ?? 'MediaRecorder is not supported in this browser.';
  const deniedMessage = messages.denied ?? 'Unable to access microphone.';
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const isSupported = useMemo(
    () => typeof window !== 'undefined' && !!window.MediaRecorder && !!navigator.mediaDevices,
    [],
  );

  // Cleanup on unmount: stop all MediaStream tracks
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
        recorderRef.current = null;
      }
    };
  }, []);

  const start = useCallback(async () => {
    if (!isSupported) {
      setError(unsupportedMessage);
      return;
    }

    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.start();
      recorderRef.current = recorder;
      streamRef.current = stream;
      setIsRecording(true);
    } catch {
      setError(deniedMessage);
    }
  }, [deniedMessage, isSupported, unsupportedMessage]);

  const stop = useCallback(async () => {
    const recorder = recorderRef.current;
    if (!recorder) return null;

    const stopPromise = new Promise<Blob | null>((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        chunksRef.current = [];
        recorderRef.current = null;

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }

        setIsRecording(false);
        resolve(blob.size > 0 ? blob : null);
      };

      recorder.stop();
    });

    const timeoutPromise = new Promise<Blob | null>((resolve) => {
      setTimeout(() => {
        // Force cleanup if onstop never fires
        chunksRef.current = [];
        recorderRef.current = null;

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }

        setIsRecording(false);
        resolve(null);
      }, 5000);
    });

    return Promise.race([stopPromise, timeoutPromise]);
  }, []);

  return {
    isSupported,
    isRecording,
    error,
    start,
    stop,
  };
}
