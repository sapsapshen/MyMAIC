/**
 * Shared types for the Remotion slideshow composition.
 * These mirror the data previously passed to HyperFrames via HTML data attributes.
 */

export interface SlideTheme {
  canvas: string;
  card: string;
  accent: string;
  text: string;
  subtext: string;
  footer: string;
}

export interface SlideData {
  id: string;
  index: number;
  title: string;
  bullets: string[];
  narration: string;
  kicker: string;
  audioSrc: string;
  snapshotImage?: string;
  startFrame: number;
  durationFrames: number;
  audioStartFrame: number;
  audioDurationFrames: number;
  /** Per-audio-frame mouth openness values in [0, 1]. */
  lipSyncOpenness?: number[];
  theme: SlideTheme;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  totalSlides: number;
}

export interface TeacherAvatarProps {
  name: string;
  accentColor: string;
}

export interface SlideshowProps {
  title: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  slides: SlideData[];
  totalDurationFrames: number;
  width: number;
  height: number;
  fps: number;
  teacher?: TeacherAvatarProps;
}
