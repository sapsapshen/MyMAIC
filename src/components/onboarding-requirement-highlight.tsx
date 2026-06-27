'use client';

import { useEffect, useState, useCallback, useRef } from 'react';

const STORAGE_KEY = 'mymaic_onboarding_requirement_dismissed';

interface OnboardingRequirementHighlightProps {
  targetId: string;
  localeText: {
    hint: string;
    skip: string;
    dismiss?: string;
  };
}

export function OnboardingRequirementHighlight({
  targetId,
  localeText,
}: OnboardingRequirementHighlightProps) {
  const [visible, setVisible] = useState(false);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Check if already dismissed
  useEffect(() => {
    const dismissed = localStorage.getItem(STORAGE_KEY);
    if (!dismissed) {
      const timer = window.setTimeout(() => {
        const target = document.getElementById(targetId);
        if (target) {
          setTargetRect(target.getBoundingClientRect());
          setVisible(true);
        }
      }, 400); // Wait for page render
      return () => window.clearTimeout(timer);
    }
  }, [targetId]);

  const handleDismiss = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, '1');
    setVisible(false);
  }, []);

  // Update position on scroll/resize
  useEffect(() => {
    if (!visible) return;

    const updatePosition = () => {
      const target = document.getElementById(targetId);
      if (target) {
        setTargetRect(target.getBoundingClientRect());
      }
    };

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [visible, targetId]);

  // Escape key to dismiss
  useEffect(() => {
    if (!visible) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [visible, handleDismiss]);

  if (!visible || !targetRect) return null;

  const padding = 12;
  const hintHeight = 44;

  return (
    <>
      {/* Overlay with spotlight cutout */}
      <div
        ref={overlayRef}
        className="onboarding-overlay"
        onClick={handleDismiss}
        aria-hidden="true"
      >
        {/* Spotlight glow effect */}
        <div
          className="onboarding-spotlight"
          style={{
            clipPath: `polygon(
              0% 0%,
              0% 100%,
              ${targetRect.left - padding}px 100%,
              ${targetRect.left - padding}px ${targetRect.top - hintHeight - padding}px,
              ${targetRect.right + padding}px ${targetRect.top - hintHeight - padding}px,
              ${targetRect.right + padding}px 100%,
              100% 100%,
              100% 0%
            )`,
          }}
        />
      </div>

      {/* Target highlight wrapper - applied to the actual element via CSS class */}
      <style>{`
        #${targetId} {
          position: relative;
          border-radius: calc(var(--radius-lg) + 4px);
          animation: onboardingPulse 1.8s ease-in-out infinite;
          z-index: 10000;
        }
      `}</style>

      {/* Hint badge */}
      <div
        className="onboarding-hint-badge"
        style={{
          position: 'absolute',
          top: targetRect.top - hintHeight - 8,
          left: targetRect.left + (targetRect.width / 2),
          transform: 'translateX(-50%)',
          zIndex: 10001,
        }}
        aria-hidden="true"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        {localeText.hint}
      </div>

      {/* Skip button */}
      <button
        type="button"
        className="onboarding-skip"
        onClick={handleDismiss}
        aria-label={localeText.skip}
      >
        {localeText.skip}
      </button>
    </>
  );
}
