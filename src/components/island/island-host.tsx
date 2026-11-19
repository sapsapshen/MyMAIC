'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { Island, IslandProvider, useIsland } from '@/lib/island';

import { IslandHintLayer } from './island-hint';
import './island-surface.css';

const REGION_LABEL = {
  'zh-CN': '实时任务',
  'en-US': 'Live tasks',
  'es-ES': 'Tareas en directo',
} as const;

/** How long the island stays mounted after its last activity ends, so the dismiss motion finishes. */
const DISMISS_GRACE_MS = 900;

/** The engine clamps its stage to phone width; the drag wrapper must match it to centre correctly. */
const STAGE_MAX_WIDTH = 402;

/** Movement before a press becomes a drag rather than a tap on the pill. */
const DRAG_THRESHOLD_PX = 6;

const POSITION_KEY = 'mymaic:island-position';

interface Position {
  x: number;
  y: number;
}

const stageWidth = () => Math.min(STAGE_MAX_WIDTH, window.innerWidth);

function clampPosition(position: Position): Position {
  const width = stageWidth();
  return {
    x: Math.min(Math.max(0, position.x), Math.max(0, window.innerWidth - width)),
    y: Math.min(Math.max(0, position.y), Math.max(0, window.innerHeight - 56)),
  };
}

function readStoredPosition(): Position | null {
  try {
    const raw = window.localStorage.getItem(POSITION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Position>;
    if (typeof parsed.x !== 'number' || typeof parsed.y !== 'number') return null;
    return clampPosition({ x: parsed.x, y: parsed.y });
  } catch {
    return null;
  }
}

/**
 * The islandcn host: one activity stack plus the pill, mounted above every route.
 *
 * The pill is drawn with a transparent fill (see island-surface.css) and dark, AA-contrast ink,
 * and it can be dragged anywhere on the page; the position persists across reloads.
 *
 * `--z-island` (450) clears the site chrome, which the shipped stylesheets paint at 400, and stays
 * under nav dropdowns (500), drawers (700) and modals (999+), so anything the user opens covers it.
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
  const [position, setPosition] = useState<Position | null>(null);
  const positionRef = useRef<Position | null>(null);
  positionRef.current = position;
  const hasActivity = island.activities.length > 0;

  useEffect(() => {
    if (hasActivity) {
      setVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setVisible(false), DISMISS_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [hasActivity]);

  // Position is resolved after mount: the island only ever renders client-side, and reading
  // localStorage during render would give the server and the hydrating client different markup.
  useEffect(() => {
    // Rest below the sticky nav rather than on it: with a transparent fill there is no pill to
    // separate the island from the bar, and top-centre would lay its figures over the nav links.
    const restingY = 72;
    setPosition(readStoredPosition() ?? { x: (window.innerWidth - stageWidth()) / 2, y: restingY });
    const onResize = () => setPosition((current) => (current ? clampPosition(current) : current));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useIslandDrag(positionRef, setPosition);

  // Collapse on a click anywhere outside the island. The engine already collapses on an outside
  // pointerdown, but that runs before the browser has decided the gesture was a click (a drag or a
  // cancelled press also starts with one). Listening for `click` as well makes "tap outside to
  // close" hold on pointer and touch alike; collapsing twice is a no-op.
  const presentation = island.presentation;
  useEffect(() => {
    if (presentation !== 'expanded') return;
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-islandcn]')) return;
      island.collapse();
    };
    document.addEventListener('click', onDocumentClick, true);
    return () => document.removeEventListener('click', onDocumentClick, true);
  }, [island, presentation]);

  return (
    <>
      {visible && position ? (
        <div
          className="mymaic-island-stage"
          style={{
            position: 'fixed',
            left: position.x,
            top: position.y,
            width: stageWidth(),
            height: 0,
            zIndex: 'var(--z-island)',
            pointerEvents: 'none',
          }}
        >
          <Island placement="container" keyline="off" label={REGION_LABEL[language]} />
        </div>
      ) : null}
      <IslandHintLayer
        label={REGION_LABEL[language]}
        expanded={presentation === 'expanded'}
        order={island.activities.map((activity) => activity.id)}
      />
      {children}
    </>
  );
}

/**
 * Makes the pill draggable without fighting the engine's press model.
 *
 * The engine reserves a tap for `onPress` and a long-press for expand, both driven by pointer
 * events on its hit buttons. Listeners here run in the capture phase: a press that never moves is
 * left alone, so tap and long-press keep working; once the pointer travels past the threshold the
 * gesture is claimed — the engine's in-flight press is cancelled with a `pointercancel` and further
 * moves are stopped from reaching it — and the wrapper follows the pointer instead.
 */
function useIslandDrag(
  positionRef: React.RefObject<Position | null>,
  setPosition: React.Dispatch<React.SetStateAction<Position | null>>,
) {
  useEffect(() => {
    let pointerId: number | null = null;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originX = 0;
    let originY = 0;
    let pressedElement: Element | null = null;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || !target.closest('[data-islandcn]')) return;
      const current = positionRef.current;
      if (!current) return;
      pointerId = event.pointerId;
      dragging = false;
      pressedElement = target;
      startX = event.clientX;
      startY = event.clientY;
      originX = current.x;
      originY = current.y;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (pointerId !== event.pointerId) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (!dragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        dragging = true;
        // Cancel the engine's in-flight press so the drag neither taps nor long-press-expands.
        // Tagged so our own pointerup/cancel handler below ignores it: without the tag this
        // handler would treat the cancel as the end of the drag and stop it reaching the engine.
        const cancel = new PointerEvent('pointercancel', { bubbles: true, cancelable: true, pointerId: event.pointerId });
        (cancel as PointerEvent & { mymaicDragCancel?: boolean }).mymaicDragCancel = true;
        pressedElement?.dispatchEvent(cancel);
        document.body.style.userSelect = 'none';
      }
      event.stopPropagation();
      setPosition(clampPosition({ x: originX + dx, y: originY + dy }));
    };

    const onPointerEnd = (event: PointerEvent) => {
      if ((event as PointerEvent & { mymaicDragCancel?: boolean }).mymaicDragCancel) return;
      if (pointerId !== event.pointerId) return;
      if (dragging) {
        event.stopPropagation();
        const current = positionRef.current;
        if (current) {
          try {
            window.localStorage.setItem(POSITION_KEY, JSON.stringify(current));
          } catch {
            // Storage blocked (private mode / cross-origin iframe): the drag still works this session.
          }
        }
      }
      dragging = false;
      pointerId = null;
      pressedElement = null;
      document.body.style.userSelect = '';
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerup', onPointerEnd, true);
    document.addEventListener('pointercancel', onPointerEnd, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerup', onPointerEnd, true);
      document.removeEventListener('pointercancel', onPointerEnd, true);
      document.body.style.userSelect = '';
    };
  }, [positionRef, setPosition]);
}
