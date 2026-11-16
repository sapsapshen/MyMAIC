'use client';

import type { ReactNode } from 'react';

import { useIslandReducedMotion } from '@/lib/island';
import { IslandStyle } from '@/lib/island/content/island-style';
import { islandSize } from '@/lib/island/content/theme';

import { islandLightInk } from './island-palette';

const css = `
.icn-mc-ring-fill { transition: stroke-dashoffset 420ms cubic-bezier(0.22, 1, 0.36, 1); }
.icn-mc-ring-spin { animation: icn-mc-ring-rotate 1.1s linear infinite; transform-origin: 50% 50%; }
@keyframes icn-mc-ring-rotate { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .icn-mc-ring-fill { transition: none; }
  .icn-mc-ring-spin { animation: none; }
}
`;

interface IslandRingProps {
  /** Progress from 0 to 1; `null` draws the indeterminate arc. */
  value: number | null;
  /** Arc colour. */
  color: string;
  /** Unfilled arc colour. Defaults to a faint white. */
  track?: string;
  /** Outer size in pt. Defaults to 22, the compact glyph. */
  size?: number;
  thickness?: number;
  /** Drawn in the middle, usually a glyph. */
  children?: ReactNode;
}

/**
 * A ring that starts at 12 o'clock and fills clockwise, with round caps. It sits where the
 * compact presentation's leading glyph goes, so the ring's circle is concentric with the pill's
 * ends. With no measurable progress it holds a quarter arc and turns; reduced motion keeps the arc
 * still, since a spinner that cannot spin still reads as "in progress" beside a live status line.
 */
export function IslandRing({ value, color, track = islandLightInk.track, size = islandSize.compactGlyph, thickness = 2.5, children }: IslandRingProps) {
  const reduced = useIslandReducedMotion();
  const indeterminate = value === null || !Number.isFinite(value);
  const clamped = indeterminate ? 0 : Math.min(1, Math.max(0, value ?? 0));
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const arc = indeterminate ? 0.25 : clamped;

  return (
    <span style={{ position: 'relative', display: 'grid', placeItems: 'center', width: size, height: size, flex: 'none' }}>
      <IslandStyle id="mymaic-ring" css={css} />
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden
        style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}
      >
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={track} strokeWidth={thickness} />
        <circle
          className={!indeterminate && !reduced ? 'icn-mc-ring-fill' : indeterminate && !reduced ? 'icn-mc-ring-spin' : undefined}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - arc)}
          opacity={arc > 0 ? 1 : 0}
        />
      </svg>
      {children === undefined ? null : <span style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>{children}</span>}
    </span>
  );
}
