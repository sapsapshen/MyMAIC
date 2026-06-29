'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { getGuideCopy } from '@/lib/guide-rails';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';
import { ShinyText } from '@/components/rb-effects';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { CAMPUS_CAROUSEL } from '@/lib/visual-assets';
import styles from './guide.module.css';

export default function GuidePage() {
  const { isReady, language } = useUiPreferences();
  const copy = useMemo(() => getGuideCopy(language), [language]);

  if (!isReady) {
    return <main className={styles.guidePage} aria-hidden="true" />;
  }

  return (
    <>
    <main className={styles.guidePage}>
      <section className="drexel-page-hero drexel-page-hero--image">
        <AmbientImageCarousel images={CAMPUS_CAROUSEL} asBackground overlay="scrim" />
        <div className="drexel-page-hero__inner drx-reveal">
          <h1 className="drexel-page-hero__title"><ShinyText>{copy.eyebrow}</ShinyText></h1>
          <p className="drexel-page-hero__subtitle">{copy.boardBody}</p>
        </div>
      </section>

      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <h1 className={styles.heroTitle}>{copy.eyebrow}</h1>
        </div>
        <div className={styles.legend}>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ ['--legend-color' as string]: '#7a4dd8' }} />
            {copy.legendCore}
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ ['--legend-color' as string]: '#0b7a84' }} />
            {copy.legendBranch}
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ ['--legend-color' as string]: '#c56f32' }} />
            {copy.legendHover}
          </span>
        </div>
      </section>

      <section className={styles.board} aria-label={copy.boardTitle}>
        <div className={styles.boardHeader}>
          <div className={styles.boardLead}>
            <p className={styles.eyebrow}>{copy.boardTitle}</p>
            <h2 className={styles.boardTitle}>{copy.rails.core.label}</h2>
            <p className={styles.boardBody}>{copy.boardBody}</p>
          </div>
          <p className={styles.boardHint}>{copy.hoverHint}</p>
        </div>

        <div className={styles.railBlock}>
          <div className={styles.railMeta}>
            <span className={styles.railLabel}>{copy.rails.core.label}</span>
            <span className={styles.railSubtitle}>{copy.rails.core.subtitle}</span>
          </div>
          <div className={`${styles.mainRail} drx-stagger`}>
            {copy.rails.core.nodes.map((node) => (
              <Link
                key={node.id}
                href={node.href}
                className={`${styles.node} ${styles.coreNode}`}
                style={{ ['--node-accent' as string]: node.accent, ['--node-glow' as string]: node.glow }}
              >
                <div className={styles.nodeTop}>
                  <span className={styles.nodeIndex}>{node.index}</span>
                  <span className={styles.nodeTag}>{node.tag}</span>
                </div>
                <h3 className={styles.nodeTitle}>{node.title}</h3>
                <span className={styles.nodeArrow} aria-hidden="true" />
                <div className={styles.nodeDetail}>
                  <p className={styles.nodeDetailLabel}>{copy.detailLabel}</p>
                  <p className={styles.nodeDetailText}>{node.detail}</p>
                  <p className={styles.nodeMeta}><strong>{copy.jumpLabel}</strong> {node.destination}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className={styles.railBlock}>
          <div className={styles.railMeta}>
            <span className={styles.railLabel}>{copy.rails.branch.label}</span>
            <span className={styles.railSubtitle}>{copy.rails.branch.subtitle}</span>
          </div>
          <div className={`${styles.branchRail} drx-stagger`}>
            {copy.rails.branch.nodes.map((node) => (
              <Link
                key={node.id}
                href={node.href}
                className={`${styles.node} ${styles.branchNode}`}
                style={{ ['--node-accent' as string]: node.accent, ['--node-glow' as string]: node.glow }}
              >
                <div className={styles.nodeTop}>
                  <span className={styles.nodeIndex}>{node.index}</span>
                  <span className={styles.nodeTag}>{node.tag}</span>
                </div>
                <h3 className={styles.nodeTitle}>{node.title}</h3>
                <span className={styles.nodeArrow} aria-hidden="true" />
                <div className={styles.nodeDetail}>
                  <p className={styles.nodeDetailLabel}>{copy.detailLabel}</p>
                  <p className={styles.nodeDetailText}>{node.detail}</p>
                  <p className={styles.nodeMeta}><strong>{copy.jumpLabel}</strong> {node.destination}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
    <SubscribeFooter locale={language} />
    </>
  );
}
