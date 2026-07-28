'use client';

import { forwardRef, useCallback, useImperativeHandle, useState } from 'react';
import { useEdgeTTS } from '@/lib/hooks/use-edge-tts';
import type { GeneratedScene, ProviderSettings } from '@/lib/types';

export interface VoiceControllerProps {
  scenes: GeneratedScene[];
  currentSceneIndex: number;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  providerSettings: ProviderSettings;
  onSpeakingChange?: (isSpeaking: boolean) => void;
}

export interface VoiceControllerHandle {
  isSpeaking: boolean;
  playNarration: (text: string, options?: NarrationOptions) => Promise<void>;
  stopNarration: () => void;
  voiceEnabled: boolean;
  setVoiceEnabled: (enabled: boolean) => void;
}

interface NarrationOptions {
  rate?: number;
  volume?: number;
  onEnd?: () => void;
  onError?: () => void;
}

/**
 * VoiceController encapsulates Edge TTS playback and voice state for the classroom.
 */
export const VoiceController = forwardRef<VoiceControllerHandle, VoiceControllerProps>(
  function VoiceController({ scenes, currentSceneIndex, language, providerSettings, onSpeakingChange }, ref) {
    const [voiceEnabled, setVoiceEnabled] = useState(true);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [currentSpeakingSceneId, setCurrentSpeakingSceneId] = useState<string | null>(null);
    const [isBusy, setIsBusy] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);

    const tts = useEdgeTTS();

    const currentScene = scenes[currentSceneIndex] ?? null;

    const playNarration = useCallback(
      async (text: string, options?: NarrationOptions) => {
        if (!voiceEnabled || !text.trim()) return;

        const sceneId = currentScene?.id ?? null;
        setIsBusy(true);
        setStatusMessage(null);

        try {
          setCurrentSpeakingSceneId(sceneId);
          setIsSpeaking(true);
          onSpeakingChange?.(true);

          await tts.speak(text.trim(), {
            language,
            rate: options?.rate ?? 1,
            volume: options?.volume ?? 1,
            timeoutMs: providerSettings.tts.timeoutMs,
            onEnd: () => {
              setIsSpeaking(false);
              setCurrentSpeakingSceneId(null);
              onSpeakingChange?.(false);
              options?.onEnd?.();
            },
            onError: () => {
              setIsSpeaking(false);
              setCurrentSpeakingSceneId(null);
              onSpeakingChange?.(false);
              options?.onError?.();
            },
          });
        } catch {
          setStatusMessage('语音合成失败');
        } finally {
          setIsBusy(false);
        }
      },
      [voiceEnabled, language, providerSettings.tts, tts, currentScene?.id, onSpeakingChange],
    );

    const stopNarration = useCallback(() => {
      tts.stop();
      setIsSpeaking(false);
      setCurrentSpeakingSceneId(null);
      onSpeakingChange?.(false);
    }, [tts, onSpeakingChange]);

    useImperativeHandle(ref, () => ({
      isSpeaking,
      playNarration,
      stopNarration,
      voiceEnabled,
      setVoiceEnabled,
    }), [isSpeaking, playNarration, stopNarration, voiceEnabled]);

    // Renderless controller — no visible UI output
    return null;
  },
);
