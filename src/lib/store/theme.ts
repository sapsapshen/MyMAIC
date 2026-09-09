'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * MyMAIC dual-theme contract.
 *
 * Only `campus-light` and `charter-navy` are valid. Any legacy persisted
 * value (`vivid`, `high-contrast`, `classic`, `dark`, or anything unknown)
 * is invalid and falls back to `campus-light` — no compatibility mapping.
 * The storage key `mymaic-theme` is preserved.
 */
export type ThemeId = 'campus-light' | 'charter-navy';

export const DEFAULT_THEME_ID: ThemeId = 'campus-light';

const VALID_THEME_IDS = new Set<ThemeId>(['campus-light', 'charter-navy']);

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && VALID_THEME_IDS.has(value as ThemeId);
}

interface ThemeStore {
  themeId: ThemeId;
  setTheme: (id: ThemeId) => void;
}

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      themeId: DEFAULT_THEME_ID,
      setTheme: (themeId) => set({ themeId }),
    }),
    {
      name: 'mymaic-theme',
      merge: (persistedState, currentState) => {
        const persistedTheme = (persistedState as { themeId?: unknown } | undefined)?.themeId;

        if (!isThemeId(persistedTheme)) {
          return currentState;
        }

        return {
          ...currentState,
          themeId: persistedTheme,
        };
      },
    }
  )
);
