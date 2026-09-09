'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const ACTIVE_CLASS = 'guide-focus-target--active';
const NO_AUTO_SCROLL_FOCUS_KEYS = new Set(['home-preview-launch', 'tutor-message-input']);

function findTarget(focusKey: string) {
  const byData = document.querySelector<HTMLElement>(`[data-guide-focus="${focusKey}"]`);
  if (byData) {
    return byData;
  }

  return document.getElementById(focusKey);
}

function ensureFocusable(target: HTMLElement) {
  const tagName = target.tagName.toLowerCase();
  const naturallyFocusable = ['a', 'button', 'input', 'select', 'textarea'].includes(tagName) || target.hasAttribute('tabindex');

  if (!naturallyFocusable) {
    target.setAttribute('tabindex', '-1');
  }
}

function supportsTextSelection(
  target: HTMLElement,
): target is HTMLInputElement | HTMLTextAreaElement {
  if (target instanceof HTMLTextAreaElement) {
    return true;
  }

  if (!(target instanceof HTMLInputElement)) {
    return false;
  }

  return ['text', 'search', 'url', 'tel', 'password'].includes(target.type);
}

export function GuideFocusManager() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const focusKey = searchParams.get('focus')?.trim();
    if (!focusKey) {
      return;
    }

    let attemptCount = 0;
    let frameId = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let activeTarget: HTMLElement | null = null;

    const focusTarget = () => {
      const target = findTarget(focusKey);
      if (!target) {
        attemptCount += 1;
        if (attemptCount < 30) {
          timeoutId = setTimeout(() => {
            frameId = requestAnimationFrame(focusTarget);
          }, 80);
        }
        return;
      }

      activeTarget = target;
      ensureFocusable(target);
      target.classList.remove(ACTIVE_CLASS);
      if (!NO_AUTO_SCROLL_FOCUS_KEYS.has(focusKey)) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
      target.classList.add(ACTIVE_CLASS);
      target.focus({ preventScroll: true });

      if (supportsTextSelection(target)) {
        const valueLength = target.value.length;
        target.setSelectionRange(valueLength, valueLength);
      }

      timeoutId = setTimeout(() => {
        target.classList.remove(ACTIVE_CLASS);
      }, 2400);
    };

    frameId = requestAnimationFrame(focusTarget);

    return () => {
      cancelAnimationFrame(frameId);
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      activeTarget?.classList.remove(ACTIVE_CLASS);
    };
  }, [pathname, searchParams]);

  return null;
}
