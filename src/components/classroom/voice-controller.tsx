'use client';

import { forwardRef, useCallback, useImperativeHandle, useMemo, useState } from 'react';
import { useBrowserTTS } from '@/lib/hooks/use-browser-tts';
import type { GeneratedScene, ProviderSettings, TTSProviderId } from '@/lib/types';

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

const TTS_GPU_REQUIRED_ALERT = '条件（GPU）计算资源不满足使用';

/**
 * VoiceController encapsulates TTS playback and voice state for the classroom.
 * Extracted from ClassroomShell to isolate speech synthesis concerns.
 *
 * Migration note: This component will eventually own all TTS/ASR state currently
 * inline in classroom-shell.tsx (voiceEnabled, ttsProviderId, speakTeacherReply, etc.)
 */
export const VoiceController = forwardRef<VoiceControllerHandle, VoiceControllerProps>(
  function VoiceController({ scenes, currentSceneIndex, language, providerSettings, onSpeakingChange }, ref) {
    const [voiceEnabled, setVoiceEnabled] = useState(true);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [currentSpeakingSceneId, setCurrentSpeakingSceneId] = useState<string | null>(null);
    const [isBusy, setIsBusy] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);

    const tts = useBrowserTTS();

    const currentScene = scenes[currentSceneIndex] ?? null;

    const playNarration = useCallback(
      async (text: string, options?: NarrationOptions) => {
        if (!voiceEnabled || !text.trim()) return;

        const sceneId = currentScene?.id ?? null;
        setIsBusy(true);
        setStatusMessage(null);

        try {
          const response = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: text.trim(),
              language,
              rate: options?.rate ?? 1,
              volume: options?.volume ?? 1,
              providerId: providerSettings.tts.providerId,
              providerOptions: {
                openaiApiKey: providerSettings.tts.openaiApiKey,
                openaiBaseUrl: providerSettings.tts.openaiBaseUrl,
                openaiModel: providerSettings.tts.openaiModel,
                openaiVoice: providerSettings.tts.openaiVoice,
                timeoutMs: providerSettings.tts.timeoutMs,
              },
            }),
          });

          const payload = (await response.json().catch(() => ({}))) as {
            normalizedText?: string;
            language?: 'zh-CN' | 'en-US' | 'es-ES';
            rate?: number;
            volume?: number;
            provider?: string;
            error?: string;
            code?: string;
          };

          if (!response.ok || !payload.normalizedText) {
            if (payload.code === 'TTS_GPU_REQUIRED') {
              setStatusMessage(TTS_GPU_REQUIRED_ALERT);
            }
            return;
          }

          setCurrentSpeakingSceneId(sceneId);
          setIsSpeaking(true);
          onSpeakingChange?.(true);

          tts.speak(payload.normalizedText, {
            language: payload.language,
            rate: payload.rate,
            volume: payload.volume,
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
