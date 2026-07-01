'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { getGuideCopy } from '@/lib/guide-rails';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';
import { SubscribeFooter } from '@/components/subscribe-footer';
import {
  LogIn,
  Target,
  Eye,
  MessageSquare,
  Compass,
  CreditCard,
  Palette,
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import styles from './guide.module.css';

/* Map node ids to lucide icons */
const NODE_ICONS: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  auth: LogIn,
  brief: Target,
  preview: Eye,
  mentor: MessageSquare,
  explore: Compass,
  pricing: CreditCard,
  theme: Palette,
};

const GUIDE_HERO_CAROUSEL = [
  { src: '/images/home-slides/presentation-workspace.jpg', alt: 'Teaching workspace' },
  { src: '/images/home-slides/agent-collaboration.jpg', alt: 'Collaborative lesson planning' },
  { src: '/images/home-slides/interactive-classroom.jpg', alt: 'Interactive classroom flow' },
];

export default function GuidePage() {
  const { isReady, language } = useUiPreferences();
  const copy = useMemo(() => getGuideCopy(language), [language]);

  if (!isReady) {
    return <main className="uds-page-skeleton" aria-busy="true" aria-label="Loading" />;
  }

  const coreNodes = copy.rails.core.nodes;
  const branchNodes = copy.rails.branch.nodes;
  const firstCoreNode = coreNodes[0];
  const ctaNode = firstCoreNode;

  return (
    <>
      <main className={styles.guidePage}>
        {/* ─── A. HERO ─── */}
        <section className={styles.hero} data-guide-dark>
          <AmbientImageCarousel images={GUIDE_HERO_CAROUSEL} asBackground overlay="scrim" />
          <div className={styles.heroOverlay} aria-hidden="true" />
          <div className={styles.heroInner}>
            <div className={styles.heroPanel}>
              <span className={styles.heroBadge}>
                <Sparkles size={14} strokeWidth={2.2} />
                {copy.eyebrow}
              </span>
              <h1 className={styles.heroTitle}>{copy.boardTitle}</h1>
              <p className={styles.heroSubtitle}>{copy.boardBody}</p>
              <div className={styles.heroActions}>
                <Link
                  href={ctaNode?.href ?? '/practice'}
                  className={styles.heroCtaPrimary}
                >
                  {copy.legendCore}
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
                <a href={`#${styles.coreSection}`} className={styles.heroCtaGhost}>
                  {copy.legendBranch}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ─── B. QUICK ENTRY CARDS ─── */}
        <section className={styles.quickSection} aria-label={copy.boardTitle}>
          <div className={styles.quickInner}>
            <span className={styles.sectionEyebrow}>{copy.boardTitle}</span>
            <h2 className={styles.sectionTitle}>{copy.rails.core.label}</h2>
            <p className={styles.sectionLede}>{copy.boardBody}</p>
            <div className={styles.quickGrid}>
              {[...coreNodes, ...branchNodes].map((node) => {
                const Icon = NODE_ICONS[node.id] ?? Sparkles;
                return (
                  <Link
                    key={node.id}
                    href={node.href}
                    className={styles.quickCard}
                    style={{ ['--node-accent' as string]: node.accent }}
                  >
                    <div className={styles.quickCardIcon} aria-hidden="true">
                      <Icon size={22} strokeWidth={1.9} />
                    </div>
                    <span className={styles.quickCardIndex}>{node.index}</span>
                    <h3 className={styles.quickCardTitle}>{node.title}</h3>
                    <p className={styles.quickCardDesc}>{node.detail}</p>
                    <span className={styles.quickCardArrow}>
                      <ArrowUpRight size={16} />
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* ─── C. CORE RAIL — STEP-BY-STEP ─── */}
        <section
          id={styles.coreSection}
          className={styles.coreSection}
          aria-label={copy.rails.core.label}
        >
          <div className={styles.coreInner}>
            <div className={styles.coreHeader}>
              <span className={styles.sectionEyebrow}>{copy.rails.core.label}</span>
              <h2 className={styles.sectionTitle}>{copy.rails.core.subtitle}</h2>
              <p className={styles.sectionLede}>{copy.hoverHint}</p>
            </div>

            <div className={styles.timeline}>
              {coreNodes.map((node, i) => {
                const Icon = NODE_ICONS[node.id] ?? Sparkles;
                return (
                  <Link
                    key={node.id}
                    href={node.href}
                    className={styles.timelineItem}
                    style={{ ['--node-accent' as string]: node.accent, ['--node-glow' as string]: node.glow }}
                  >
                    <div className={styles.timelineMarker}>
                      <div className={styles.timelineDot}>
                        <span className={styles.timelineNum}>{node.index}</span>
                      </div>
                      {i < coreNodes.length - 1 && <div className={styles.timelineLine} />}
                    </div>
                    <div className={styles.timelineCard}>
                      <div className={styles.timelineCardTop}>
                        <div className={styles.timelineIcon} aria-hidden="true">
                          <Icon size={20} strokeWidth={1.9} />
                        </div>
                        <span className={styles.timelineTag}>{node.tag}</span>
                      </div>
                      <h3 className={styles.timelineTitle}>{node.title}</h3>
                      <p className={styles.timelineDetail}>{node.detail}</p>
                      <div className={styles.timelineMeta}>
                        <span className={styles.timelineMetaLabel}>{copy.jumpLabel}</span>
                        <span className={styles.timelineMetaValue}>{node.destination}</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* ─── D. BRANCH RAIL — FEATURED CARDS ─── */}
        <section className={styles.branchSection} aria-label={copy.rails.branch.label}>
          <div className={styles.branchInner}>
            <div className={styles.branchHeader}>
              <span className={styles.sectionEyebrow}>{copy.rails.branch.label}</span>
              <h2 className={styles.sectionTitle}>{copy.rails.branch.subtitle}</h2>
            </div>

            <div className={styles.branchGrid}>
              {branchNodes.map((node) => {
                const Icon = NODE_ICONS[node.id] ?? Sparkles;
                return (
                  <Link
                    key={node.id}
                    href={node.href}
                    className={styles.branchCard}
                    style={{ ['--node-accent' as string]: node.accent, ['--node-glow' as string]: node.glow }}
                  >
                    <div className={styles.branchCardHeader}>
                      <div className={styles.branchCardIcon} aria-hidden="true">
                        <Icon size={22} strokeWidth={1.9} />
                      </div>
                      <span className={styles.branchCardTag}>{node.tag}</span>
                    </div>
                    <h3 className={styles.branchCardTitle}>{node.title}</h3>
                    <p className={styles.branchCardDesc}>{node.detail}</p>
                    <div className={styles.branchCardFooter}>
                      <span className={styles.branchCardLabel}>{copy.jumpLabel}</span>
                      <span className={styles.branchCardDest}>{node.destination}</span>
                      <ChevronRight size={15} className={styles.branchCardChevron} />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* ─── E. BOTTOM CTA ─── */}
        <section className={styles.ctaSection} data-guide-dark aria-label={copy.eyebrow}>
          <div className={styles.ctaInner}>
            <span className={styles.ctaEyebrow}>{copy.eyebrow}</span>
            <h2 className={styles.ctaTitle}>{copy.boardBody}</h2>
            <p className={styles.ctaHint}>{copy.hoverHint}</p>
            <div className={styles.ctaActions}>
              <Link
                href={ctaNode?.href ?? '/practice'}
                className={styles.ctaPrimary}
              >
                {copy.legendCore}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SubscribeFooter locale={language} />
    </>
  );
}
