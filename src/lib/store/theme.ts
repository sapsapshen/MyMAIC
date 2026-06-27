'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeId = 'vivid' | 'dark' | 'classic' | 'high-contrast';

const VALID_THEME_IDS = new Set<ThemeId>(['vivid', 'dark', 'classic', 'high-contrast']);

interface ThemeStore {
  themeId: ThemeId;
  setTheme: (id: ThemeId) => void;
}

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      themeId: 'classic',
      setTheme: (themeId) => set({ themeId }),
    }),
    {
      name: 'mymaic-theme',
      merge: (persistedState, currentState) => {
        const persistedTheme = (persistedState as { themeId?: string } | undefined)?.themeId;

        if (!persistedTheme || !VALID_THEME_IDS.has(persistedTheme as ThemeId)) {
          return currentState;
        }

        return {
          ...currentState,
          themeId: persistedTheme as ThemeId,
        };
      },
    }
  )
);
