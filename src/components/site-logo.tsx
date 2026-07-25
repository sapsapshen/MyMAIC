'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { type BrandLogoSurface, type BrandLogoVariant } from '@/lib/brand';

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

  const logoClassName = [
    'site-logo',
    resolvedVariant === 'mark' ? 'site-logo--mark' : 'site-logo--full',
    surface === 'dark' ? 'site-logo--on-dark' : null,
    className || null,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <span className={logoClassName} aria-label="MyMAIC">
      {resolvedVariant === 'full' ? (
        <Image
          src="/logo-full.webp"
          alt="aristAI"
          width={160}
          height={40}
          priority
          className="site-logo__image"
          style={{ height: '28px', width: 'auto', maxHeight: '28px', objectFit: 'contain', display: 'block' }}
        />
      ) : (
        <span className="site-logo__glyph" aria-hidden="true">M</span>
      )}
    </span>
  );

  if (!withLink) return content;

  return (
    <Link href="/" aria-label="Go to home">
      {content}
    </Link>
  );
}
