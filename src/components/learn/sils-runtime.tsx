'use client';

import { useEffect, useRef } from 'react';

interface Props {
  html: string;
  scripts: string[];
  inlineScripts: string[];
}

export function SilsRuntime({ html, scripts, inlineScripts }: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;
    const injectedNodes: Node[] = [];
    const doc = document;

    // Isolate global event listeners registered by SILS scripts: once this page
    // unmounts (client-side navigation), callbacks become no-ops so they cannot
    // touch DOM nodes that no longer exist.
    const origAdd = window.addEventListener.bind(window);
    const tracked: Array<{ type: string; wrapped: EventListener }> = [];
    window.addEventListener = function (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) {
      if (type === 'hashchange' || type === 'popstate') {
        const wrapped = ((ev: Event) => {
          if (!alive) return;
          if (typeof listener === 'function') listener(ev);
          else if (listener) listener.handleEvent(ev);
        }) as EventListener;
        tracked.push({ type, wrapped });
        return origAdd(type, wrapped, options);
      }
      return origAdd(type, listener as EventListener, options as AddEventListenerOptions);
    } as typeof window.addEventListener;

    const loadOne = (src: string) => new Promise<void>((resolve, reject) => {
      if (!alive) return resolve();
      const s = doc.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = () => { injectedNodes.push(s); resolve(); };
      s.onerror = () => { injectedNodes.push(s); resolve(); }; // continue on optional pack failure
      doc.body.appendChild(s);
    });

    // Warm the browser cache in parallel first so serial execution does not wait on network.
    const preloaded: HTMLLinkElement[] = [];
    for (const src of scripts) {
      const link = doc.createElement('link');
      link.rel = 'preload';
      link.as = 'script';
      link.href = src;
      doc.head.appendChild(link);
      preloaded.push(link);
    }

    // Never re-execute i18n.js once loaded: it recreates window.MSI18N at default 'zh',
    // wiping the reader's active language on cross-page navigation.
    const effectiveScripts = (window as unknown as { MSI18N?: unknown }).MSI18N
      ? scripts.filter((src) => !/\/i18n\.js(\?|$)/.test(src))
      : scripts;

    // Preload all three language packs ahead of user clicks so switching never translates/loads on demand.
    const wPacks = window as unknown as {
      MSI18N?: { extraPaths?: Record<string, string[]> };
      AssetLoader?: { loadSequence: (urls: string[]) => Promise<string[]> };
      __silsPacksPromise?: Promise<unknown>;
    };
    let packsStarted = false;
    const maybeStartPacksPreload = () => {
      if (packsStarted || !wPacks.AssetLoader || !wPacks.MSI18N || !wPacks.MSI18N.extraPaths) return;
      packsStarted = true;
      const ep = wPacks.MSI18N.extraPaths;
      wPacks.__silsPacksPromise = Promise.all([
        wPacks.AssetLoader.loadSequence(ep.en || []),
        wPacks.AssetLoader.loadSequence(ep.es || []),
      ]).catch(() => {});
    };

    (async () => {
      for (const src of effectiveScripts) {
        if (!alive) break;
        await loadOne(src);
        maybeStartPacksPreload();
      }
      if (!alive) return;
      for (const code of inlineScripts) {
        if (!alive) break;
        const s = doc.createElement('script');
        s.textContent = code;
        doc.body.appendChild(s);
        injectedNodes.push(s);
      }
      // Apply the active MSI18N language to this newly mounted page's data-i18n elements
      const msi = (window as unknown as { MSI18N?: { apply?: (root?: Element) => void; lang: string } }).MSI18N;
      if (msi && typeof msi.apply === 'function' && rootRef.current) {
        try { msi.apply(rootRef.current); } catch { /* ignore */ }
      }
      window.dispatchEvent(new Event('load'));
    })();

    // Fixed chapter sidebar position is handled in merge-shell.css
    // (below native header, right of global left rail) without inline transforms.

    return () => {
      alive = false;
      window.addEventListener = origAdd;
      for (const t of tracked) window.removeEventListener(t.type, t.wrapped);
      for (const l of preloaded) { if (l.parentNode) l.parentNode.removeChild(l); }
      for (const n of injectedNodes) {
        if (n.parentNode) n.parentNode.removeChild(n);
      }
    };
  }, [scripts, inlineScripts]);

  return <div ref={rootRef} className="sils-native-root" dangerouslySetInnerHTML={{ __html: html }} />;
}
