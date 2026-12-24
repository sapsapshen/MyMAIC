'use client';
import { useEffect, useRef } from 'react';
const PROXY_PREFIX = '/learn-proxy';

interface Props {
  /** '' for the reader home, or a segment like 'courses', 'teams'. */
  pagePath: string;
}

export function SilsEmbed({ pagePath }: Props) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const src = `${PROXY_PREFIX}/${pagePath ? pagePath : ''}`;

  useEffect(() => {
    let disposed = false;

    const sync = () => {
      if (disposed) return;
      const iframe = iframeRef.current;
      if (!iframe) return;
      let win: Window | null = null;
      try { win = iframe.contentWindow; } catch { return; }
      if (!win) return;
      const doc = win.document;
      if (!doc || !doc.documentElement) return;

      // 1. Keep frame height equal to content height (footers are hidden inside the frame).
      const bodyH = doc.body ? doc.body.scrollHeight : 0;
      const h = Math.max(doc.documentElement.scrollHeight, bodyH, 480);
      if (Math.abs((parseFloat(iframe.style.height) || 0) - h) > 2) {
        iframe.style.height = `${h}px`;
      }

      // 2. Keep parent URL hash in sync with reader hash (e.g. /learn#chapter-7).
      if (!pagePath) {
        const ih = win.location.hash || '';
        if (window.location.hash !== ih && !window.location.hash.startsWith('#mm-')) {
          window.history.replaceState(null, '', '/learn' + ih);
        }
      }

      // 3. Keep fixed book sidebar below the native header and strip (GPU transform only).
      const sb = doc.querySelector('.book-sidebar') as HTMLElement | null;
      if (sb && win.getComputedStyle(sb).position === 'fixed') {
        const sub = doc.querySelector('header.app-header');
        const subH = sub ? Math.round(sub.getBoundingClientRect().height) : 0;
        sb.style.setProperty('top', `${subH + 8}px`, 'important');
        sb.style.setProperty('max-height', 'calc(100vh - 120px)', 'important');
        sb.style.setProperty('overflow-y', 'auto', 'important');
        const iframeBox = iframe.getBoundingClientRect();
        const chrome = window.document.querySelector('header.plat-chrome');
        const barBottom = chrome ? chrome.getBoundingClientRect().bottom : 68;
        const ty = Math.max(0, (barBottom + 8) - (iframeBox.top + subH + 8));
        sb.style.setProperty('transform', ty > 0 ? `translateY(${ty.toFixed(1)}px)` : 'none', 'important');
      }
    };

    const onIframeLoad = () => {
      const win = iframeRef.current?.contentWindow;
      if (win && !pagePath && window.location.hash) {
        try { win.location.hash = window.location.hash; } catch { /* ignore */ }
      }
      setTimeout(sync, 120);
    };

    const iframe = iframeRef.current;
    iframe?.addEventListener('load', onIframeLoad);
    const timer = window.setInterval(sync, 450);
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    setTimeout(sync, 200);

    return () => {
      disposed = true;
      iframe?.removeEventListener('load', onIframeLoad);
      window.clearInterval(timer);
      window.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [pagePath]);

  return (
    <iframe
      ref={iframeRef}
      src={src}
      title="超智空间 SILS"
      loading="eager"
      style={{ width: '100%', border: 0, display: 'block', background: '#f4f7f2', minHeight: 480 }}
    />
  );
}
