"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

type ParsedColor = { r: number; g: number; b: number; a: number };

const PALETTE = {
  ink: "rgb(29, 29, 31)",
  body: "rgb(73, 73, 80)",
  muted: "rgb(110, 110, 115)",
  muted2: "rgb(134, 134, 139)",
  disabled: "rgb(161, 161, 166)",
  white: "rgb(255, 255, 255)",
  bg: "rgb(249, 249, 251)",
  surface: "rgb(255, 255, 255)",
  surfaceSoft: "rgb(243, 243, 245)",
  surfaceAlt: "rgb(245, 245, 247)",
  line: "rgb(210, 210, 215)",
  lineSoft: "rgb(232, 232, 234)",
  accent: "rgb(246, 255, 0)",
  accentSoft: "rgba(246, 255, 0, 0.22)",
  link: "rgb(0, 113, 227)",
  linkHover: "rgb(0, 88, 184)",
  success: "rgb(37, 211, 102)",
  successDeep: "rgb(18, 140, 126)",
  warning: "rgb(180, 83, 9)",
  warningSoft: "rgba(180, 83, 9, 0.18)",
  danger: "rgb(185, 28, 28)",
  dangerSoft: "rgb(253, 242, 242)",
  dangerBorder: "rgb(242, 202, 202)",
  overlay: "rgba(0, 0, 0, 0.4)",
  surfaceOverlay: "rgba(255, 255, 255, 0.9)",
  surfaceStrong: "rgba(255, 255, 255, 0.82)",
  surfaceGlass: "rgba(255, 255, 255, 0.88)",
  darkSoft: "rgba(29, 29, 31, 0.05)",
  blueSoft: "rgba(0, 113, 227, 0.22)",
} as const;

const ALLOWED = new Set(Object.values(PALETTE));

const VISIBLE_SELECTOR = [
  "main",
  "section",
  "article",
  "aside",
  "nav",
  "header",
  "footer",
  "div",
  "button",
  "a",
  "span",
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "label",
  "li",
  "ul",
  "ol",
  "menu",
  "strong",
  "small",
  "input",
  "textarea",
  "select",
  "svg",
  "path",
  "circle",
  "rect",
  "line",
  "polyline",
  "polygon",
].join(",");

function parseColor(value: string | null | undefined): ParsedColor | null {
  if (!value || value === "transparent") return null;

  const rgb = value.match(/rgba?\(([^)]+)\)/i);
  if (rgb) {
    const parts = rgb[1].split(",").map((chunk) => Number(chunk.trim()));
    if (parts.length >= 3) {
      return { r: parts[0] || 0, g: parts[1] || 0, b: parts[2] || 0, a: Number.isFinite(parts[3]) ? parts[3] : 1 };
    }
  }

  const srgb = value.match(/color\(srgb\s+([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)(?:\s*\/\s*([0-9.]+))?\)/i);
  if (srgb) {
    return {
      r: Math.round(Number(srgb[1]) * 255),
      g: Math.round(Number(srgb[2]) * 255),
      b: Math.round(Number(srgb[3]) * 255),
      a: srgb[4] ? Number(srgb[4]) : 1,
    };
  }

  return null;
}

