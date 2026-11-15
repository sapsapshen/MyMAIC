'use client';

import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

// 这是路由切换时的瞬时骨架，不是故障页。此前文案写「系统状态 / 加载中」，
// 被预渲染进 HTML 后看起来像站点坏了；现在用产品名与进行时提示。
const LOADING_COPY = {
  'zh-CN': { kicker: 'MYMAIC', title: '正在打开工作台', desc: '内容马上就好，无需刷新。' },
  'en-US': { kicker: 'MYMAIC', title: 'Opening your workspace', desc: 'Content is on its way — no need to refresh.' },
  'es-ES': { kicker: 'MYMAIC', title: 'Abriendo tu espacio de trabajo', desc: 'El contenido está en camino; no hace falta recargar.' },
};

export default function Loading() {
  const { language } = useUiPreferences();
  const copy = LOADING_COPY[language] ?? LOADING_COPY['en-US'];

  return (
    <main className="uds-loading ss-page" style={{ minHeight: 'calc(100dvh - 64px)' }} aria-busy="true">
      <span className="ss-kicker" style={{ color: 'var(--ss-coral)' }}>{copy.kicker}</span>
      <div className="uds-loading__spinner uds-loading__spinner--lg" aria-hidden="true" />
      <h2 className="uds-loading__title">{copy.title}</h2>
      <p className="uds-loading__desc">{copy.desc}</p>
    </main>
  );
}
