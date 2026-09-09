'use client';

import { useEffect, useState } from 'react';

interface AmbientImageCarouselProps {
  images: Array<{ src: string; alt: string }>;
  /** when true, the carousel absolutely fills its relative parent (background layer) */
  asBackground?: boolean;
  /** optional overlay: 'scrim' paints a legibility scrim over the images */
  overlay?: 'scrim';
  /** per-slide dwell time in ms (default 6000) */
  intervalMs?: number;
}

/**
 * Ambient crossfade image carousel. Visual-only UI layer.
 * Cycles one slide into `.amb-carousel__slide--active` at a time;
 * the crossfade + slow zoom are handled in CSS via transitions.
 * Respects prefers-reduced-motion: shows the first slide only.
 */
export function AmbientImageCarousel({
  images,
  asBackground = false,
  overlay,
  intervalMs = 6000,
}: AmbientImageCarouselProps) {
  const [active, setActive] = useState(0);
  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (reduceMotion || !images || images.length < 2) return;
    const id = window.setInterval(() => {
      setActive((i) => (i + 1) % images.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [images, intervalMs, reduceMotion]);

  if (!images || images.length === 0) return null;

  return (
    <div className={`amb-carousel${asBackground ? ' amb-carousel--bg' : ''}`} aria-hidden="true">
      {images.map((img, i) => (
        <img
          key={i}
          src={img.src}
          alt=""
          className={`amb-carousel__slide${i === active ? ' amb-carousel__slide--active' : ''}`}
          loading={i === 0 ? 'eager' : 'lazy'}
        />
      ))}
      {overlay === 'scrim' ? <div className="amb-carousel__scrim" /> : null}
    </div>
  );
}
