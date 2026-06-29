'use client';

import { useEffect } from 'react';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';

interface ClassroomErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

const ERROR_CAROUSEL = [
  { src: '/images/campus/images.jpg', alt: '' },
  { src: '/images/campus/20161004_campus_3773.jpg', alt: '' },
  { src: '/images/campus/Mansueto Reading Room.jpg', alt: '' },
];

export default function ClassroomError({ error, reset }: ClassroomErrorProps) {
  useEffect(() => {
    // Surface the actual error to the dev console and to the network so
    // the next reproduction attempt leaves a trail that does not depend
    // on a local debug server.
    // eslint-disable-next-line no-console
    console.error('[ClassroomPage] crashed:', error);
    try {
      fetch('/api/classroom-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: error?.message || String(error || 'unknown'),
          stack: error?.stack || null,
          digest: error?.digest || null,
          url: typeof window !== 'undefined' ? window.location.href : null,
        }),
      }).catch(() => undefined);
    } catch {
      // best-effort logging only
    }
  }, [error]);

  return (
    <main className="classroom-page classroom-page--runtime">
      <section className="drexel-empty drexel-empty--visual" style={{ minHeight: '80dvh', position: 'relative', isolation: 'isolate', overflow: 'hidden' }}>
        <AmbientImageCarousel images={ERROR_CAROUSEL} asBackground overlay="scrim" />
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 0, background: 'linear-gradient(180deg, rgba(5,29,58,0.55) 0%, rgba(5,29,58,0.78) 100%)' }} />
        <div style={{ position: 'relative', zIndex: 1, maxWidth: '760px', margin: '0 auto' }} className="drx-reveal">
        <span className="drexel-empty__eyebrow">课堂渲染失败</span>
        <h1 className="drexel-empty__title">无法加载课堂内容</h1>
        <p className="drexel-empty__text">请把下面的错误信息截图发给我，我能据此进一步定位根因。</p>
        <pre
          style={{
            marginTop: 8,
            padding: 16,
            background: 'rgba(7,41,77,0.04)',
            border: '1px solid var(--drexel-line, rgba(17,17,17,0.10))',
            borderRadius: 8,
            fontSize: 12,
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            maxHeight: 240,
            overflow: 'auto',
            maxWidth: '100%',
            textAlign: 'left',
            color: '#333',
          }}
        >
{`message: ${error?.message || 'unknown'}
digest: ${error?.digest || '(none)'}
stack: ${(error?.stack || '').split('\n').slice(0, 8).join('\n')}`}
        </pre>
        <button
          type="button"
          onClick={() => reset()}
          className="drexel-empty__cta"
          style={{ marginTop: 8, border: 'none' }}
        >
          重新加载
        </button>
        </div>
      </section>
    </main>
  );
}
