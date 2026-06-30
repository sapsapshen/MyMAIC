'use client';

import Link from 'next/link';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { Home, Compass, ArrowRight } from 'lucide-react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';

const NOT_FOUND_COPY = {
  'zh-CN': {
    title: '页面未找到',
    desc: '你访问的页面可能已被移动或从未存在。请返回首页或继续探索。',
    ctaHome: '返回首页',
    ctaExplore: '探索平台',
    hint: '如果你认为这是一个错误，请刷新或联系支持团队。',
  },
  'en-US': {
    title: 'Page Not Found',
    desc: 'The page you are looking for may have been moved or never existed. Return home or keep exploring.',
    ctaHome: 'Back to Home',
    ctaExplore: 'Explore Platform',
    hint: 'If you believe this is an error, try refreshing or contact support.',
  },
  'es-ES': {
    title: 'Pagina No Encontrada',
    desc: 'La pagina que buscas puede haber sido movida o nunca existio. Vuelve al inicio o sigue explorando.',
    ctaHome: 'Volver al Inicio',
    ctaExplore: 'Explorar Plataforma',
    hint: 'Si crees que es un error, intenta recargar o contacta soporte.',
  },
};

export default function NotFound() {
  const { language } = useUiPreferences();
  const copy = NOT_FOUND_COPY[language] ?? NOT_FOUND_COPY['en-US'];

  return (
    <>
      <main className="uds-not-found" style={{ minHeight: 'calc(100dvh - 64px)' }}>
        <p className="uds-not-found__code" aria-hidden="true">404</p>
        <h1 className="uds-not-found__title">{copy.title}</h1>
        <p className="uds-not-found__desc">{copy.desc}</p>
        <div className="uds-not-found__actions">
          <Link href="/" className="uds-btn uds-btn--primary uds-btn--lg uds-btn--inline">
            <Home size={18} aria-hidden="true" />
            {copy.ctaHome}
          </Link>
          <Link href="/explore" className="uds-btn uds-btn--ghost uds-btn--lg uds-btn--inline">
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
