/**
 * Themed Homepage Building Blocks
 *
 * Import these into the existing page.tsx to add theme-aware UI elements.
 *
 * Usage in page.tsx:
 *   import { ThemedHeroSection, ThemedFeatureSection } from './home-blocks';
 */
'use client';

import { ThemeAwareHero } from '@/components/theme-aware-hero';
import { SceneShowcase } from '@/components/scene-showcase';

export { ThemeAwareHero, SceneShowcase };

interface ThemedHeroSectionProps {
  locale: 'zh-CN' | 'en-US' | 'es-ES';
}

/**
 * Hero section with animated image gallery showing classroom scenes.
 * Place in the hero sidebar area of page.tsx.
 */
export function ThemedHeroSection({ locale }: ThemedHeroSectionProps) {
  return <ThemeAwareHero locale={locale} />;
}

interface ThemedFeatureSectionProps {
  locale: 'zh-CN' | 'en-US' | 'es-ES';
  variant?: 'grid' | 'pills';
}

/**
 * Shows all 5 classroom scene types: Slides, Quiz, Whiteboard, Discussion, PBL.
 * variant="pills" = compact inline chips; variant="grid" = full cards.
 */
export function ThemedFeatureSection({ locale, variant = 'grid' }: ThemedFeatureSectionProps) {
  return <SceneShowcase locale={locale} variant={variant} />;
}
