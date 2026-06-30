'use client';

import { useEffect } from 'react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

const ERROR_COPY = {
  'zh-CN': {
    title: '页面出错了',
    desc: '渲染过程中发生错误。请刷新页面重试。',
    button: '刷新页面',
  },
  'en-US': {
    title: 'Something Went Wrong',
    desc: 'An error occurred while rendering this page. Please refresh to try again.',
    button: 'Refresh Page',
  },
  'es-ES': {
    title: 'Ocurrio un Error',
    desc: 'Se produjo un error al renderizar esta pagina. Actualiza para intentarlo de nuevo.',
    button: 'Actualizar Pagina',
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
    <main className="uds-error-state" style={{ minHeight: 'calc(100dvh - 64px)' }}>
      <div className="uds-error-state__icon" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      </div>
      <h2 className="uds-error-state__title">{copy.title}</h2>
      <p className="uds-error-state__desc">{copy.desc}</p>
      <button className="uds-btn uds-btn--primary uds-btn--lg" onClick={reset}>
        {copy.button}
      </button>
    </main>
  );
}
