'use client';

import Link from 'next/link';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { SILS_SITE_URL } from '@/lib/site';

interface SubscribeFooterProps {
  locale?: 'zh-CN' | 'en-US' | 'es-ES';
}

const FOOTER_COPY: Record<string, {
  title: string;
  subtitle: string;
  cta: string;
  rights: string;
  privacy: string;
  terms: string;
  companion: string;
}> = {
  'zh-CN': {
    title: '订阅 MyMAIC',
    subtitle: '课堂生成、视频渲染与账号权益，按月方案开通。',
    cta: '查看方案',
    rights: '保留所有权利。',
    privacy: '隐私政策',
    terms: '服务协议',
    companion: '配套教材 · 超智空间 SILS',
  },
  'en-US': {
    title: 'Subscribe to MyMAIC',
    subtitle: 'Classroom generation, video rendering, and account benefits on a monthly plan.',
    cta: 'See plans',
    rights: 'All rights reserved.',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    companion: 'Companion book · SILS',
  },
  'es-ES': {
    title: 'Suscríbete a MyMAIC',
    subtitle: 'Generación de clases, video y beneficios de cuenta con un plan mensual.',
    cta: 'Ver planes',
    rights: 'Todos los derechos reservados.',
    privacy: 'Privacidad',
    terms: 'Términos',
    companion: 'Libro complementario · SILS',
  },
};

export function SubscribeFooter({ locale: localeProp }: SubscribeFooterProps) {
  const { language } = useUiPreferences();
  const locale = localeProp ?? language;
  const copy = FOOTER_COPY[locale] ?? FOOTER_COPY['en-US'];
  const year = new Date().getFullYear();

  return (
    <footer className="subscribe-footer">
      <div className="subscribe-footer__inner">
        <div className="subscribe-footer__copy">
          <h2 className="subscribe-footer__title">{copy.title}</h2>
          <p className="subscribe-footer__text">{copy.subtitle}</p>
        </div>
        <Link href="/pricing" className="subscribe-footer__cta">
          {copy.cta}
        </Link>
      </div>
      <p className="subscribe-footer__rights">
        © {year} MyMAIC. {copy.rights}
        <span className="subscribe-footer__legal">
          <Link href="/privacy">{copy.privacy}</Link>
          <span aria-hidden="true">·</span>
          <Link href="/terms">{copy.terms}</Link>
          <span aria-hidden="true">·</span>
          <a href={SILS_SITE_URL} target="_blank" rel="noopener noreferrer">{copy.companion}</a>
        </span>
      </p>
    </footer>
  );
}
