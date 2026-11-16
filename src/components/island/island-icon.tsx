'use client';

import type { ComponentType, CSSProperties } from 'react';

import { islandSize, tint } from '@/lib/island/content/theme';

import { islandLightInk } from './island-palette';

/** Any icon set component that takes a size, a colour and a stroke — lucide-react qualifies. */
export type IslandIconComponent = ComponentType<{ size?: number; color?: string; strokeWidth?: number; style?: CSSProperties }>;

/**
 * Icon sets draw inside a padded grid, so their ink covers about 80% of the box. Drawing the icon
 * 10% over the box puts that ink at ~19.5 pt inside a 22 pt box, which is what makes it concentric
 * with the pill's ends. (Same fit islandcn measures for foreign icons; their `Glyph` wrapper can't
 * be vendored because it types itself against @hugeicons.)
 */
const inkScale = 1.1;

interface IslandGlyphProps {
  icon: IslandIconComponent;
  /** Icon colour. Defaults to the island's primary ink (white). */
  color?: string;
  /** Box size in pt. Defaults to 22, the compact glyph. */
  size?: number;
  strokeWidth?: number;
}

export function IslandGlyph({ icon: Icon, color = islandLightInk.primary, size = islandSize.compactGlyph, strokeWidth = 2.2 }: IslandGlyphProps) {
  const overflow = (size * (inkScale - 1)) / 2;

  return (
    <span
      aria-hidden
      style={{ display: 'grid', placeItems: 'center', width: size, height: size, flex: 'none', color, overflow: 'visible' }}
    >
      <Icon
        size={Math.round(size * inkScale)}
        color="currentColor"
        strokeWidth={strokeWidth}
        // Pull the oversized box back so its centre stays in the centre of `size`.
        style={{ margin: -overflow }}
      />
    </span>
  );
}

interface IslandTileProps {
  icon: IslandIconComponent;
  /** The activity's accent: the tile's fill and ink. */
  accent: string;
  /** Tile size in pt. Defaults to 52, the expanded leading tile. */
  size?: number;
}

/** The expanded view's leading tile: an icon on a disc lit by the activity's accent. */
export function IslandTile({ icon, accent, size = islandSize.expandedTile }: IslandTileProps) {
  return (
    <span
      aria-hidden
      style={{
        display: 'grid',
        placeItems: 'center',
        width: size,
        height: size,
        borderRadius: islandSize.expandedTileRadius,
        background: tint(accent, 0.18),
        color: accent,
        flex: 'none',
      }}
    >
      <IslandGlyph icon={icon} color={accent} size={Math.round(size * 0.5)} strokeWidth={2} />
    </span>
  );
}
