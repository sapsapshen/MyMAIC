'use client';

/**
 * Apple Design System — Light Surface Legibility Guard.
 * Uses #main-content ID specificity to enforce Apple's signature
 * light surfaces (white/#fbfbfd), dark text (#1d1d1f), Apple Blue
 * accents (#0071e3), and Apple Grey secondary (#6e6e73).
 */
export function DarkSurfaceLegibility() {
  return (
    <style
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{
        __html: `
/* ==== Apple Design System: Light Surfaces ==== */
html:not([data-theme="high-contrast"]) #main-content .ss-hero,
html:not([data-theme="high-contrast"]) #main-content .command-hero,
html:not([data-theme="high-contrast"]) #main-content .command-final,
html:not([data-theme="high-contrast"]) #main-content .composer-panel,
html:not([data-theme="high-contrast"]) #main-content .guide-hero,
html:not([data-theme="high-contrast"]) #main-content .guide-system-section,
html:not([data-theme="high-contrast"]) #main-content .guide-close-section,
html:not([data-theme="high-contrast"]) #main-content .explore-hero.ss-hero,
html:not([data-theme="high-contrast"]) #main-content .cr-review-page__header.ss-hero,
html:not([data-theme="high-contrast"]) #main-content .home-command-footer,
html:not([data-theme="high-contrast"]) #main-content .subscribe-footer,
html:not([data-theme="high-contrast"]) #main-content .drexel-cta-banner,
html:not([data-theme="high-contrast"]) #main-content .subscribe-footer.drexel-cta-banner {
  background-color: #ffffff !important;
  background: linear-gradient(180deg, #ffffff 0%, #fbfbfd 100%) !important;
  background-image: linear-gradient(180deg, #ffffff 0%, #fbfbfd 100%) !important;
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
}

html:not([data-theme="high-contrast"]) #main-content .ss-hero,
html:not([data-theme="high-contrast"]) #main-content .command-hero,
html:not([data-theme="high-contrast"]) #main-content .command-final,
html:not([data-theme="high-contrast"]) #main-content .guide-hero,
html:not([data-theme="high-contrast"]) #main-content .guide-system-section,
html:not([data-theme="high-contrast"]) #main-content .guide-close-section,
html:not([data-theme="high-contrast"]) #main-content .explore-hero.ss-hero,
html:not([data-theme="high-contrast"]) #main-content .cr-review-page__header.ss-hero,
html:not([data-theme="high-contrast"]) #main-content .home-command-footer {
  background: #ffffff !important;
  background-image: none !important;
}

/* Headings: Apple near-black */
html:not([data-theme="high-contrast"]) #main-content .ss-hero h1,
html:not([data-theme="high-contrast"]) #main-content .ss-hero h2,
html:not([data-theme="high-contrast"]) #main-content .ss-hero .ss-title,
html:not([data-theme="high-contrast"]) #main-content .ss-hero h1.ss-title,
html:not([data-theme="high-contrast"]) #main-content .pricing-page .ss-hero h1,
html:not([data-theme="high-contrast"]) #main-content .pricing-page .ss-hero h1.ss-title,
html:not([data-theme="high-contrast"]) #main-content [class*="pricing_"] .ss-hero h1,
html:not([data-theme="high-contrast"]) #main-content [class*="pricing_"] .ss-hero h1.ss-title,
html:not([data-theme="high-contrast"]) #main-content .settings-page .ss-hero h1,
html:not([data-theme="high-contrast"]) #main-content .dashboard-page .ss-hero h1,
html:not([data-theme="high-contrast"]) #main-content .explore-page .ss-hero h1,
html:not([data-theme="high-contrast"]) #main-content .explore-hero.ss-hero h1,
html:not([data-theme="high-contrast"]) #main-content .cr-review-page__header.ss-hero h1,
html:not([data-theme="high-contrast"]) #main-content .command-hero h1,
html:not([data-theme="high-contrast"]) #main-content .command-final h2,
html:not([data-theme="high-contrast"]) #main-content .command-final__title,
html:not([data-theme="high-contrast"]) #main-content .composer-panel h2,
html:not([data-theme="high-contrast"]) #main-content .composer-panel__title,
html:not([data-theme="high-contrast"]) #main-content .guide-hero h1,
html:not([data-theme="high-contrast"]) #main-content .guide-system-section h2,
html:not([data-theme="high-contrast"]) #main-content .guide-close-section h2,
html:not([data-theme="high-contrast"]) #main-content .subscribe-footer .drexel-cta-banner__title,
html:not([data-theme="high-contrast"]) #main-content .drexel-cta-banner .drexel-cta-banner__title,
html:not([data-theme="high-contrast"]) #main-content .redesign-guide-dark-title,
html:not([data-theme="high-contrast"]) #main-content .home-command-center .command-hero h1,
html:not([data-theme="high-contrast"]) #main-content .home-command-center .command-hero__title-main,
html:not([data-theme="high-contrast"]) #main-content .redesign-guide-page .hero h1,
html:not([data-theme="high-contrast"]) #main-content .redesign-guide-page .heroTitleText {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
  background: transparent !important;
  background-image: none !important;
  text-shadow: none !important;
}

/* Body copy: Apple grey */
html:not([data-theme="high-contrast"]) #main-content .ss-hero p,
html:not([data-theme="high-contrast"]) #main-content .ss-hero .ss-lead,
html:not([data-theme="high-contrast"]) #main-content .ss-hero .ss-kicker,
html:not([data-theme="high-contrast"]) #main-content .pricing-page .ss-hero p,
html:not([data-theme="high-contrast"]) #main-content .pricing-page .ss-hero .ss-lead,
html:not([data-theme="high-contrast"]) #main-content .pricing-page .ss-hero .ss-kicker,
html:not([data-theme="high-contrast"]) #main-content [class*="pricing_"] .ss-hero p,
html:not([data-theme="high-contrast"]) #main-content .settings-page .ss-hero p,
html:not([data-theme="high-contrast"]) #main-content .dashboard-page .ss-hero p,
html:not([data-theme="high-contrast"]) #main-content .explore-hero.ss-hero p,
html:not([data-theme="high-contrast"]) #main-content .subscribe-footer .drexel-cta-banner__text,
html:not([data-theme="high-contrast"]) #main-content .subscribe-footer .subscribe-footer__rights,
html:not([data-theme="high-contrast"]) #main-content .drexel-cta-banner .drexel-cta-banner__text,
html:not([data-theme="high-contrast"]) #main-content .guide-hero p,
html:not([data-theme="high-contrast"]) #main-content .guide-close-section p,
html:not([data-theme="high-contrast"]) #main-content .command-hero p,
html:not([data-theme="high-contrast"]) #main-content .command-final p,
html:not([data-theme="high-contrast"]) #main-content .home-command-center .command-hero p,
html:not([data-theme="high-contrast"]) #main-content .redesign-guide-page .hero p,
html:not([data-theme="high-contrast"]) #main-content .redesign-guide-large-text {
  color: #6e6e73 !important;
  -webkit-text-fill-color: #6e6e73 !important;
  background: transparent !important;
}

/* Primary CTA: Apple Blue pill (replaces coral) */
html:not([data-theme="high-contrast"]) #main-content .ss-hero .ss-btn--primary,
html:not([data-theme="high-contrast"]) #main-content .subscribe-footer .drexel-cta-banner__btn--primary,
html:not([data-theme="high-contrast"]) #main-content .command-hero .command-button--primary,
html:not([data-theme="high-contrast"]) #main-content .command-final .command-button--primary,
html:not([data-theme="high-contrast"]) #main-content a.command-button--primary,
html:not([data-theme="high-contrast"]) #main-content .command-hero .composer-generate,
html:not([data-theme="high-contrast"]) #main-content .composer-panel .composer-generate,
html:not([data-theme="high-contrast"]) #main-content .guide-close-section .cta,
html:not([data-theme="high-contrast"]) #main-content .explore-hero.ss-hero .ss-btn--primary {
  color: #ffffff !important;
  -webkit-text-fill-color: #ffffff !important;
  background: #0071e3 !important;
  background-color: #0071e3 !important;
  border-color: #0071e3 !important;
  border-radius: 980px !important;
  box-shadow: 0 4px 14px rgba(0,113,227,0.2) !important;
}

/* Quiet / ghost button: light grey outline */
html:not([data-theme="high-contrast"]) #main-content .ss-hero .ss-btn--quiet,
html:not([data-theme="high-contrast"]) #main-content .subscribe-footer .drexel-cta-banner__btn--ghost,
html:not([data-theme="high-contrast"]) #main-content .command-hero .command-button--quiet,
html:not([data-theme="high-contrast"]) #main-content .command-final .command-button--quiet,
html:not([data-theme="high-contrast"]) #main-content a.command-button--quiet,
html:not([data-theme="high-contrast"]) #main-content .explore-hero.ss-hero .ss-btn--quiet {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
  background: rgba(0,0,0,0.03) !important;
  border: 1px solid rgba(0,0,0,0.15) !important;
  border-radius: 980px !important;
}

/* Emphasis: Apple Blue (replaces coral) */
html:not([data-theme="high-contrast"]) #main-content .command-hero h1 em,
html:not([data-theme="high-contrast"]) #main-content .home-command-center .command-hero h1 em {
  color: #0071e3 !important;
  -webkit-text-fill-color: #0071e3 !important;
  font-style: normal !important;
}

/* Remove dark gradient overlays on footers */
html:not([data-theme="high-contrast"]) #main-content .subscribe-footer,
html:not([data-theme="high-contrast"]) #main-content .drexel-cta-banner {
  position: relative !important;
  overflow: hidden !important;
}

html:not([data-theme="high-contrast"]) #main-content .subscribe-footer::after,
html:not([data-theme="high-contrast"]) #main-content .drexel-cta-banner::after {
  display: none !important;
  background: none !important;
  background-image: none !important;
}

html:not([data-theme="high-contrast"]) #main-content .subscribe-footer > *,
html:not([data-theme="high-contrast"]) #main-content .drexel-cta-banner > * {
  position: relative;
  z-index: 1;
}

/* ==== Nav chrome: Apple frosted glass light ==== */
html:not([data-theme="high-contrast"]) body .plat-chrome,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome {
  background: rgba(255,255,255,0.82) !important;
  background-color: rgba(255,255,255,0.82) !important;
  backdrop-filter: saturate(180%) blur(20px) !important;
  -webkit-backdrop-filter: saturate(180%) blur(20px) !important;
  border-bottom: 1px solid rgba(0,0,0,0.08) !important;
  color: #1d1d1f !important;
}

html:not([data-theme="high-contrast"]) body .plat-chrome .plat-nav__link,
html:not([data-theme="high-contrast"]) body .plat-chrome .plat-nav__brand,
html:not([data-theme="high-contrast"]) body .plat-chrome .site-logo,
html:not([data-theme="high-contrast"]) body .plat-chrome .site-logo__wordmark,
html:not([data-theme="high-contrast"]) body .plat-chrome .site-logo__wordmark strong,
html:not([data-theme="high-contrast"]) body .plat-chrome .site-logo__wordmark small {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
  background: transparent !important;
}

html:not([data-theme="high-contrast"]) body .plat-chrome .plat-nav__link svg {
  color: #1d1d1f !important;
  stroke: #1d1d1f !important;
  fill: #1d1d1f !important;
}

html:not([data-theme="high-contrast"]) body:has(.home-command-center) .plat-chrome .plat-nav__link,
html:not([data-theme="high-contrast"]) body:has(.home-command-center) .plat-chrome .plat-nav__brand,
html:not([data-theme="high-contrast"]) body:has(.home-command-center) .plat-chrome .site-logo,
html:not([data-theme="high-contrast"]) body:has(.home-command-center) .plat-chrome .site-logo__wordmark,
html:not([data-theme="high-contrast"]) body:has(.home-command-center) .plat-chrome .site-logo__wordmark strong,
html:not([data-theme="high-contrast"]) body:has(.home-command-center) .plat-chrome .site-logo__wordmark small,
html:not([data-theme="high-contrast"]) body:has(.redesign-guide-page) .plat-chrome .plat-nav__link,
html:not([data-theme="high-contrast"]) body:has(.redesign-guide-page) .plat-chrome .plat-nav__brand,
html:not([data-theme="high-contrast"]) body:has(.redesign-guide-page) .plat-chrome .site-logo,
html:not([data-theme="high-contrast"]) body:has(.redesign-guide-page) .plat-chrome .site-logo__wordmark,
html:not([data-theme="high-contrast"]) body:has(.redesign-guide-page) .plat-chrome .site-logo__wordmark strong,
html:not([data-theme="high-contrast"]) body:has(.redesign-guide-page) .plat-chrome .site-logo__wordmark small {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
}

/* Nav select-trigger: light pill */
html:not([data-theme="high-contrast"]) body:has(.home-command-center) .plat-chrome .plat-nav__select-trigger,
html:not([data-theme="high-contrast"]) body:has(.redesign-guide-page) .plat-chrome .plat-nav__select-trigger,
html:not([data-theme="high-contrast"]) html[data-theme] body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger,
html:not([data-theme="high-contrast"]) html[data-theme] body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger--theme {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
}

html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger--theme {
  background: rgba(0,0,0,0.04) !important;
  background-color: rgba(0,0,0,0.04) !important;
  background-image: none !important;
  border: 1px solid rgba(0,0,0,0.08) !important;
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
  border-radius: 9px !important;
}

html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger :is(span, svg, path, circle, line, rect),
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger--theme :is(span, svg, path, circle, line, rect) {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
  fill: none !important;
  stroke: currentColor !important;
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
}

html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger:hover,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger:focus-visible,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger[aria-expanded="true"],
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger--theme:hover,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger--theme:focus-visible,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__select-trigger--theme[aria-expanded="true"] {
  background: rgba(0,0,0,0.07) !important;
  background-color: rgba(0,0,0,0.07) !important;
  border-color: rgba(0,0,0,0.12) !important;
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
}

/* Nav menu items: dark text on white */
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-nav__menu-item,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__menu-item {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
  background: transparent !important;
  background-color: transparent !important;
}

html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-nav__menu-item:hover,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__menu-item:hover,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-nav__menu-item:focus-visible,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__menu-item:focus-visible {
  background: rgba(0,0,0,0.05) !important;
  background-color: rgba(0,0,0,0.05) !important;
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
}

/* Dropdown menu: white */
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-nav__menu,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-chrome .plat-nav__menu {
  background: #ffffff !important;
  background-color: #ffffff !important;
  border: 1px solid rgba(0,0,0,0.08) !important;
  border-radius: 14px !important;
  box-shadow: 0 10px 40px rgba(0,0,0,0.12) !important;
}

/* Nav active link: light grey pill */
html:not([data-theme="high-contrast"]) body:has(.home-command-center) .plat-chrome .plat-nav__link--active,
html:not([data-theme="high-contrast"]) body:has(.redesign-guide-page) .plat-chrome .plat-nav__link--active {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
  background: rgba(0,0,0,0.06) !important;
  border-radius: 9px !important;
}

/* Nav CTA (login/register): Apple Blue primary, ghost transparent */
html:not([data-theme="high-contrast"]) body:has(.home-command-center) .plat-chrome .plat-nav__cta--primary,
html:not([data-theme="high-contrast"]) body:has(.redesign-guide-page) .plat-chrome .plat-nav__cta--primary {
  color: #ffffff !important;
  -webkit-text-fill-color: #ffffff !important;
  background: #0071e3 !important;
}

html:not([data-theme="high-contrast"]) body:has(.home-command-center) .plat-chrome .plat-nav__cta--ghost,
html:not([data-theme="high-contrast"]) body:has(.redesign-guide-page) .plat-chrome .plat-nav__cta--ghost {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
}

/* Composer panel: white card */
html:not([data-theme="high-contrast"]) #main-content .composer-panel {
  background: #ffffff !important;
  background-color: #ffffff !important;
  border: 1px solid rgba(0,0,0,0.08) !important;
  border-radius: 20px !important;
  box-shadow: 0 4px 24px rgba(0,0,0,0.06) !important;
  color: #1d1d1f !important;
}

html:not([data-theme="high-contrast"]) #main-content .composer-panel :is(h1,h2,h3,h4,p,span,label,div) {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
}

/* Footer: light grey */
html:not([data-theme="high-contrast"]) #main-content .home-command-footer,
html:not([data-theme="high-contrast"]) #main-content .subscribe-footer {
  background: #f5f5f7 !important;
  background-color: #f5f5f7 !important;
  color: #6e6e73 !important;
  border-top: 1px solid rgba(0,0,0,0.08) !important;
}

html:not([data-theme="high-contrast"]) #main-content .home-command-footer :is(a,p,span,div,li,small),
html:not([data-theme="high-contrast"]) #main-content .subscribe-footer :is(a,p,span,div,li,small) {
  color: #6e6e73 !important;
  -webkit-text-fill-color: #6e6e73 !important;
}

/* Mobile drawer: white */
html:not([data-theme="high-contrast"]) body .plat-mobile-drawer {
  background: #ffffff !important;
  background-color: #ffffff !important;
  color: #1d1d1f !important;
}

html:not([data-theme="high-contrast"]) body .plat-mobile-drawer :is(a,button,span,p) {
  color: #1d1d1f !important;
  -webkit-text-fill-color: #1d1d1f !important;
}

/* Progress rail */
html:not([data-theme="high-contrast"]) body .plat-progress,
html:not([data-theme="high-contrast"]) body .plat-progress__rail {
  background: rgba(255,255,255,0.95) !important;
  background-color: rgba(255,255,255,0.95) !important;
  border-color: rgba(0,0,0,0.08) !important;
}

html:not([data-theme="high-contrast"]) body .plat-progress__step {
  color: #6e6e73 !important;
  -webkit-text-fill-color: #6e6e73 !important;
  background: transparent !important;
}

html:not([data-theme="high-contrast"]) body .plat-progress__step--active,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step--active,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step[aria-current="step"],
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step[aria-current="page"] {
  color: #0071e3 !important;
  -webkit-text-fill-color: #0071e3 !important;
  background: #ffffff !important;
  background-color: #ffffff !important;
  border: 2px solid #0071e3 !important;
  border-color: #0071e3 !important;
  border-radius: 10px !important;
  box-shadow: 0 0 0 3px rgba(0, 113, 227, 0.12), 0 2px 8px rgba(0, 113, 227, 0.1) !important;
  opacity: 1 !important;
  font-weight: 600 !important;
}

html:not([data-theme="high-contrast"]) body .plat-progress__step--active :is(span, em, small),
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step--active *,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step[aria-current="step"] *,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step[aria-current="page"] * {
  color: #0071e3 !important;
  -webkit-text-fill-color: #0071e3 !important;
  stroke: #0071e3 !important;
  fill: #0071e3 !important;
  background: transparent !important;
  opacity: 1 !important;
}

html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step--active span,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step[aria-current="step"] span,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step[aria-current="page"] span {
  opacity: 1 !important;
  color: #0071e3 !important;
  -webkit-text-fill-color: #0071e3 !important;
}

html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step--active span:first-child,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step[aria-current="step"] span:first-child,
html:not([data-theme="high-contrast"]) body.mymaic-redesign-body .plat-progress__step[aria-current="page"] span:first-child {
  background: rgba(0, 113, 227, 0.1) !important;
  border: 1px solid rgba(0, 113, 227, 0.3) !important;
  border-radius: 50% !important;
}

/* ==== High contrast: pure black / white (unchanged structure, just enforced) ==== */
html[data-theme="high-contrast"] #main-content .ss-hero,
html[data-theme="high-contrast"] #main-content .command-hero,
html[data-theme="high-contrast"] #main-content .command-final,
html[data-theme="high-contrast"] #main-content .composer-panel,
html[data-theme="high-contrast"] #main-content .guide-hero,
html[data-theme="high-contrast"] #main-content .guide-system-section,
html[data-theme="high-contrast"] #main-content .guide-close-section,
html[data-theme="high-contrast"] #main-content .subscribe-footer,
html[data-theme="high-contrast"] #main-content .drexel-cta-banner,
html[data-theme="high-contrast"] #main-content .home-command-footer,
html[data-theme="high-contrast"] #main-content .explore-hero.ss-hero,
html[data-theme="high-contrast"] #main-content .cr-review-page__header.ss-hero {
  background: #000 !important;
  background-color: #000 !important;
  background-image: none !important;
  color: #fff !important;
  -webkit-text-fill-color: #fff !important;
  border-color: #fff !important;
}

html[data-theme="high-contrast"] #main-content .ss-hero :is(h1, h2, h3, p, span, small, strong, em, a, li, label, .ss-lead, .ss-kicker, .ss-title),
html[data-theme="high-contrast"] #main-content .command-hero :is(h1, h2, p, span, em),
html[data-theme="high-contrast"] #main-content .command-final :is(h2, p, span),
html[data-theme="high-contrast"] #main-content .guide-hero :is(h1, p),
html[data-theme="high-contrast"] #main-content .subscribe-footer :is(h2, p, span, small, a),
html[data-theme="high-contrast"] #main-content .drexel-cta-banner :is(h2, p, span, small, a) {
  color: #fff !important;
  -webkit-text-fill-color: #fff !important;
  background: transparent !important;
  text-shadow: none !important;
}

html[data-theme="high-contrast"] #main-content .ss-hero .ss-btn--primary,
html[data-theme="high-contrast"] #main-content .subscribe-footer .drexel-cta-banner__btn--primary,
html[data-theme="high-contrast"] #main-content a.command-button--primary,
html[data-theme="high-contrast"] #main-content .command-button--primary,
html[data-theme="high-contrast"] #main-content .composer-generate {
  background: #fff !important;
  color: #000 !important;
  -webkit-text-fill-color: #000 !important;
  border: 2px solid #fff !important;
}

html[data-theme="high-contrast"] #main-content .ss-hero .ss-btn--quiet,
html[data-theme="high-contrast"] #main-content .subscribe-footer .drexel-cta-banner__btn--ghost,
html[data-theme="high-contrast"] #main-content a.command-button--quiet,
html[data-theme="high-contrast"] #main-content .command-button--quiet {
  background: #000 !important;
  color: #fff !important;
  -webkit-text-fill-color: #fff !important;
  border: 2px solid #fff !important;
}

html[data-theme="high-contrast"] #main-content .subscribe-footer::after,
html[data-theme="high-contrast"] #main-content .drexel-cta-banner::after,
html[data-theme="high-contrast"] #main-content .subscribe-footer img,
html[data-theme="high-contrast"] #main-content .drexel-cta-banner img,
html[data-theme="high-contrast"] #main-content .amb-carousel,
html[data-theme="high-contrast"] #main-content .amb-carousel__scrim {
  display: none !important;
  background: #000 !important;
  background-image: none !important;
}

html[data-theme="high-contrast"] body.mymaic-redesign-body .plat-chrome,
html[data-theme="high-contrast"] body.mymaic-redesign-body .plat-mobile-drawer,
html[data-theme="high-contrast"] body.mymaic-redesign-body .plat-nav__menu {
  background: #000 !important;
  background-color: #000 !important;
  border-color: #fff !important;
  color: #fff !important;
}

html[data-theme="high-contrast"] body.mymaic-redesign-body .plat-chrome :is(.plat-nav__link, .plat-nav__select-trigger, .plat-nav__menu-item, .site-logo__wordmark strong, .site-logo__wordmark small) {
  color: #fff !important;
  -webkit-text-fill-color: #fff !important;
  background: transparent !important;
  border-color: #fff !important;
}

html[data-theme="high-contrast"] body.mymaic-redesign-body .plat-chrome .plat-nav__link--active,
html[data-theme="high-contrast"] body.mymaic-redesign-body .plat-chrome .plat-nav__cta {
  background: #fff !important;
  color: #000 !important;
  -webkit-text-fill-color: #000 !important;
  border-color: #fff !important;
}
`,
      }}
    />
  );
}
