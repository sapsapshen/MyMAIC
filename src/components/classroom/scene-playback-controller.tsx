'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { GeneratedScene } from '@/lib/types';

export interface ScenePlaybackControllerProps {
  scenes: GeneratedScene[];
  onSceneChange?: (sceneId: string, index: number) => void;
  autoPlayIntervalMs?: number;
}

export interface ScenePlaybackControllerHandle {
  currentSceneIndex: number;
  goToScene: (index: number) => void;
  nextScene: () => void;
  prevScene: () => void;
  isAutoPlaying: boolean;
  startAutoPlay: () => void;
  stopAutoPlay: () => void;
}

const DEFAULT_AUTOPLAY_INTERVAL_MS = 5000;

/**
 * ScenePlaybackController encapsulates scene navigation and auto-play logic.
 * Extracted from ClassroomShell to isolate scene sequencing concerns.
 *
 * Migration note: This component will eventually own the activeSceneIndex,
 * isScenePlaying, and auto-play timer state currently inline in classroom-shell.tsx.
 */
export const ScenePlaybackController = forwardRef<ScenePlaybackControllerHandle, ScenePlaybackControllerProps>(
  function ScenePlaybackController({ scenes, onSceneChange, autoPlayIntervalMs }, ref) {
    const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
    const [isAutoPlaying, setIsAutoPlaying] = useState(false);
    const autoPlayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const sceneCount = scenes.length;
    const intervalMs = autoPlayIntervalMs ?? DEFAULT_AUTOPLAY_INTERVAL_MS;

    const goToScene = useCallback(
      (index: number) => {
        if (sceneCount === 0) return;
        const clamped = Math.max(0, Math.min(index, sceneCount - 1));
        if (clamped === currentSceneIndex) return;

        setCurrentSceneIndex(clamped);
        const scene = scenes[clamped];
        if (scene?.id) {
          onSceneChange?.(scene.id, clamped);
        }
      },
      [sceneCount, currentSceneIndex, scenes, onSceneChange],
    );

    const nextScene = useCallback(() => {
      if (sceneCount <= 1) return;
      const nextIndex = (currentSceneIndex + 1) % sceneCount;
      goToScene(nextIndex);
    }, [sceneCount, currentSceneIndex, goToScene]);

    const prevScene = useCallback(() => {
      if (sceneCount <= 1) return;
      const prevIndex = (currentSceneIndex - 1 + sceneCount) % sceneCount;
      goToScene(prevIndex);
    }, [sceneCount, currentSceneIndex, goToScene]);

    const stopAutoPlay = useCallback(() => {
      if (autoPlayTimerRef.current !== null) {
        clearInterval(autoPlayTimerRef.current);
        autoPlayTimerRef.current = null;
      }
      setIsAutoPlaying(false);
    }, []);

    const startAutoPlay = useCallback(() => {
      if (sceneCount <= 1) return;
      stopAutoPlay();
      setIsAutoPlaying(true);
      autoPlayTimerRef.current = setInterval(() => {
        setCurrentSceneIndex((current) => {
          const next = (current + 1) % sceneCount;
          const scene = scenes[next];
          if (scene?.id) {
            onSceneChange?.(scene.id, next);
          }
          return next;
        });
      }, intervalMs);
    }, [sceneCount, intervalMs, scenes, onSceneChange, stopAutoPlay]);

    // Clean up timer on unmount
    useEffect(() => {
      return () => {
        if (autoPlayTimerRef.current !== null) {
          clearInterval(autoPlayTimerRef.current);
        }
      };
    }, []);

    // Reset index when scenes list changes length
    useEffect(() => {
      setCurrentSceneIndex(0);
      stopAutoPlay();
    }, [sceneCount, stopAutoPlay]);

    useImperativeHandle(ref, () => ({
      currentSceneIndex,
      goToScene,
      nextScene,
      prevScene,
      isAutoPlaying,
      startAutoPlay,
      stopAutoPlay,
    }), [currentSceneIndex, goToScene, nextScene, prevScene, isAutoPlaying, startAutoPlay, stopAutoPlay]);

    // Renderless controller — no visible UI output
    return null;
  },
);
