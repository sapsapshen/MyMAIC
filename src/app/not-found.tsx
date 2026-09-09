'use client';

import Link from 'next/link';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { Home, Compass, ArrowRight } from 'lucide-react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

const NOT_FOUND_COPY = {
  'zh-CN': {
    kicker: '系统状态',
    title: '页面未找到',
    desc: '你访问的页面可能已被移动或从未存在。返回首页继续创建课堂，或去探索页寻找议题。',
    ctaHome: '返回首页',
    ctaExplore: '探索平台',
    hint: '如果你认为这是一个错误，请刷新或联系支持。',
  },
  'en-US': {
    kicker: 'System state',
    title: 'Page not found',
    desc: 'This page may have moved or never existed. Return home to create a classroom, or explore topics.',
    ctaHome: 'Back to home',
    ctaExplore: 'Explore platform',
    hint: 'If you believe this is an error, refresh or contact support.',
  },
  'es-ES': {
    kicker: 'Estado del sistema',
    title: 'Página no encontrada',
    desc: 'Esta página puede haberse movido o nunca existir. Vuelve al inicio o explora temas.',
    ctaHome: 'Volver al inicio',
    ctaExplore: 'Explorar plataforma',
    hint: 'Si crees que es un error, recarga o contacta soporte.',
  },
};

export default function NotFound() {
  const { language } = useUiPreferences();
  const copy = NOT_FOUND_COPY[language] ?? NOT_FOUND_COPY['en-US'];

  return (
    <>
      <main className="uds-not-found ss-page" style={{ minHeight: 'calc(100dvh - 64px)' }}>
        <span className="ss-kicker" style={{ color: 'var(--ss-coral)' }}>{copy.kicker}</span>
        <p className="uds-not-found__code" aria-hidden="true">404</p>
        <h1 className="uds-not-found__title">{copy.title}</h1>
        <p className="uds-not-found__desc">{copy.desc}</p>
        <div className="uds-not-found__actions ss-actions" style={{ justifyContent: 'center' }}>
          <Link href="/" className="ss-btn ss-btn--ink uds-btn uds-btn--primary uds-btn--lg uds-btn--inline">
            <Home size={18} aria-hidden="true" />
            {copy.ctaHome}
          </Link>
          <Link href="/explore" className="ss-btn ss-btn--ghost uds-btn uds-btn--ghost uds-btn--lg uds-btn--inline">
            <Compass size={18} aria-hidden="true" />
            {copy.ctaExplore}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <p className="uds-not-found__hint">{copy.hint}</p>
      </main>
      <SubscribeFooter locale={language} />
    </>
  );
}
