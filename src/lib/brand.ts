export const BRAND = {
  name: 'aristAI',
  tagline: 'Generative Learning Studio',
  assets: {
    full: '/logo-full.webp',
    mark: '/logo-mark.png',
  },
  sizing: {
    full: {
      minWidth: 140,
      preferredWidth: 300,
      maxWidth: 420,
    },
    mark: {
      minWidth: 36,
      preferredWidth: 48,
      maxWidth: 64,
    },
  },
  safeArea: {
    x: 12,
    y: 12,
  },
} as const;

export type BrandLogoVariant = 'full' | 'mark' | 'auto';
export type BrandLogoSurface = 'default' | 'dark';
