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

    (async () => {
      for (const src of scripts) {
        if (!alive) break;
        await loadOne(src);
      }
      if (!alive) return;
      for (const code of inlineScripts) {
        if (!alive) break;
        const s = doc.createElement('script');
        s.textContent = code;
        doc.body.appendChild(s);
        injectedNodes.push(s);
      }
      window.dispatchEvent(new Event('load'));
      alignSidebar();
    })();

    // Keep fixed chapter sidebar below native header + secondary strip.
    function alignSidebar() {
      if (!alive) return;
      const sb = doc.querySelector('.book-sidebar') as HTMLElement | null;
      if (!sb || getComputedStyle(sb).position !== 'fixed') return;
      const sub = doc.querySelector('header.app-header') as HTMLElement | null;
      const chrome = doc.querySelector('header.plat-chrome') as HTMLElement | null;
      const chromeBottom = chrome ? chrome.getBoundingClientRect().bottom : 68;
      const subH = sub ? sub.getBoundingClientRect().height : 0;
      const initialTop = chromeBottom + subH + 8;
      // Current natural document position:
      const docTop = sb.getBoundingClientRect().top + window.scrollY;
      sb.style.setProperty('position', 'fixed', 'important');
      sb.style.setProperty('top', `${chromeBottom + 8}px`, 'important');
      sb.style.setProperty('max-height', `calc(100vh - ${chromeBottom + 24}px)`, 'important');
      // Before scrolling past the secondary strip, keep sidebar below it via transform.
      const offset = Math.max(0, initialTop - window.scrollY - (chromeBottom + 8));
      sb.style.setProperty('transform', offset > 0 ? `translateY(${offset}px)` : 'none', 'important');
      void docTop;
    }

    const onScroll = () => alignSidebar();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    const timer = window.setInterval(alignSidebar, 700);
    setTimeout(alignSidebar, 300);

    return () => {
      alive = false;
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.clearInterval(timer);
      window.addEventListener = origAdd;
      for (const t of tracked) window.removeEventListener(t.type, t.wrapped);
      for (const n of injectedNodes) {
        if (n.parentNode) n.parentNode.removeChild(n);
      }
    };
  }, [scripts, inlineScripts]);

  return <div ref={rootRef} className="sils-native-root" dangerouslySetInnerHTML={{ __html: html }} />;
}
