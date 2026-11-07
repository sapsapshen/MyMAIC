'use client';

import { useRef, type ReactNode, type CSSProperties } from 'react';
import { useGSAP } from '@gsap/react';
import { usePathname } from 'next/navigation';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type Direction = 'up' | 'down' | 'left' | 'right';

const OFFSET: Record<Direction, { x: number; y: number }> = {
  up: { x: 0, y: 40 },
  down: { x: 0, y: -40 },
  left: { x: 40, y: 0 },
  right: { x: -40, y: 0 },
};

interface GsapRevealProps {
  children: ReactNode;
  /** selector within scope to animate (defaults to the root element itself) */
  target?: string;
  direction?: Direction;
  duration?: number;
  delay?: number;
  className?: string;
  style?: CSSProperties;
  /** play once and stop (default true) */
  once?: boolean;
}

/**
 * GSAP ScrollTrigger reveal. Animates `target` (or the wrapper) from
 * opacity 0 + offset into place when it scrolls into view.
 * UI-only; reduced-motion safe; auto-cleanup via useGSAP.
 */
export function GsapReveal({
  children,
  target,
  direction = 'up',
  duration = 0.8,
  delay = 0,
  className,
  style,
  once = true,
}: GsapRevealProps) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const o = OFFSET[direction];
      gsap.from(target || root.current, {
        opacity: 0,
        x: o.x,
        y: o.y,
        duration,
        delay,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: root.current,
          start: 'top 85%',
          toggleActions: 'play none none none',
          once,
        },
      });
    },
    { scope: root },
  );

  return (
    <div ref={root} className={className} style={style}>
      {children}
    </div>
  );
}

interface GsapStaggerProps {
  children: ReactNode;
  /** selector for the items to stagger (within scope) */
  itemSelector: string;
  direction?: Direction;
  stagger?: number;
  duration?: number;
  className?: string;
  style?: CSSProperties;
  once?: boolean;
}

/**
 * GSAP ScrollTrigger.batch staggered reveal for a grid/list of items.
 * Items match `itemSelector` within the scoped root. UI-only, reduced-motion safe.
 */
export function GsapStagger({
  children,
  itemSelector,
  direction = 'up',
  stagger = 0.1,
  duration = 0.7,
  className,
  style,
  once = true,
}: GsapStaggerProps) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const o = OFFSET[direction];
      const items = gsap.utils.toArray<HTMLElement>(itemSelector);
      if (items.length === 0) return;
      gsap.set(items, { opacity: 0, x: o.x, y: o.y });
      ScrollTrigger.batch(items, {
        start: 'top 88%',
        interval: 0.12,
        batchMax: 6,
        onEnter: (batch) =>
          gsap.to(batch, {
            opacity: 1,
            x: 0,
            y: 0,
            duration,
            stagger,
            ease: 'power3.out',
            overwrite: true,
          }),
        ...(once ? {} : {
          onLeaveBack: (batch) => gsap.set(batch, { opacity: 0, x: o.x, y: o.y, overwrite: true }),
        }),
      });
    },
    { scope: root },
  );

  return (
    <div ref={root} className={className} style={style}>
      {children}
    </div>
  );
}

/**
 * Data-attribute-driven auto reveal. Place <GsapAutoReveal /> once (e.g. in layout).
 * On each route change it scans the page for:
 *   [data-gsap-reveal]            — single element reveal (fade + slide up)
 *   [data-gsap-stagger]           — container whose direct children stagger in
 * Optional per-element:
 *   data-gsap-direction="up|down|left|right"  (default "up")
 *   data-gsap-delay="0.2"                       (seconds, reveal only)
 * Does NOT modify DOM structure. Reduced-motion safe. Auto cleanup via useGSAP.
 */
export function GsapAutoReveal() {
  const pathname = usePathname();

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;

      const viewport = window.innerHeight;
      const pending = new Map<Element, () => void>();
      const revealSkipped = () => {
        // A scrollbar drag or anchor jump can skip past an element without ever
        // intersecting it; play everything already above the fold.
        pending.forEach((play, el) => {
          if (el.getBoundingClientRect().top >= window.innerHeight) return;
          pending.delete(el);
          observer.unobserve(el);
          play();
        });
      };
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const play = pending.get(entry.target);
            pending.delete(entry.target);
            observer.unobserve(entry.target);
            play?.();
          });
          revealSkipped();
        },
        // Match the previous ScrollTrigger start line (top 88%) while never
        // hiding content that is already on screen when the page hydrates.
        { rootMargin: '0px 0px -12% 0px' },
      );

      const singles = gsap.utils.toArray<HTMLElement>('[data-gsap-reveal]');
      singles.forEach((el) => {
        if (el.getBoundingClientRect().top < viewport) return;
        const dir = (el.dataset.gsapDirection ?? 'up') as Direction;
        const delay = parseFloat(el.dataset.gsapDelay ?? '0') || 0;
        const o = OFFSET[dir] ?? OFFSET.up;
        gsap.set(el, { opacity: 0, x: o.x, y: o.y });
        pending.set(el, () =>
          gsap.to(el, {
            opacity: 1,
            x: 0,
            y: 0,
            duration: 0.8,
            delay,
            ease: 'power3.out',
            overwrite: true,
          }),
        );
        observer.observe(el);
      });

      const containers = gsap.utils.toArray<HTMLElement>('[data-gsap-stagger]');
      containers.forEach((container) => {
        if (container.getBoundingClientRect().top < viewport) return;
        const items = Array.from(container.children).filter(
          (c): c is HTMLElement => c instanceof HTMLElement,
        );
        if (items.length === 0) return;
        const dir = (container.dataset.gsapDirection ?? 'up') as Direction;
        const o = OFFSET[dir] ?? OFFSET.up;
        gsap.set(items, { opacity: 0, x: o.x, y: o.y });
        pending.set(container, () =>
          gsap.to(items, {
            opacity: 1,
            x: 0,
            y: 0,
            duration: 0.7,
            stagger: 0.1,
            ease: 'power3.out',
            overwrite: true,
          }),
        );
        observer.observe(container);
      });

      return () => observer.disconnect();
    },
    { dependencies: [pathname], revertOnUpdate: true },
  );

  return null;
}

interface GsapParallaxImageProps {
  /** selector for the <img>/bg element within scope to parallax */
  target: string;
  /** movement range in px (default 60) */
  range?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

/**
 * Subtle scroll-driven vertical parallax for a background image.
 * Scrubbed gently so it tracks scroll without眩晕. Reduced-motion safe.
 */
export function GsapParallaxImage({
  target,
  range = 60,
  className,
  style,
  children,
}: GsapParallaxImageProps) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const el = root.current?.querySelector<HTMLElement>(target);
      if (!el) return;
      gsap.fromTo(
        el,
        { y: -range },
        {
          y: range,
          ease: 'none',
          scrollTrigger: {
            trigger: root.current,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        },
      );
    },
    { scope: root },
  );

  return (
    <div ref={root} className={className} style={style}>
      {children}
    </div>
  );
}
