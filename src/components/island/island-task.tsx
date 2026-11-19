'use client';

import { Check, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { IslandProgress, useIslandActions } from '@/lib/island';
import { ExpandedBottom } from '@/lib/island/content/island-layout';
import { CompactText, ExpandedSubtitle, ExpandedTitle, ExpandedValue, NumberText } from '@/lib/island/content/island-text';
import { useActivity } from '@/lib/island/content/use-activity';

import { IslandGlyph, IslandTile, type IslandIconComponent } from './island-icon';
import { clearIslandHoverSummary, setIslandHoverSummary } from './island-hover';
import { islandLightAccent, islandLightInk } from './island-palette';
import { IslandRing } from './island-ring';

export interface IslandTaskProps {
  /** Stable activity id; one running pill per id. */
  id: string;
  icon: IslandIconComponent;
  /** Accent while the work runs. Failures always redraw in red. */
  accent?: string;
  /** Expanded headline: the kind of work, already localized. */
  title: string;
  /** Pill text beside the ring: a percentage, or a verb of three or four characters. */
  pill: string;
  /** Status line under the headline — pass the page's own live message. */
  detail: string;
  /** 0 to 1, or `null` for work with no measurable progress. */
  value?: number | null;
  /** Whether the underlying work is running now. Mirrored page state; nothing here drives it. */
  active: boolean;
  /** How the run ended, once `active` goes false. */
  outcome: 'ok' | 'error';
  /**
   * Optional proof of success: a value that changes only when the work lands (a fresh upload id, a
   * task id). When it is set, the run settles as done only if the value differs from the one held
   * when the run started, so a failed retry cannot report the previous run's result.
   */
  successSignal?: string;
  doneLabel: string;
  errorLabel: string;
  /** Replaces `detail` once the run settles, e.g. where the output landed. */
  settledDetail?: string;
  /**
   * The page's own error text. Shown while a failed run is unresolved, so the pill reports the
   * actual problem rather than a generic "failed".
   */
  errorDetail?: string;
  /** Higher priority takes the primary pill when two runs share the island. Defaults to 0. */
  priority?: number;
}

type Phase = 'running' | 'done' | 'failed' | 'idle';

/**
 * How long a finished task stays on the island before it dismisses itself. Long enough to read the
 * outcome and start something else; short enough that a settled pill never outlives the news.
 */
const SETTLE_MS = 6000;

const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

/**
 * Puts one of MyMAIC's background tasks on the island for as long as the page that runs it is open.
 *
 * It mirrors page state and never owns it: `active` is whatever the page already tracks (a polling
 * flag, a task status, an upload boolean), and the activity follows that. When `active` drops the
 * pill alerts with the outcome and lingers for `SETTLE_MS`, so the result is still readable after
 * the fetch resolves; navigating away ends it immediately, which is the trade-off of a mirror.
 */
export function IslandTask(props: IslandTaskProps) {
  const [phase, setPhase] = useState<Phase>(props.active ? 'running' : 'idle');
  // Guards the settle transition: a page that mounts with nothing running must not show a result.
  const hasRunRef = useRef(props.active);
  hasRunRef.current = hasRunRef.current || props.active;
  const propsRef = useRef(props);
  propsRef.current = props;
  const startSignalRef = useRef<string | undefined>(props.successSignal);

  useEffect(() => {
    if (props.active) {
      startSignalRef.current = propsRef.current.successSignal;
      setPhase('running');
      return;
    }
    if (!hasRunRef.current) return;
    const current = propsRef.current;
    const settled = current.successSignal === undefined
      ? current.outcome !== 'error'
      : current.successSignal !== startSignalRef.current;
    setPhase(settled ? 'done' : 'failed');
  }, [props.active]);

  useEffect(() => {
    if (phase !== 'done') return;
    const timer = window.setTimeout(() => {
      hasRunRef.current = false;
      setPhase('idle');
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // A failure stays on the island. It is the page's problem, not a notification: the page is still
  // showing the error, and a pill that vanished after six seconds would leave no trace of it. It
  // leaves when the page clears the error without starting a new run, or when the page unmounts.
  useEffect(() => {
    if (phase !== 'failed') return;
    if (props.outcome === 'error') return;
    // A retry flips both flags in one commit; the restart effect above has already claimed the
    // phase, and ending here would cancel it.
    if (props.active) return;
    hasRunRef.current = false;
    setPhase('idle');
  }, [phase, props.outcome, props.active]);

  if (phase === 'idle') return null;

  return <TaskActivity phase={phase} {...props} />;
}

function TaskActivity({ phase, ...props }: IslandTaskProps & { phase: Exclude<Phase, 'idle'> }) {
  const island = useIslandActions();
  const settled = phase !== 'running';
  const accent = phase === 'failed' ? islandLightAccent.red : (props.accent ?? islandLightAccent.blue);
  const badge = phase === 'done' ? props.doneLabel : phase === 'failed' ? props.errorLabel : props.pill;
  const detail = phase === 'failed'
    ? (props.errorDetail ?? props.detail)
    : settled ? (props.settledDetail ?? props.detail) : props.detail;
  const percent = props.value === null || props.value === undefined ? null : Math.round(clamp01(props.value) * 100);

  useActivity(
    () => ({
      id: props.id,
      label: `${props.title} · ${badge}`,
      priority: props.priority ?? 0,
      alert: settled,
      // A tap expands. On iOS a tap on a Live Activity opens its app; here the island is the app's
      // own surface, and the engine reserves taps for `onPress` while a long-press expands. Without
      // this a mouse click would swell the pill and do nothing, which reads as broken.
      onPress: () => island.expand(props.id),
      compact: {
        leading: (
          <IslandRing value={settled ? 1 : (props.value ?? null)} color={accent}>
            {phase === 'done' ? (
              <IslandGlyph icon={Check} color={accent} size={12} strokeWidth={2.6} />
            ) : phase === 'failed' ? (
              <IslandGlyph icon={X} color={accent} size={12} strokeWidth={2.6} />
            ) : (
              <IslandGlyph icon={props.icon} color={accent} size={11} />
            )}
          </IslandRing>
        ),
        // A settled run carries its result in the ring's check, and a running one shows a bare
        // number: in a two-activity split the detached capsule is a fixed 62.18 pt that clips past
        // two glyphs, so "42%" would read "4…". The expanded view keeps the unit and the wording.
        trailing: settled ? undefined : percent === null ? (
          <CompactText color={islandLightInk.primary}>{props.pill}</CompactText>
        ) : (
          <CompactText color={islandLightInk.primary}>
            <NumberText value={percent} motion="steady" />
          </CompactText>
        ),
      },
      minimal: <IslandRing value={settled ? 1 : (props.value ?? null)} color={accent} />,
      expanded: {
        leading: <IslandTile icon={props.icon} accent={accent} />,
        // Composed from the kit's primitives rather than TitleStack: TitleStack hard-codes the
        // kit's white-on-black ink, which is invisible on a transparent pill over a light page.
        center: (
          <div style={{ display: 'grid', gap: 1, minWidth: 0 }}>
            <ExpandedTitle color={islandLightInk.primary}>{props.title}</ExpandedTitle>
            <ExpandedSubtitle color={islandLightInk.secondary}>{detail}</ExpandedSubtitle>
          </div>
        ),
        trailing: percent === null ? undefined : (
          <ExpandedValue unit="%" color={islandLightInk.primary}>
            <NumberText value={percent} motion="steady" />
          </ExpandedValue>
        ),
        bottom: (
          <ExpandedBottom reach="inset">
            <IslandProgress
              value={phase === 'done' ? 1 : (props.value ?? 0)}
              color={accent}
              track={islandLightInk.track}
              height={6}
            />
          </ExpandedBottom>
        ),
      },
    }),
    [phase, props.id, props.icon, props.title, props.pill, badge, detail, percent, props.value, props.priority],
  );

  // The hover card reads this instead of the pill's nodes: `detail` is the page's own live status
  // line and `badge` the state the ring shows, both already localized.
  useEffect(() => {
    setIslandHoverSummary({ id: props.id, title: props.title, detail, badge, color: accent });
    return () => clearIslandHoverSummary(props.id);
  }, [props.id, props.title, detail, badge, accent]);

  return null;
}