function relativeLuminance({ r, g, b }: ParsedColor): number {
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function isTransparent(value: string): boolean {
  const parsed = parseColor(value);
  return !parsed || parsed.a === 0;
}

function isAllowed(value: string): boolean {
  return ALLOWED.has(value.trim());
}

function getRole(el: HTMLElement) {
  const className = (typeof el.className === "string" ? el.className : "").toLowerCase();
  const tag = el.tagName;
  const text = (el.textContent || "").trim();
  const interactive = tag === "BUTTON" || tag === "A" || el.getAttribute("role") === "button" || className.includes("btn") || className.includes("cta") || className.includes("action") || className.includes("submit");
  const primary = interactive && (className.includes("primary") || className.includes("submit") || className.includes("cta"));
  const active = className.includes("active") || className.includes("selected") || className.includes("current") || className.includes("highlight");
  const input = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || className.includes("input") || className.includes("textarea") || className.includes("select");
  const meta = className.includes("meta") || className.includes("hint") || className.includes("label") || className.includes("eyebrow") || tag === "SMALL";
  const heading = /^H[1-6]$/.test(tag) || tag === "STRONG" || className.includes("title") || className.includes("heading");
  const card = className.includes("card") || className.includes("panel") || className.includes("chip") || className.includes("metric") || className.includes("hero") || className.includes("shell") || className.includes("surface") || className.includes("preview");
  const overlay = className.includes("overlay") || className.includes("scrim") || className.includes("backdrop");
  const success = className.includes("success") || /success|done|ready/.test(text.toLowerCase());
  const warning = className.includes("warning") || /warn|pending|processing/.test(text.toLowerCase());
  const danger = className.includes("danger") || className.includes("error") || /fail|error/.test(text.toLowerCase());
  return { className, tag, interactive, primary, active, input, meta, heading, card, overlay, success, warning, danger };
}

function pickBackground(role: ReturnType<typeof getRole>, current: string): string {
  const parsed = parseColor(current);
  if (role.overlay) return PALETTE.overlay;
  if (role.danger) return role.interactive ? PALETTE.danger : PALETTE.dangerSoft;
  if (role.success) return role.interactive ? PALETTE.successDeep : PALETTE.surface;
  if (role.warning) return role.interactive ? PALETTE.warning : PALETTE.surface;
  if (role.primary) return PALETTE.ink;
  if (role.active) return PALETTE.accentSoft;
  if (role.input) return PALETTE.surface;
  if (role.card) return PALETTE.surface;
  if (parsed && parsed.a < 1 && parsed.a > 0) return PALETTE.surfaceOverlay;
  if (parsed && relativeLuminance(parsed) < 0.42) return PALETTE.surface;
  return PALETTE.surfaceAlt;
}

function pickText(role: ReturnType<typeof getRole>, background: string): string {
  const bg = parseColor(background);
  const darkBg = bg ? relativeLuminance(bg) < 0.28 : false;
  if (role.primary || (role.interactive && darkBg)) return PALETTE.white;
  if (role.danger && role.interactive) return PALETTE.white;
  if (role.success && role.interactive) return PALETTE.white;
  if (role.warning && role.interactive) return PALETTE.white;
  if (role.tag === "A" && !role.interactive) return PALETTE.link;
  if (role.heading) return PALETTE.ink;
  if (role.meta) return PALETTE.muted;
  return PALETTE.body;
}

function pickBorder(role: ReturnType<typeof getRole>): string {
  if (role.primary) return PALETTE.ink;
  if (role.active) return PALETTE.accent;
  if (role.danger) return role.interactive ? PALETTE.danger : PALETTE.dangerBorder;
  if (role.success) return role.interactive ? PALETTE.success : PALETTE.line;
  if (role.warning) return PALETTE.warning;
  return PALETTE.line;
}

function pickIconColor(current: string): string {
  const parsed = parseColor(current);
  if (!parsed) return PALETTE.ink;
  if (parsed.g > parsed.r + 40 && parsed.g > parsed.b) return PALETTE.success;
  if (parsed.b > parsed.r + 40 && parsed.b > parsed.g - 20) return PALETTE.link;
  return PALETTE.ink;
}

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const style = getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden";
}

function shouldSkip(el: HTMLElement): boolean {
  const tag = el.tagName;
  return ["IMG", "VIDEO", "CANVAS", "PICTURE", "SOURCE", "IFRAME"].includes(tag);
}

