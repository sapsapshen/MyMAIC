'use client';

import { useEffect } from 'react';

import { useThemeStore } from '@/lib/store/theme';

/**
 * Runtime nuclear layer: when high-contrast is selected, only #000 / #fff
 * may appear. Images/media are hidden. Appended last so it beats stylesheet
 * and #main-content ID rules from DarkSurfaceLegibility.
 */
const STRICT_HIGH_CONTRAST_CSS = `
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body #main-content {
  background: #fff !important;
  background-color: #fff !important;
  background-image: none !important;
  color: #000 !important;
  -webkit-text-fill-color: #000 !important;
}

html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body *,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body *::before,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body *::after,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body #main-content *,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body #main-content *::before,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body #main-content *::after {
  background-color: transparent !important;
  background-image: none !important;
  color: #000 !important;
  -webkit-text-fill-color: #000 !important;
  border-color: #000 !important;
  outline-color: #000 !important;
  box-shadow: none !important;
  text-shadow: none !important;
  fill: #000 !important;
  stroke: #000 !important;
}

html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body :is(
  a, button, input, textarea, select, [role="button"], [role="tab"], [role="radio"], [role="menuitem"],
  .plat-nav__link, .plat-mobile-drawer__link, .plat-progress__step, .theme-card, .scenario-chip,
  .prediction-option, .sample-btn, .explore-btn, .auth-tab, .cr-btn, .composer-mode
),
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body #main-content :is(
  a, button, input, textarea, select, [role="button"], [role="tab"], [role="radio"], [role="menuitem"],
  .plat-nav__link, .plat-progress__step, .theme-card, .composer-mode, .explore-btn, .auth-tab, .cr-btn
) {
  background: #fff !important;
  background-color: #fff !important;
  color: #000 !important;
  -webkit-text-fill-color: #000 !important;
  border: 2px solid #000 !important;
}

html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body :is(
  [aria-current="page"], [aria-current="step"], [aria-pressed="true"], [aria-selected="true"], [aria-checked="true"],
  .is-active, .is-selected, .selected, .current, .active, .composer-mode--active,
  [class*="--active"], [class*="--selected"], [class*="--complete"],
  [class*="Active"], [class*="Selected"], [class*="Complete"]
),
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body :is(
  [aria-current="page"], [aria-current="step"], [aria-pressed="true"], [aria-selected="true"], [aria-checked="true"],
  .is-active, .is-selected, .selected, .current, .active, .composer-mode--active,
  [class*="--active"], [class*="--selected"], [class*="--complete"],
  [class*="Active"], [class*="Selected"], [class*="Complete"]
) *,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body #main-content :is(
  [aria-current="page"], [aria-current="step"], [aria-pressed="true"], [aria-selected="true"], [aria-checked="true"],
  .is-active, .is-selected, .selected, .current, .active, .composer-mode--active,
  [class*="--active"], [class*="--selected"], [class*="--complete"],
  [class*="Active"], [class*="Selected"], [class*="Complete"]
),
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body #main-content :is(
  [aria-current="page"], [aria-current="step"], [aria-pressed="true"], [aria-selected="true"], [aria-checked="true"],
  .is-active, .is-selected, .selected, .current, .active, .composer-mode--active,
  [class*="--active"], [class*="--selected"], [class*="--complete"],
  [class*="Active"], [class*="Selected"], [class*="Complete"]
) * {
  background: #000 !important;
  background-color: #000 !important;
  color: #fff !important;
  -webkit-text-fill-color: #fff !important;
  border-color: #000 !important;
  fill: #fff !important;
  stroke: #fff !important;
}

html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body :is(img, picture, video, source, canvas),
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body #main-content :is(img, picture, video, source, canvas) {
  display: none !important;
}

html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body :focus-visible {
  outline: 3px solid #000 !important;
  outline-offset: 3px !important;
}

html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body svg,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body svg *,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body #main-content svg,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body #main-content svg * {
  color: #000 !important;
  -webkit-text-fill-color: #000 !important;
  fill: #000 !important;
  stroke: #000 !important;
}

html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body :is(
  [aria-current="page"], [aria-current="step"], [aria-pressed="true"], .is-active, .active,
  [class*="--active"], [class*="Active"], .composer-mode--active
) svg,
html[data-theme="high-contrast"][data-theme="high-contrast"][data-theme="high-contrast"] body.mymaic-redesign-body :is(
  [aria-current="page"], [aria-current="step"], [aria-pressed="true"], .is-active, .active,
  [class*="--active"], [class*="Active"], .composer-mode--active
) svg * {
  color: #fff !important;
  -webkit-text-fill-color: #fff !important;
  fill: #fff !important;
  stroke: #fff !important;
}
`;

export function StrictHighContrastGuard() {
  const themeId = useThemeStore((state) => state.themeId);

  useEffect(() => {
    if (themeId !== 'high-contrast' || typeof document === 'undefined') return;

    const style = document.createElement('style');
    style.dataset.strictHighContrast = 'true';
    style.textContent = STRICT_HIGH_CONTRAST_CSS;
    document.body.append(style);

    const observer = new MutationObserver((mutations) => {
      if (!style.isConnected || !mutations.some((mutation) => mutation.addedNodes.length > 0)) return;
      observer.disconnect();
      document.body.append(style);
      observer.observe(document.body, { childList: true, subtree: true });
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      style.remove();
    };
  }, [themeId]);

  return null;
}
