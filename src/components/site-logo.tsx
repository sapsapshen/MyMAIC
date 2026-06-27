'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { BRAND, type BrandLogoSurface, type BrandLogoVariant } from '@/lib/brand';

interface SiteLogoProps {
  variant?: BrandLogoVariant;
  surface?: BrandLogoSurface;
  withLink?: boolean;
  className?: string;
}

function resolveAutoVariant(width: number): Exclude<BrandLogoVariant, 'auto'> {
  return width <= 920 ? 'mark' : 'full';
}

export function SiteLogo({
  variant = 'auto',
  surface = 'default',
  withLink = true,
  className,
}: SiteLogoProps) {
  const [viewportWidth, setViewportWidth] = useState<number>(
    typeof window === 'undefined' ? 1280 : window.innerWidth,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const resolvedVariant = useMemo<Exclude<BrandLogoVariant, 'auto'>>(() => {
    if (variant === 'auto') return resolveAutoVariant(viewportWidth);
    return variant;
  }, [variant, viewportWidth]);

  const src = resolvedVariant === 'mark' ? BRAND.assets.mark : BRAND.assets.full;
  const dimensions =
    resolvedVariant === 'mark'
      ? { width: BRAND.sizing.mark.preferredWidth, height: BRAND.sizing.mark.preferredWidth }
      : { width: BRAND.sizing.full.preferredWidth, height: 77 };

  const logoClassName = [
    'site-logo',
    resolvedVariant === 'mark' ? 'site-logo--mark' : 'site-logo--full',
    surface === 'dark' ? 'site-logo--on-dark' : null,
    className || null,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <span className={logoClassName}>
      <Image
        src={src}
        alt={BRAND.name}
        width={dimensions.width}
        height={dimensions.height}
        priority
      />
    </span>
  );

  if (!withLink) return content;

  return (
    <Link href="/" aria-label="Go to home">
      {content}
    </Link>
  );
}
