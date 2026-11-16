'use client';

import { useEffect, useState, type ReactNode } from 'react';

import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { Island, IslandProvider, useIsland } from '@/lib/island';

const REGION_LABEL = {
  'zh-CN': '实时任务',
  'en-US': 'Live tasks',
  'es-ES': 'Tareas en directo',
} as const;

/**
 * How long the island stays mounted after its last activity ends. The engine plays the dismiss on
 * the way out, and unmounting at the moment the stack empties would cut that short.
 */
const DISMISS_GRACE_MS = 900;

/**
 * The islandcn host: one activity stack plus the pill, mounted above every route.
 *
 * `placement="viewport"` pins the pill to the top centre of the window; the region itself is
 * `height: 0` with `pointer-events: none`, so it never takes layout or clicks away the page.
 * `--z-island` (450) clears the site chrome, which the shipped stylesheets paint at 400, and stays
 * under nav dropdowns (500), drawers (700) and modals (999+), so anything the user opens covers it.
 *
 * `keyline="off"`: the keyline is a separation band for dark pages, and both MyMAIC themes paint a
 * light ground (`--c-page` #f4f7f2 / #f4f7fa) regardless of the OS `prefers-color-scheme`, which is
 * what "auto" would otherwise read.
 */
export function IslandHost({ children }: { children: ReactNode }) {
  return (
    <IslandProvider>
      <IslandStage>{children}</IslandStage>
    </IslandProvider>
  );
}

/**
 * Draws the pill only while something is live.
 *
 * islandcn ships an always-present resting pill, which is right on a phone — there it is the
 * hardware cutout. On MyMAIC the same pill would sit permanently over the centre of the nav bar and
 * hide the items behind it, so the island appears with the first activity and leaves with the last.
 *
 * `children` is passed through untouched, so a re-render here does not re-render the page tree.
 */
function IslandStage({ children }: { children: ReactNode }) {
  const { language } = useUiPreferences();
  const island = useIsland();
  const [visible, setVisible] = useState(false);
  const hasActivity = island.activities.length > 0;

  useEffect(() => {
    if (hasActivity) {
      setVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setVisible(false), DISMISS_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [hasActivity]);

  return (
    <>
      {visible ? (
        <Island placement="viewport" keyline="off" label={REGION_LABEL[language]} style={{ zIndex: 'var(--z-island)' }} />
      ) : null}
      {children}
    </>
  );
}
