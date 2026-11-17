'use client';

/**
 * Learning Path — roadmap DAG (Phase 3)
 *
 * Renders the prerequisite graph: CSS grid for the nodes, SVG paths for the edges.
 *
 * All the layout logic lives in `@/lib/learning-path/layout` so it can be unit
 * tested without a DOM; this component owns measurement and rendering.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { nodeKindLabel, nodeStatusLabel } from '@/lib/learning-path/labels';
import { nodeStatusToneClass } from './tones';
import {
  assignLayers,
  buildEdgeGeometry,
  COLUMN_GAP,
  graphBounds,
  NODE_WIDTH,
  toMeasuredBox,
  type MeasuredBox,
  type RoadmapNodeLayout,
} from '@/lib/learning-path/layout';
import type { CurriculumGraph } from '@/lib/learning-path/schema';
import type { UiLanguage } from '@/lib/i18n';
import styles from './roadmap.module.css';

interface RoadmapProps {
  graph: CurriculumGraph;
  language: UiLanguage;
  selectedNodeId: string | null;
  onSelect: (nodeId: string) => void;
}

export function Roadmap({ graph, language, selectedNodeId, onSelect }: RoadmapProps) {
  const layouts = useMemo(() => assignLayers(graph.nodes, graph.edges), [graph.nodes, graph.edges]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef(new Map<string, HTMLButtonElement>());
  const [boxes, setBoxes] = useState<Map<string, MeasuredBox>>(new Map());

  const measure = useCallback(() => {
    const container = containerRef.current?.getBoundingClientRect();
    if (!container) return;

    const next = new Map<string, MeasuredBox>();
    nodeRefs.current.forEach((element, id) => {
      next.set(id, toMeasuredBox(element.getBoundingClientRect()));
    });

    // Convert viewport coordinates into canvas-relative ones, so the SVG overlay
    // aligns with the nodes regardless of where the canvas sits on the page.
    setBoxes(
      new Map(
        [...next.entries()].map(([id, box]) => [
          id,
          {
            ...box,
            left: box.left - container.left,
            right: box.right - container.left,
            top: box.top - container.top,
            bottom: box.bottom - container.top,
          },
        ]),
      ),
    );
  }, []);

  // Re-measure whenever the layout changes, and on resize (edge geometry depends
  // on measured pixels, so it cannot be derived in render).
  useEffect(() => {
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => measure());
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [measure, layouts]);

  const unlocked = useMemo(() => new Set(graph.unlocked), [graph.unlocked]);
  const geometry = useMemo(() => buildEdgeGeometry(graph.edges, boxes, unlocked), [graph.edges, boxes, unlocked]);
  const bounds = useMemo(() => graphBounds(boxes.values()), [boxes]);

  const grouped = useMemo(() => {
    const map = new Map<number, RoadmapNodeLayout[]>();
    for (const layout of layouts) {
      const list = map.get(layout.layer) ?? [];
      list.push(layout);
      map.set(layout.layer, list);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [layouts]);

  return (
    <div className={styles.wrapper}>
      <div
        ref={containerRef}
        className={styles.canvas}
        style={{ minWidth: Math.max(bounds.width, grouped.length * (NODE_WIDTH + COLUMN_GAP)) }}
      >
        <svg
          className={styles.edges}
          width={bounds.width}
          height={bounds.height}
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <marker
              id="lp-arrow"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="currentColor" />
            </marker>
          </defs>
          {geometry.map((edge) => (
            <path
              key={edge.id}
              d={edge.d}
              className={`${styles.edge}${edge.satisfied ? ` ${styles.edgeSatisfied}` : ''}`}
              markerEnd="url(#lp-arrow)"
            />
          ))}
        </svg>

        <div className={styles.layers}>
          {grouped.map(([layer, items]) => (
            <div
              key={layer}
              className={styles.layer}
              style={{ gridTemplateRows: `repeat(${items.length}, auto)` }}
            >
              {items.map((layout) => (
                <RoadmapNodeButton
                  key={layout.node.id}
                  layout={layout}
                  language={language}
                  isUnlocked={unlocked.has(layout.node.id)}
                  isSelected={selectedNodeId === layout.node.id}
                  registerRef={(element) => {
                    if (element) nodeRefs.current.set(layout.node.id, element);
                    else nodeRefs.current.delete(layout.node.id);
                  }}
                  onSelect={onSelect}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface RoadmapNodeButtonProps {
  layout: RoadmapNodeLayout;
  language: UiLanguage;
  isUnlocked: boolean;
  isSelected: boolean;
  registerRef: (element: HTMLButtonElement | null) => void;
  onSelect: (nodeId: string) => void;
}

function RoadmapNodeButton({
  layout,
  language,
  isUnlocked,
  isSelected,
  registerRef,
  onSelect,
}: RoadmapNodeButtonProps) {
  const { node } = layout;
  const masteryPct = Math.round(node.effectiveMastery * 100);

  const classes = [
    styles.node,
    nodeStatusToneClass(node.effectiveStatus),
    isUnlocked ? styles.nodeUnlocked : styles.nodeLocked,
    isSelected ? styles.nodeSelected : '',
  ]
    .filter(Boolean)
    .join(' ');

  /*
    The mastery meter is `aria-hidden`, so the percentage it encodes was
    unavailable to a screen reader — a WCAG 1.1.1 failure (information
    available visually only). Folding it into the accessible name fixes it
    without adding a visible element, and keeps every visible string inside
    the name so WCAG 2.5.3 (Label in Name) still holds.
  */
  const accessibleName = [
    node.title,
    nodeStatusLabel(language, node.effectiveStatus),
    nodeKindLabel(language, node.kind),
    `${masteryPct}%`,
  ].join(' · ');

  return (
    <button
      ref={registerRef}
      type="button"
      className={classes}
      style={{ width: NODE_WIDTH }}
      onClick={() => onSelect(node.id)}
      aria-pressed={isSelected}
      aria-label={accessibleName}
      title={node.objective ?? undefined}
    >
      <span className={styles.nodeLayer}>{layout.layer + 1}</span>
      <span className={styles.nodeTitle}>{node.title}</span>
      <span className={styles.nodeMeta}>
        <span className={styles.nodeStatus}>{nodeStatusLabel(language, node.effectiveStatus)}</span>
        <span className={styles.nodeKind}>{nodeKindLabel(language, node.kind)}</span>
      </span>
      <span className={styles.masteryTrack} aria-hidden="true">
        <span className={styles.masteryFill} style={{ width: `${masteryPct}%` }} />
      </span>
    </button>
  );
}