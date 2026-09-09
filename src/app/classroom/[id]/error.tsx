'use client';

import { useEffect } from 'react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

const ERROR_COPY = {
  'zh-CN': {
    eyebrow: '课堂状态',
    title: '无法加载课堂内容',
    desc: '课堂渲染时出现问题。请重新加载重试，或返回首页继续。',
    button: '重新加载',
  },
  'en-US': {
    eyebrow: 'Classroom status',
    title: 'Unable to Load Classroom',
    desc: 'Something went wrong while rendering this classroom. Reload to try again, or return home.',
    button: 'Reload',
  },
  'es-ES': {
    eyebrow: 'Estado del aula',
    title: 'No se Pudo Cargar el Aula',
    desc: 'Ocurrió un error al renderizar esta aula. Recarga para intentarlo de nuevo o vuelve al inicio.',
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
      <button type="button" onClick={() => reset()} className="uds-btn uds-btn--primary uds-btn--lg">
        {copy.button}
      </button>
    </main>
  );
}
