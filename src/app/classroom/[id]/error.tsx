'use client';

import { useEffect } from 'react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

const ERROR_COPY = {
  'zh-CN': {
    eyebrow: '课堂渲染失败',
    title: '无法加载课堂内容',
    desc: '请把下面的错误信息截图发给我，我能据此进一步定位根因。',
    button: '重新加载',
  },
  'en-US': {
    eyebrow: 'Classroom Error',
    title: 'Unable to Load Classroom',
    desc: 'Screenshot the error details below so we can trace the root cause.',
    button: 'Reload',
  },
  'es-ES': {
    eyebrow: 'Error de Aula',
    title: 'No se Pudo Cargar el Aula',
    desc: 'Captura los detalles del error abajo para rastrear la causa.',
    button: 'Recargar',
  },
};

interface ClassroomErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ClassroomError({ error, reset }: ClassroomErrorProps) {
  const { language } = useUiPreferences();
  const copy = ERROR_COPY[language] ?? ERROR_COPY['en-US'];

  useEffect(() => {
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
    <main className="uds-error-state" style={{ minHeight: 'calc(100dvh - 64px)' }}>
      <span className="uds-eyebrow">{copy.eyebrow}</span>
      <h1 className="uds-error-state__title">{copy.title}</h1>
      <p className="uds-error-state__desc">{copy.desc}</p>
      <pre
        style={{
          margin: 0,
          padding: 16,
          background: '#f5f5f7',
          border: '1px solid #e8e8ed',
          borderRadius: 12,
          fontSize: 12,
          lineHeight: 1.5,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          maxHeight: 240,
          overflow: 'auto',
          maxWidth: 'min(640px, 100%)',
          textAlign: 'left',
          color: '#1d1d1f',
        }}
      >
{`message: ${error?.message || 'unknown'}
digest: ${error?.digest || '(none)'}
stack: ${(error?.stack || '').split('\n').slice(0, 8).join('\n')}`}
      </pre>
      <button type="button" onClick={() => reset()} className="uds-btn uds-btn--primary uds-btn--lg">
        {copy.button}
      </button>
    </main>
  );
}
