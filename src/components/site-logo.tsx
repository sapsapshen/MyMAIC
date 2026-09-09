'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

export type BrandLogoVariant = 'full' | 'mark' | 'auto';

interface SiteLogoProps {
  variant?: BrandLogoVariant;
  withLink?: boolean;
  className?: string;
}

function resolveAutoVariant(width: number): Exclude<BrandLogoVariant, 'auto'> {
  return width <= 920 ? 'mark' : 'full';
}

export function SiteLogo({ variant = 'auto', withLink = true, className }: SiteLogoProps) {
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
    className || null,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <span className={logoClassName} aria-label="MyMAIC">
      <span className="site-logo__mark" aria-hidden="true">
        <img src="/icon.png" alt="" width={26} height={26} className="site-logo__mark-img" />
      </span>
      {resolvedVariant === 'full' ? (
        <span className="site-logo__wordmark" aria-hidden="true">
          MyMAIC
        </span>
      ) : null}
    </span>
  );

  if (!withLink) return content;

  return (
    <Link href="/" aria-label="Go to home">
      {content}
    </Link>
  );
}
