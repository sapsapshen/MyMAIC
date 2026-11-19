'use client';

import { Check, QrCode, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import type { PaymentOrderSummary } from '@/lib/account';
import { useIslandActions } from '@/lib/island';
import { ExpandedBottom } from '@/lib/island/content/island-layout';
import { Caption, CompactText, ExpandedSubtitle, ExpandedTitle, ExpandedValue, NumberText } from '@/lib/island/content/island-text';
import { useActivity } from '@/lib/island/content/use-activity';

import { formatClock, formatShortClock, type IslandCopy } from './island-copy';
import { clearIslandHoverSummary, setIslandHoverSummary } from './island-hover';
import { IslandGlyph, IslandTile } from './island-icon';
import { islandLightAccent, islandLightInk } from './island-palette';
import { IslandRing } from './island-ring';

export interface IslandPaymentProps {
  /** The order the page polls, or null once the QR panel closes. */
  orderId: string | null;
  /** The session's order list, read as it is to tell a paid order from a closed panel. */
  orders: PaymentOrderSummary[];
  amountLabel: string;
  providerLabel: string;
  copy: IslandCopy;
}

type Phase = 'waiting' | 'paid' | 'rejected' | 'idle';

/** How long the confirmed/cancelled result holds before the pill returns to rest. */
const RESULT_MS = 8000;

/**
 * Mirrors a QR checkout's wait onto the island while the pricing page polls it.
 *
 * The page owns the polling; this only reads `qrCheckout` and the session's order list. When the
 * panel closes it looks the watched order up: `paid` means the webhook landed and alerts the
 * confirmation, anything else (the shopper switched plan or method) dismisses without claiming a
 * result — the pill must never announce a payment the server did not confirm.
 */
export function IslandPayment({ orderId, orders, amountLabel, providerLabel, copy }: IslandPaymentProps) {
  const [phase, setPhase] = useState<Phase>(orderId ? 'waiting' : 'idle');
  const [elapsed, setElapsed] = useState(0);
  const watchedRef = useRef<string | null>(orderId);
  const ordersRef = useRef(orders);
  ordersRef.current = orders;

  useEffect(() => {
    if (orderId) {
      watchedRef.current = orderId;
      setPhase('waiting');
      return;
    }
    const watched = watchedRef.current;
    if (!watched) return;
    watchedRef.current = null;

    const status = ordersRef.current.find((order) => order.id === watched)?.status;
    if (status === 'paid') setPhase('paid');
    else if (status === 'failed' || status === 'canceled') setPhase('rejected');
    else setPhase('idle');
  }, [orderId]);

  useEffect(() => {
    if (phase !== 'waiting') {
      setElapsed(0);
      return;
    }
    const timer = window.setInterval(() => setElapsed((current) => current + 1), 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'paid' && phase !== 'rejected') return;
    const timer = window.setTimeout(() => setPhase('idle'), RESULT_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === 'idle') return null;

  return <PaymentActivity phase={phase} elapsed={elapsed} amountLabel={amountLabel} providerLabel={providerLabel} copy={copy} />;
}

function PaymentActivity({
  phase,
  elapsed,
  amountLabel,
  providerLabel,
  copy,
}: {
  phase: Exclude<Phase, 'idle'>;
  elapsed: number;
  amountLabel: string;
  providerLabel: string;
  copy: IslandCopy;
}) {
  const island = useIslandActions();
  const waiting = phase === 'waiting';
  const accent = phase === 'paid' ? islandLightAccent.green : phase === 'rejected' ? islandLightAccent.red : islandLightAccent.sky;
  const clock = formatClock(elapsed);
  const badge = phase === 'paid' ? copy.paymentPaid : phase === 'rejected' ? copy.paymentRejected : formatShortClock(elapsed);

  useActivity(
    () => ({
      id: 'mymaic-payment',
      label: `${copy.paymentTitle} · ${waiting ? clock : badge}`,
      alert: !waiting,
      // Tap to expand, as in `island-task.tsx`.
      onPress: () => island.expand('mymaic-payment'),
      compact: {
        leading: (
          <IslandRing value={waiting ? null : 1} color={accent}>
            {phase === 'paid' ? (
              <IslandGlyph icon={Check} color={accent} size={12} strokeWidth={2.6} />
            ) : phase === 'rejected' ? (
              <IslandGlyph icon={X} color={accent} size={12} strokeWidth={2.6} />
            ) : (
              <IslandGlyph icon={QrCode} color={accent} size={11} />
            )}
          </IslandRing>
        ),
        trailing: (
          // Plain text, not a steady number: the detached capsule of a two-activity split is a
          // fixed 62 pt and ellipsizes anything wider, and the ticking digits' measurement box is
          // wider than the glyphs. The expanded view keeps the animated figure.
          <CompactText color={islandLightInk.primary}>{badge}</CompactText>
        ),
      },
      minimal: <IslandRing value={waiting ? null : 1} color={accent} />,
      expanded: {
        leading: <IslandTile icon={QrCode} accent={accent} />,
        center: (
          <div style={{ display: 'grid', gap: 1, minWidth: 0 }}>
            <ExpandedTitle color={islandLightInk.primary}>{waiting ? copy.paymentTitle : badge}</ExpandedTitle>
            <ExpandedSubtitle color={islandLightInk.secondary}>{`${providerLabel} · ${amountLabel}`}</ExpandedSubtitle>
          </div>
        ),
        trailing: waiting ? (
          <ExpandedValue color={islandLightInk.primary}>
            <NumberText value={clock} motion="steady" />
          </ExpandedValue>
        ) : undefined,
        bottom: (
          <ExpandedBottom reach="lift">
            <Caption color={islandLightInk.secondary}>{waiting ? copy.paymentHint : copy.paymentPaidHint}</Caption>
          </ExpandedBottom>
        ),
      },
    }),
    [phase, waiting, accent, badge, clock, copy, amountLabel, providerLabel],
  );

  // The hover card: the same headline the expanded view draws, plus what the page is waiting for.
  const hint = waiting ? copy.paymentHint : phase === 'paid' ? copy.paymentPaidHint : null;
  useEffect(() => {
    setIslandHoverSummary({
      id: 'mymaic-payment',
      title: waiting ? copy.paymentTitle : badge,
      detail: hint ? `${providerLabel} · ${amountLabel} — ${hint}` : `${providerLabel} · ${amountLabel}`,
      badge,
      color: accent,
    });
    return () => clearIslandHoverSummary('mymaic-payment');
  }, [waiting, badge, hint, accent, providerLabel, amountLabel, copy.paymentTitle]);

  return null;
}
