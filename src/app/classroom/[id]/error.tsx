'use client';

import { useEffect } from 'react';

interface ClassroomErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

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
      <section className="preview-card preview-card--empty">
        <p className="eyebrow">课堂渲染失败</p>
        <h1>无法加载课堂内容</h1>
        <p>请把下面的错误信息截图发给我，我能据此进一步定位根因。</p>
        <pre
          style={{
            marginTop: 16,
            padding: 12,
            background: 'rgba(15,23,42,0.06)',
            borderRadius: 8,
            fontSize: 12,
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            maxHeight: 240,
            overflow: 'auto',
          }}
        >
{`message: ${error?.message || 'unknown'}
digest: ${error?.digest || '(none)'}
stack: ${(error?.stack || '').split('\n').slice(0, 8).join('\n')}`}
        </pre>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            marginTop: 16,
            padding: '8px 16px',
            borderRadius: 8,
            border: 'none',
            background: '#f97316',
            color: 'white',
            cursor: 'pointer',
          }}
        >
          重新加载
        </button>
      </section>
    </main>
  );
}
