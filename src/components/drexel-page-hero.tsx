import Link from 'next/link';
import type { ReactNode } from 'react';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';

interface DrexelPageHeroProps {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: string;
  bgImage?: string;
  bgAlt?: string;
  carouselImages?: Array<{ src: string; alt: string }>;
  variant?: 'default' | 'tall';
  scrim?: 'default' | 'bottom';
  breadcrumb?: Array<{ label: string; href?: string }>;
  actions?: ReactNode;
  children?: ReactNode;
}

/**
 * Drexel-inspired page hero banner. Visual-only wrapper.
 * Does not manage state, routing, or data — callers retain all logic.
 */
export function DrexelPageHero({
  eyebrow,
  title,
  subtitle,
  bgImage,
  bgAlt = '',
  carouselImages,
  variant = 'default',
  scrim = 'default',
  breadcrumb,
  actions,
  children,
}: DrexelPageHeroProps) {
  const heroClass = `drexel-page-hero${bgImage || carouselImages ? ' drexel-page-hero--image' : ''}${variant === 'tall' ? ' drexel-page-hero--tall' : ''}`;
  return (
    <section className={heroClass}>
      {carouselImages && carouselImages.length > 0 ? (
        <AmbientImageCarousel images={carouselImages} asBackground overlay="scrim" />
      ) : bgImage ? (
        <>
          <img className="drexel-page-hero__bg" src={bgImage} alt={bgAlt} loading="eager" />
          <div className={`drexel-page-hero__scrim${scrim === 'bottom' ? ' drexel-page-hero__scrim--bottom' : ''}`} aria-hidden="true" />
        </>
      ) : null}
      <div className="drexel-page-hero__inner">
        {breadcrumb && breadcrumb.length > 0 ? (
          <nav className="drexel-breadcrumb" aria-label="Breadcrumb">
            {breadcrumb.map((crumb, i) => (
              <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {crumb.href ? (
                  <Link href={crumb.href}>{crumb.label}</Link>
                ) : (
                  <span aria-current="page">{crumb.label}</span>
                )}
                {i < breadcrumb.length - 1 ? <span className="drexel-breadcrumb__sep">/</span> : null}
              </span>
            ))}
          </nav>
        ) : null}
        {eyebrow ? <span className="drexel-page-hero__eyebrow">{eyebrow}</span> : null}
        <h1 className="drexel-page-hero__title">{title}</h1>
        {subtitle ? <p className="drexel-page-hero__subtitle">{subtitle}</p> : null}
        {actions ? <div className="drexel-page-hero__actions">{actions}</div> : null}
        {children}
      </div>
    </section>
  );
}