function applyWhitelist(root: ParentNode): void {
  // Strict black/white high-contrast theme is handled entirely by CSS;
  // skip runtime palette enforcement so it cannot re-introduce colors.
  if (document.documentElement.getAttribute('data-theme') === 'high-contrast') {
    return;
  }

  const elements = Array.from(root.querySelectorAll<HTMLElement>(VISIBLE_SELECTOR));

  elements.forEach((el) => {
    if (!isVisible(el)) return;

    if (document.documentElement.getAttribute('data-theme') === 'high-contrast' && ['IMG','VIDEO','PICTURE','SOURCE'].includes(el.tagName)) {
      el.style.setProperty('color', 'rgb(0, 0, 0)', 'important');
      el.style.setProperty('-webkit-text-fill-color', 'rgb(0, 0, 0)', 'important');
      el.style.setProperty('border-color', 'rgb(0, 0, 0)', 'important');
      el.style.setProperty('filter', 'grayscale(1) contrast(999) brightness(1)', 'important');
      return;
    }

    if (shouldSkip(el)) return;

    const role = getRole(el);
    const style = getComputedStyle(el);

    const isHighContrast = document.documentElement.getAttribute('data-theme') === 'high-contrast';
    if (isHighContrast && el.closest('.subscribe-footer')) {
      const isFooterButton = role.tag === 'A' || role.tag === 'BUTTON' || role.className.includes('drexel-cta-banner__btn');
      const fg = 'rgb(0, 0, 0)';
      const bg = 'rgb(255, 255, 255)';
      el.style.setProperty('color', fg, 'important');
      el.style.setProperty('-webkit-text-fill-color', fg, 'important');
      el.style.setProperty('background', bg, 'important');
      el.style.setProperty('background-color', bg, 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('box-shadow', 'none', 'important');
      el.style.setProperty('outline', 'none', 'important');
      if (isFooterButton) {
        el.style.setProperty('border', '1px solid rgb(0, 0, 0)', 'important');
        el.style.setProperty('border-color', 'rgb(0, 0, 0)', 'important');
      } else {
        el.style.setProperty('border', '0', 'important');
        el.style.setProperty('border-top', '0', 'important');
        el.style.setProperty('border-right', '0', 'important');
        el.style.setProperty('border-bottom', '0', 'important');
        el.style.setProperty('border-left', '0', 'important');
        el.style.setProperty('border-color', 'transparent', 'important');
      }
      el.querySelectorAll<HTMLElement>('span, strong, small, svg, path, circle, rect').forEach((child) => {
        child.style.setProperty('color', fg, 'important');
        child.style.setProperty('-webkit-text-fill-color', fg, 'important');
        child.style.setProperty('fill', fg, 'important');
        child.style.setProperty('stroke', fg, 'important');
      });
      return;
    }
    if (isHighContrast) {
      const activeState = role.active || el.getAttribute('aria-current') === 'page' || el.getAttribute('aria-current') === 'step' || el.getAttribute('aria-pressed') === 'true' || role.className.includes('--active') || role.className.includes('is-active') || role.className.includes('selected') || role.className.includes('current');
      const interactive = role.interactive || /plat-nav__link|plat-nav__cta|plat-nav__select-trigger|plat-nav__menu-item|plat-mobile-drawer__link|plat-progress__step|primary-action|roundtable-button|feature-pill|explore-btn|selection-pill|result-chip|auth-tab|theme-card|\bscenario-chip\b|prediction-option|blindspot-chip|brand-agent-chip|composer-status-chip|sample-btn|hero-showcase__timeline-item|cr-btn/.test(role.className);
      const activeAncestor = el.closest('.plat-nav__link--active, .plat-nav__link[aria-current="page"], .plat-mobile-drawer__link--active, .plat-mobile-drawer__link[aria-current="page"], .plat-progress__step--active, .plat-progress__step[aria-current="step"], .feature-pill--active, .brand-agent-chip--active, .composer-status-chip--active, .selection-step--active, .selection-step--complete, .scenario-chip--active, .prediction-option--active, .theme-card--active, .auth-tab--active, [aria-pressed="true"], .is-active, .is-selected, .selected, .current');
      if (el.tagName === 'FIGCAPTION') {
        el.style.setProperty('color', 'rgb(0, 0, 0)', 'important');
        el.style.setProperty('-webkit-text-fill-color', 'rgb(0, 0, 0)', 'important');
      }
      const useWhite = (activeState && interactive) || (!interactive && !!activeAncestor);
      const fg = useWhite ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)';
      const bg = activeState && interactive ? 'rgb(0, 0, 0)' : (interactive ? 'rgb(255, 255, 255)' : 'transparent');
      el.style.setProperty('color', fg, 'important');
      el.style.setProperty('-webkit-text-fill-color', fg, 'important');
      el.style.setProperty('background', bg, 'important');
      el.style.setProperty('background-color', bg, 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('box-shadow', 'none', 'important');
      el.style.setProperty('outline', 'none', 'important');
      if (interactive) {
        el.style.setProperty('border', `1px solid ${activeState ? 'rgb(0, 0, 0)' : 'rgb(0, 0, 0)'}`, 'important');
        el.style.setProperty('border-color', 'rgb(0, 0, 0)', 'important');
      } else {
        el.style.setProperty('border', '0', 'important');
        el.style.setProperty('border-color', 'transparent', 'important');
      }
      el.querySelectorAll<HTMLElement>('span, strong, small, svg, path, circle, rect').forEach((child) => {
        child.style.setProperty('color', fg, 'important');
        child.style.setProperty('-webkit-text-fill-color', fg, 'important');
        child.style.setProperty('fill', fg, 'important');
        child.style.setProperty('stroke', fg, 'important');
      });
      return;
    }

    if (el.closest('.home-hero')) {
      const pale = 'rgba(246, 255, 0, 0.9)';
      const paleSoft = 'rgba(246, 255, 0, 0.78)';
      const isHomeButton = role.tag === 'A' || role.tag === 'BUTTON' || role.className.includes('home-hero__cta');
      if (role.className.includes('home-hero__scrim')) {
        return;
      }
      if (isHomeButton) {
        el.style.setProperty('background', 'transparent', 'important');
        el.style.setProperty('background-color', 'transparent', 'important');
        el.style.setProperty('background-image', 'none', 'important');
        el.style.setProperty('color', pale, 'important');
        el.style.setProperty('-webkit-text-fill-color', pale, 'important');
        el.style.setProperty('border', `1px solid ${pale}`, 'important');
        el.style.setProperty('border-color', pale, 'important');
        el.style.setProperty('box-shadow', 'none', 'important');
      } else {
        el.style.setProperty('background', 'transparent', 'important');
        el.style.setProperty('background-color', 'transparent', 'important');
        el.style.setProperty('background-image', 'none', 'important');
        el.style.setProperty('border', '0', 'important');
        el.style.setProperty('outline', 'none', 'important');
        el.style.setProperty('box-shadow', 'none', 'important');
        const heroColor = role.className.includes('subtitle') ? paleSoft : pale;
        el.style.setProperty('color', heroColor, 'important');
        el.style.setProperty('-webkit-text-fill-color', heroColor, 'important');
      }
      el.querySelectorAll<HTMLElement>('span, strong, small, svg, path, circle, rect').forEach((child) => {
        child.style.setProperty('color', pale, 'important');
        child.style.setProperty('-webkit-text-fill-color', pale, 'important');
        child.style.setProperty('stroke', pale, 'important');
      });
      return;
    }

    if (el.closest('.uds-auth-shell__brand')) {
      const pale = 'rgba(246,255,0,0.9)';
      const paleSoft = 'rgba(246,255,0,0.78)';
      const copyColor = /text/.test(role.className) || role.tag === 'P' ? paleSoft : pale;
      el.style.setProperty('background', 'transparent', 'important');
      el.style.setProperty('background-color', 'transparent', 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('border', '0', 'important');
      el.style.setProperty('outline', 'none', 'important');
      el.style.setProperty('box-shadow', 'none', 'important');
      el.style.setProperty('color', copyColor, 'important');
      el.style.setProperty('-webkit-text-fill-color', copyColor, 'important');
      el.querySelectorAll<HTMLElement>('span, strong, small, svg, path, circle, rect').forEach((child) => {
        child.style.setProperty('color', copyColor, 'important');
        child.style.setProperty('-webkit-text-fill-color', copyColor, 'important');
        child.style.setProperty('stroke', copyColor, 'important');
      });
      return;
    }

    if (el.closest('.dashboard-hero')) {
      const pale = 'rgba(246, 255, 0, 0.9)';
      const paleSoft = 'rgba(246, 255, 0, 0.76)';
      const whiteCircle = style.backgroundColor === 'rgb(255, 255, 255)' && (style.borderRadius === '9999px' || style.borderRadius === '50%');
      if (whiteCircle) {
        el.style.setProperty('color', 'rgb(0, 0, 0)', 'important');
        el.style.setProperty('-webkit-text-fill-color', 'rgb(0, 0, 0)', 'important');
        return;
      }
      const copyColor = /welcome|streak|subtitle|hero/.test(role.className) || /^H[1-6]$/.test(role.tag) ? pale : paleSoft;
      el.style.setProperty('color', copyColor, 'important');
      el.style.setProperty('-webkit-text-fill-color', copyColor, 'important');
      el.querySelectorAll<HTMLElement>('span, strong, small, svg, path, circle, rect').forEach((child) => {
        child.style.setProperty('color', copyColor, 'important');
        child.style.setProperty('-webkit-text-fill-color', copyColor, 'important');
      });
      return;
    }

    if (role.className.includes('plat-nav__brand')) {
      el.style.setProperty('background', 'transparent', 'important');
      el.style.setProperty('background-color', 'transparent', 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('border', '0', 'important');
      el.style.setProperty('outline', 'none', 'important');
      el.style.setProperty('box-shadow', 'none', 'important');
      el.style.setProperty('padding', '0', 'important');
      return;
    }

    if (/plat-nav__links|plat-nav__actions/.test(role.className)) {
      el.style.setProperty('background', 'transparent', 'important');
      el.style.setProperty('background-color', 'transparent', 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('border', '0', 'important');
      el.style.setProperty('outline', 'none', 'important');
      el.style.setProperty('box-shadow', 'none', 'important');
      return;
    }

    if (role.className.includes('plat-nav__avatar')) {
      el.style.setProperty('background', 'transparent', 'important');
      el.style.setProperty('background-color', 'transparent', 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('border', '0', 'important');
      el.style.setProperty('outline', 'none', 'important');
      el.style.setProperty('box-shadow', 'none', 'important');
      el.style.setProperty('color', 'rgb(0, 0, 0)', 'important');
      el.style.setProperty('-webkit-text-fill-color', 'rgb(0, 0, 0)', 'important');
      return;
    }

    if (el.closest('.explore-hero') || el.closest('.drexel-page-hero--image')) {
      const pale = 'rgba(246, 255, 0, 0.9)';
      const paleSoft = 'rgba(246, 255, 0, 0.76)';
      const heroButton = role.tag === 'A' || role.tag === 'BUTTON' || /explore-btn/.test(role.className);
      el.style.setProperty('background', heroButton ? 'transparent' : 'transparent', 'important');
      el.style.setProperty('background-color', 'transparent', 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('box-shadow', 'none', 'important');
      if (heroButton) {
        el.style.setProperty('border', `1px solid ${pale}`, 'important');
        el.style.setProperty('border-color', pale, 'important');
      } else {
        el.style.setProperty('border', '0', 'important');
        el.style.setProperty('outline', 'none', 'important');
      }
      const heroColor = /subtitle|text|metric/.test(role.className) ? paleSoft : pale;
      el.style.setProperty('color', heroColor, 'important');
      el.style.setProperty('-webkit-text-fill-color', heroColor, 'important');
      el.querySelectorAll<HTMLElement>('span, strong, small, svg, path, circle, rect').forEach((child) => {
        child.style.setProperty('color', heroColor, 'important');
        child.style.setProperty('-webkit-text-fill-color', heroColor, 'important');
        child.style.setProperty('stroke', heroColor, 'important');
      });
      return;
    }

    if (/hero-panel--composer|composer-card|composer-actions/.test(role.className) && el.closest('.app-shell--practice')) {
      el.style.setProperty('border', '0', 'important');
      el.style.setProperty('outline', 'none', 'important');
      el.style.setProperty('box-shadow', 'none', 'important');
      if (role.className.includes('composer-actions')) {
        el.style.setProperty('background', 'transparent', 'important');
        el.style.setProperty('background-color', 'transparent', 'important');
      }
      return;
    }

    if (el.closest('.subscribe-footer')) {
      const isFooterButton = role.tag === 'A' || role.tag === 'BUTTON' || role.className.includes('drexel-cta-banner__btn');
      const pale = 'rgba(246, 255, 0, 0.9)';
      const paleSoft = 'rgba(246, 255, 0, 0.76)';
      el.style.setProperty('background', isFooterButton ? 'transparent' : 'transparent', 'important');
      el.style.setProperty('background-color', 'transparent', 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('box-shadow', 'none', 'important');
      if (isFooterButton) {
        el.style.setProperty('border', `1px solid ${pale}`, 'important');
        el.style.setProperty('border-top', `1px solid ${pale}`, 'important');
        el.style.setProperty('border-right', `1px solid ${pale}`, 'important');
        el.style.setProperty('border-bottom', `1px solid ${pale}`, 'important');
        el.style.setProperty('border-left', `1px solid ${pale}`, 'important');
        el.style.setProperty('border-width', '1px', 'important');
        el.style.setProperty('border-style', 'solid', 'important');
        el.style.setProperty('border-color', pale, 'important');
      } else {
        el.style.setProperty('border', '0', 'important');
        el.style.setProperty('border-top', '0', 'important');
        el.style.setProperty('border-right', '0', 'important');
        el.style.setProperty('border-bottom', '0', 'important');
        el.style.setProperty('border-left', '0', 'important');
        el.style.setProperty('border-width', '0', 'important');
        el.style.setProperty('border-style', 'none', 'important');
        el.style.setProperty('border-color', 'transparent', 'important');
        el.style.setProperty('outline', 'none', 'important');
      }
      const footerColor = role.className.includes('subscribe-footer__rights') || role.className.includes('drexel-cta-banner__text') ? paleSoft : pale;
      el.style.setProperty('color', footerColor, 'important');
      el.style.setProperty('-webkit-text-fill-color', footerColor, 'important');
      el.querySelectorAll<HTMLElement>('span, strong, small, svg, path, circle, rect').forEach((child) => {
        child.style.setProperty('color', footerColor, 'important');
        child.style.setProperty('-webkit-text-fill-color', footerColor, 'important');
        child.style.setProperty('stroke', footerColor, 'important');
      });
      return;
    }

    if (role.interactive || /plat-nav__link|plat-nav__cta|plat-nav__select-trigger|plat-nav__menu-item|plat-mobile-drawer__link|plat-progress__step|primary-action|roundtable-button|feature-pill|explore-btn|selection-pill|result-chip|auth-tab|theme-card|\bscenario-chip\b|prediction-option|blindspot-chip|brand-agent-chip|composer-status-chip|sample-btn|hero-showcase__timeline-item|cr-btn/.test(role.className)) {
      const activeState = role.active || el.getAttribute("aria-current") === "page" || el.getAttribute("aria-current") === "step" || el.getAttribute("aria-pressed") === "true" || role.className.includes("--active") || role.className.includes("is-active") || role.className.includes("selected") || role.className.includes("current");
      el.style.setProperty("color", "rgb(0, 0, 0)", "important");
      el.style.setProperty("-webkit-text-fill-color", "rgb(0, 0, 0)", "important");
      el.style.setProperty("background", activeState ? PALETTE.accentSoft : "rgba(255, 255, 255, 0.91)", "important");
      el.style.setProperty("background-color", activeState ? PALETTE.accentSoft : "rgba(255, 255, 255, 0.91)", "important");
      el.style.setProperty("background-image", "none", "important");
      el.style.setProperty("border", "1px solid rgb(0, 0, 0)", "important");
      el.style.setProperty("border-color", "rgb(0, 0, 0)", "important");
      el.style.setProperty("box-shadow", "none", "important");
      el.querySelectorAll<HTMLElement>("span, strong, small, svg, path, circle, rect").forEach((child) => {
        child.style.setProperty("color", "rgb(0, 0, 0)", "important");
        child.style.setProperty("-webkit-text-fill-color", "rgb(0, 0, 0)", "important");
        child.style.setProperty("stroke", "rgb(0, 0, 0)", "important");
      });
      return;
    }

    if (role.className.includes("plat-progress__step")) {
      const activeStep = role.className.includes("plat-progress__step--active") || el.getAttribute("aria-current") === "step";
      el.style.setProperty("color", "rgb(0, 0, 0)", "important");
      el.style.setProperty("-webkit-text-fill-color", "rgb(0, 0, 0)", "important");
      el.style.setProperty("background-color", activeStep ? PALETTE.accentSoft : PALETTE.white, "important");
      el.style.setProperty("border-color", "rgb(0, 0, 0)", "important");
      el.querySelectorAll<HTMLElement>("span, strong, small").forEach((child) => {
        child.style.setProperty("color", "rgb(0, 0, 0)", "important");
        child.style.setProperty("-webkit-text-fill-color", "rgb(0, 0, 0)", "important");
      });
    }

    const bg = style.backgroundColor;
    if (!isTransparent(bg) && !isAllowed(bg)) {
      const nextBg = pickBackground(role, bg);
      el.style.setProperty("background-color", nextBg, "important");
      if (style.backgroundImage !== "none") {
        el.style.setProperty("background-image", "none", "important");
      }
    }

    const effectiveBg = el.style.backgroundColor || style.backgroundColor || PALETTE.bg;
    const fg = style.color;
    if (!isAllowed(fg)) {
      const nextColor = pickText(role, effectiveBg);
      el.style.setProperty("color", nextColor, "important");
      el.style.setProperty("-webkit-text-fill-color", nextColor, "important");
    }

    const fill = style.fill;
    if (fill && fill !== "none" && !isAllowed(fill)) {
      el.style.setProperty("fill", pickIconColor(fill), "important");
    }

    const stroke = style.stroke;
    if (stroke && stroke !== "none" && !isAllowed(stroke)) {
      el.style.setProperty("stroke", pickIconColor(stroke), "important");
    }

    const border = style.borderTopColor;
    const borderWidth = Number.parseFloat(style.borderTopWidth || "0");
    if (borderWidth > 0 && !isAllowed(border)) {
      el.style.setProperty("border-color", pickBorder(role), "important");
    }
  });
}

export function ReferencePaletteGuard() {
  const pathname = usePathname();
  const applyingRef = useRef(false);

  useEffect(() => {
    if (typeof document === "undefined") return;

    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observerRef = { current: null as MutationObserver | null };

    const run = () => {
      if (applyingRef.current) return;
      applyingRef.current = true;
      if (observerRef.current) observerRef.current.disconnect();
      try {
        applyWhitelist(document.body);
      } finally {
        applyingRef.current = false;
        if (observerRef.current && typeof document !== 'undefined') {
          observerRef.current.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
        }
      }
    };

    const schedule = () => {
      if (frame) cancelAnimationFrame(frame);
      if (timer) clearTimeout(timer);
      frame = requestAnimationFrame(run);
      timer = setTimeout(run, 220);
    };

    const observer = new MutationObserver(() => {
      if (!applyingRef.current) schedule();
    });
    observerRef.current = observer;

    schedule();
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });

    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      if (timer) clearTimeout(timer);
    };
  }, [pathname]);

  return null;
}
