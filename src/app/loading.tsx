'use client';

import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

const LOADING_COPY = {
  'zh-CN': { title: '加载中', desc: '正在准备内容，请稍候…' },
  'en-US': { title: 'Loading', desc: 'Preparing content, please wait…' },
  'es-ES': { title: 'Cargando', desc: 'Preparando contenido, espera…' },
};

export default function Loading() {
  const { language } = useUiPreferences();
  const copy = LOADING_COPY[language] ?? LOADING_COPY['en-US'];

  return (
    <main className="uds-loading" style={{ minHeight: 'calc(100dvh - 64px)' }}>
      <div className="uds-loading__spinner uds-loading__spinner--lg" aria-hidden="true" />
      <h2 className="uds-loading__title">{copy.title}</h2>
      <p className="uds-loading__desc">{copy.desc}</p>
    </main>
  );
}
