'use client';

/**
 * LegalPage — 隐私政策 / 服务协议共用渲染器。
 *
 * 这两页是站点合规的入口（ICP / 采购审核 / 支付渠道申请都会看它们），
 * 必须免登录可读、跟随界面语言、并且页脚可回跳。
 */

import Link from 'next/link';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { LEGAL_DOCS, type LegalDoc } from '@/lib/legal/copy';
import { SubscribeFooter } from '@/components/subscribe-footer';
import styles from './legal-page.module.css';

// The copy uses **bold** for the clauses that carry legal weight. Rendering it
// as plain text left the asterisks on screen in every legal page.
function renderInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => (
    part.startsWith('**') && part.endsWith('**') && part.length > 4
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : part
  ));
}

export function LegalPage({ doc }: { doc: 'privacy' | 'terms' }) {
  const { isReady, language } = useUiPreferences();

  if (!isReady) {
    return <main className="uds-page-skeleton" aria-busy="true" aria-label="Loading" />;
  }

  const content: LegalDoc = LEGAL_DOCS[doc][language] ?? LEGAL_DOCS[doc]['en-US'];

  return (
    <>
      <main className={styles.legalFrame}>
        <article className={styles.legalPaper}>
          <header className={styles.legalHeader}>
            <span className={styles.legalKicker}>{content.kicker} / MyMAIC</span>
            <h1 className={styles.legalTitle}>{content.title}</h1>
            <p className={styles.legalUpdated}>{content.updated}</p>
            <p className={styles.legalIntro}>{content.intro}</p>
          </header>

          <nav className={styles.legalToc} aria-label={content.title}>
            <ol>
              {content.sections.map((section, index) => (
                <li key={section.heading}>
                  <a href={`#legal-${index}`}>{`${index + 1}. ${section.heading}`}</a>
                </li>
              ))}
            </ol>
          </nav>

          {content.sections.map((section, index) => (
            <section key={section.heading} id={`legal-${index}`} className={styles.legalBlock}>
              <h2 className={styles.legalBlockTitle}>{section.heading}</h2>
              {section.body.map((paragraph) => (
                <p key={paragraph} className={styles.legalText}>
                  {renderInline(paragraph)}
                </p>
              ))}
            </section>
          ))}

          <p className={styles.legalContact}>{content.contact}</p>

          <p className={styles.legalLinks}>
            <Link href="/privacy">{doc === 'privacy' ? content.title : '隐私政策 / Privacy'}</Link>
            <span aria-hidden="true">·</span>
            <Link href="/terms">{doc === 'terms' ? content.title : '服务协议 / Terms'}</Link>
            <span aria-hidden="true">·</span>
            <Link href="/pricing">Pricing</Link>
          </p>
        </article>
      </main>
      <SubscribeFooter locale={language} />
    </>
  );
}
