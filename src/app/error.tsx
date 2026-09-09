'use client';

import { useEffect } from 'react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

const ERROR_COPY = {
  'zh-CN': {
    kicker: '系统状态',
    title: '页面出错了',
    desc: '渲染过程中发生错误。请刷新页面重试，或返回首页继续。',
    button: '刷新页面',
  },
  'en-US': {
    kicker: 'System state',
    title: 'Something went wrong',
    desc: 'An error occurred while rendering this page. Refresh to try again, or return home.',
    button: 'Refresh page',
  },
  'es-ES': {
    kicker: 'Estado del sistema',
    title: 'Ocurrió un error',
    desc: 'Se produjo un error al renderizar esta página. Actualiza para intentarlo de nuevo.',
    button: 'Actualizar página',
  },
};

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { language } = useUiPreferences();
  const copy = ERROR_COPY[language] ?? ERROR_COPY['en-US'];

  useEffect(() => {
    console.error('[UDS Error Boundary]', error);
  }, [error]);

  return (
    <main className="uds-error-state ss-page" style={{ minHeight: 'calc(100dvh - 64px)' }}>
      <span className="ss-kicker" style={{ color: 'var(--ss-coral)' }}>{copy.kicker}</span>
      <div className="uds-error-state__icon" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      </div>
      <h2 className="uds-error-state__title">{copy.title}</h2>
      <p className="uds-error-state__desc">{copy.desc}</p>
      <button className="ss-btn ss-btn--ink uds-btn uds-btn--primary uds-btn--lg" onClick={reset}>
        {copy.button}
      </button>
    </main>
  );
}
