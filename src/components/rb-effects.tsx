'use client';

import { useRef, type ReactNode, type CSSProperties } from 'react';

/**
 * React-Bits-inspired SpotlightCard.
 * A pointer-following radial spotlight highlights the card on hover.
 * UI-only, CSS-driven (no heavy deps), reduced-motion friendly.
 * Wrap any existing card content; does not alter inner interactive elements.
 */
export function SpotlightCard({
  children,
  className = '',
  style,
  spotlightColor = 'rgba(255, 255, 255, 0.14)',
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** rgba string; spotlight tint */
  spotlightColor?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--spot-x', `${e.clientX - r.left}px`);
    el.style.setProperty('--spot-y', `${e.clientY - r.top}px`);
  };

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      className={`rb-spotlight-card ${className}`}
      style={{ ['--rb-spot' as string]: spotlightColor, ...style }}
    >
      {children}
    </div>
  );
}

/**
 * React-Bits-inspired ShinyText.
 * A slow, subtle horizontal sheen sweeps across the text.
 * Use sparingly for hero/CTA headlines. Reduced-motion disables the sweep.
 */
export function ShinyText({
  children,
  className = '',
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span className={`rb-shiny-text ${className}`} style={style}>
      {children}
    </span>
  );
}
