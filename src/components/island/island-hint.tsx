'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { islandLightInk } from './island-palette';
import { useIslandHoverSummaries, type IslandHoverSummary } from './island-hover';

/** Space between the pointer and the card. */
const GAP_X = 14;
const GAP_Y = 16;
/** Keep the card this far inside the window, so it never sits against an edge. */
const EDGE = 8;

/**
 * The hover card: what the island is showing, in words, near the pointer.
 *
 * The pill carries a ring and a figure; the wording lives in the expanded view, a press away. This
 * card repeats each activity's title, figure and live status line beside the cursor, so resting a
 * mouse on the island answers "what is this?" without a click. It is visual only — the island's
 * buttons already expose the same text to assistive tech — and it never takes pointer events, so it
 * cannot swallow a press, a drag or a click aimed at the pill underneath.
 */
const IslandHint = ({ rows, label, x, y }: {
  rows: readonly IslandHoverSummary[];
  label: string;
  x: number;
  y: number;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  // What the card's own size depends on. A pointer move re-renders this component; measuring on
  // every move would force a synchronous layout per event for a box that only grew or shrank when
  // the text did.
  const signature = rows.map((row) => [row.title, row.badge, row.detail].join('\u0001')).join('\u0002');

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    setSize((current) => (current.width === rect.width && current.height === rect.height
      ? current
      : { width: rect.width, height: rect.height }));
  }, [signature, label]);

  const flipX = x + GAP_X + size.width > window.innerWidth - EDGE;
  const flipY = y + GAP_Y + size.height > window.innerHeight - EDGE;
  const left = Math.max(EDGE, flipX ? x - GAP_X - size.width : x + GAP_X);
  const top = Math.max(EDGE, flipY ? y - GAP_Y - size.height : y + GAP_Y);

  return (
    <div ref={ref} className="mymaic-island-hint" style={{ left, top }} aria-hidden="true">
      <p className="mymaic-island-hint__label" style={{ color: islandLightInk.secondary }}>
        {label}
      </p>
      {rows.map((row) => (
        <div key={row.id} className="mymaic-island-hint__row">
          <span className="mymaic-island-hint__dot" style={{ background: row.color }} />
          <div className="mymaic-island-hint__text">
            <p className="mymaic-island-hint__title" style={{ color: islandLightInk.primary }}>
              <span>{row.title}</span>
              <span className="mymaic-island-hint__badge" style={{ color: row.color }}>{row.badge}</span>
            </p>
            {row.detail ? (
              <p className="mymaic-island-hint__detail" style={{ color: islandLightInk.secondary }}>
                {row.detail}
              </p>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * Follows the mouse over the island's press targets (the pill and the split's bubble) and draws the
 * card beside it.
 *
 * Listeners live on the document, not on the island: the stage is `pointer-events: none` and its
 * children are re-created by the engine, so a listener bound to them would miss presses. Moves only
 * update the card while the pointer is on the island's own press targets, and the card is suppressed
 * while a press is in flight (a tap opens the expanded view, a drag moves the island) and while the
 * island is expanded, where the same text is already on screen.
 */
export const IslandHintLayer = ({ label, expanded, order }: {
  label: string;
  expanded: boolean;
  /** Activity ids in the island's own order, so the card lists the primary pill first. */
  order: readonly string[];
}) => {
  const summaries = useIslandHoverSummaries();
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
      const target = event.target;
      const onIsland = target instanceof Element && target.closest('[data-islandcn-hit]') !== null;
      setPointer(onIsland ? { x: event.clientX, y: event.clientY } : null);
    };
    const onPointerDown = () => setPointer(null);
    const clear = () => setPointer(null);

    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('mouseleave', clear);
    // The pill travels with the page if the window scrolls under it, so a stale position would put
    // the card beside empty page. Releasing focus or resizing does the same.
    window.addEventListener('scroll', clear, true);
    window.addEventListener('blur', clear);
    window.addEventListener('resize', clear);
    return () => {
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('mouseleave', clear);
      window.removeEventListener('scroll', clear, true);
      window.removeEventListener('blur', clear);
      window.removeEventListener('resize', clear);
    };
  }, []);

  if (!pointer || expanded || summaries.length === 0) return null;

  const rank = new Map(order.map((id, index) => [id, index]));
  const rows = [...summaries].sort((a, b) => (rank.get(a.id) ?? order.length) - (rank.get(b.id) ?? order.length));

  return <IslandHint rows={rows} label={label} x={pointer.x} y={pointer.y} />;
};
