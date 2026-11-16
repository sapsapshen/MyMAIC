/**
 * Ink and accents for a *transparent* island on MyMAIC's light ground.
 *
 * islandcn's vendored content kit is tuned for white-on-black (`islandInk`, `islandAccent`),
 * which is unreadable once the pill's fill is removed. These values are the light-ground
 * counterpart: every pair below clears WCAG AA (4.5:1) against both themes' `--c-page`
 * (#f4f7f2 campus-light, #f4f7fa charter-navy), so the same palette works in either theme.
 *
 * Kept here rather than in the vendored theme.ts: a registry refresh overwrites that file.
 */
export const islandLightInk = {
  /** Headlines and pill values. ~16:1 on either page colour. */
  primary: '#0b1220',
  /** Subtitles, captions, units. ~7.5:1. */
  secondary: '#3d4756',
  /** Unfilled part of rings and bars. */
  track: 'rgba(11, 18, 32, 0.16)',
} as const;

export const islandLightAccent = {
  green: '#176b4d',
  purple: '#6d28d9',
  orange: '#b45309',
  red: '#b91c1c',
  sky: '#0369a1',
  blue: '#1d4ed8',
} as const;

export type IslandLightAccentName = keyof typeof islandLightAccent;
