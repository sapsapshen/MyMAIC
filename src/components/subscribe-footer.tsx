'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';
import { CAMPUS_CAROUSEL_2 } from '@/lib/visual-assets';

interface SubscribeFooterProps {
  locale?: 'zh-CN' | 'en-US' | 'es-ES';
}

const FOOTER_COPY: Record<string, {
  title: string;
  subtitle: string;
  signIn: string;
  browse: string;
  rights: string;
}> = {
  'zh-CN': {
    title: '订阅 MyMAIC',
    subtitle: '统一接入课堂生成、视频与账号权益。',
    signIn: '登录',
    browse: '浏览课程',
    rights: '保留所有权利。',
  },
  'en-US': {
    title: 'Subscribe to MyMAIC',
    subtitle: 'Unified access to classroom generation, video, and account benefits.',
    signIn: 'Sign in',
    browse: 'Browse courses',
    rights: 'All rights reserved.',
  },
  'es-ES': {
    title: 'Suscríbete a MyMAIC',
    subtitle: 'Acceso unificado a generación de clases, video y beneficios de cuenta.',
    signIn: 'Iniciar sesión',
    browse: 'Explorar cursos',
    rights: 'Todos los derechos reservados.',
  },
};

/**
 * Unified subscribe CTA footer.
 * Replaces the legacy link-column PlatformFooter with a dynamic image
 * banner (AmbientImageCarousel) + subscribe copy + actions.
 * Visual-only; no business logic.
 */
export function SubscribeFooter({ locale: localeProp }: SubscribeFooterProps) {
  const [locale, setLocale] = useState<'zh-CN' | 'en-US' | 'es-ES'>(localeProp ?? 'en-US');

  useEffect(() => {
    if (localeProp) {
      setLocale(localeProp);
      return;
    }
    const stored = localStorage.getItem('mymaic:ui-language');
    if (stored === 'zh-CN' || stored === 'en-US' || stored === 'es-ES') {
      setLocale(stored);
    }
  }, [localeProp]);

  const copy = FOOTER_COPY[locale] ?? FOOTER_COPY['en-US'];
  const year = new Date().getFullYear();

  return (
    <footer className="drexel-cta-banner subscribe-footer">
      <AmbientImageCarousel images={CAMPUS_CAROUSEL_2} asBackground overlay="scrim" />
      <div className="drexel-cta-banner__inner drx-reveal">
        <div className="drexel-cta-banner__copy">
          <h2 className="drexel-cta-banner__title">{copy.title}</h2>
          <p className="drexel-cta-banner__text">{copy.subtitle}</p>
          <p className="subscribe-footer__rights">
            © {year} MyMAIC. {copy.rights}
          </p>
        </div>
        <div className="drexel-cta-banner__actions">
          <Link href="/auth" className="drexel-cta-banner__btn drexel-cta-banner__btn--primary">
            {copy.signIn}
          </Link>
          <Link href="/courses" className="drexel-cta-banner__btn drexel-cta-banner__btn--ghost">
            {copy.browse}
          </Link>
        </div>
      </div>
    </footer>
  );
}
