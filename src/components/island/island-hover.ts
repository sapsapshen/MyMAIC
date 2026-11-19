'use client';

import { useSyncExternalStore } from 'react';

/**
 * A one-glance explanation of an activity, for the hover card.
 *
 * The island's own compact form is a ring and a figure, and its expanded form is built from
 * React nodes the host cannot read; this is the same information as plain text, registered by the
 * activity that owns it, so the card never has to scrape the pill.
 */
export interface IslandHoverSummary {
  /** Stable activity id, so the card can follow the island's own priority order. */
  id: string;
  /** The kind of work, already localized. */
  title: string;
  /** The page's current status line; empty when there is none. */
  detail: string;
  /** The short state word or figure the pill carries ("42%", "已完成"). */
  badge: string;
  /** Accent the ring is drawn in, reused so the card's dot matches the pill. */
  color: string;
}

const EMPTY: readonly IslandHoverSummary[] = [];

const summaries = new Map<string, IslandHoverSummary>();
const listeners = new Set<() => void>();
let snapshot: readonly IslandHoverSummary[] = EMPTY;

/** Rebuilds the frozen snapshot once per change, so `useSyncExternalStore` sees a stable value. */
const publish = () => {
  snapshot = Object.freeze([...summaries.values()]);
  for (const listener of [...listeners]) listener();
};

/**
 * Registers what an activity currently shows. Called from an effect while the activity is on the
 * island; an unchanged summary is not republished, since progress updates the same text often.
 */
export const setIslandHoverSummary = (summary: IslandHoverSummary) => {
  const current = summaries.get(summary.id);
  if (
    current
    && current.title === summary.title
    && current.detail === summary.detail
    && current.badge === summary.badge
    && current.color === summary.color
  ) return;
  summaries.set(summary.id, summary);
  publish();
};

/** Drops an activity's explanation when it leaves the island. */
export const clearIslandHoverSummary = (id: string) => {
  if (!summaries.delete(id)) return;
  publish();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = () => snapshot;
const getServerSnapshot = () => EMPTY;

/** Every activity's explanation, in registration order; the card orders them by the island's. */
export const useIslandHoverSummaries = (): readonly IslandHoverSummary[] =>
  useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
