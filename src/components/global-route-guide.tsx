'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { getActiveGuideNodeId, getGuideCopy, shouldShowGlobalRouteGuide } from '@/lib/guide-rails';
import styles from './global-route-guide.module.css';

function getCompactNodeTitle(nodeId: string, title: string, language: 'zh-CN' | 'en-US' | 'es-ES') {
  if (language === 'zh-CN') {
    const compactTitles: Record<string, string> = {
      auth: '登录',
      brief: '目标',
      preview: '预览',
      mentor: '辅导',
      video: '视频',
      explore: '探索',
      pricing: '订阅',
      theme: '主题',
    };
    return compactTitles[nodeId] ?? title;
  }

  if (language === 'es-ES') {
    const compactTitles: Record<string, string> = {
      auth: 'Entrar',
      brief: 'Meta',
      preview: 'Preview',
      mentor: 'Mentor',
      video: 'Video',
      explore: 'Explorar',
      pricing: 'Plan',
      theme: 'Tema',
    };
    return compactTitles[nodeId] ?? title;
  }

  const compactTitles: Record<string, string> = {
    auth: 'Sign in',
    brief: 'Goal',
    preview: 'Preview',
    mentor: 'Mentor',
    video: 'Video',
    explore: 'Explore',
    pricing: 'Pricing',
    theme: 'Theme',
  };
  return compactTitles[nodeId] ?? title;
}

export function GlobalRouteGuide() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isReady, language } = useUiPreferences();

  const activeNodeId = useMemo(
    () => getActiveGuideNodeId(pathname, searchParams.get('focus'), searchParams.get('redirect')),
    [pathname, searchParams],
  );

  const copy = useMemo(() => getGuideCopy(language), [language]);
  const guideNodes = useMemo(
    () => [...copy.rails.core.nodes, ...copy.rails.branch.nodes],
    [copy],
  );

  if (!isReady || !shouldShowGlobalRouteGuide(pathname)) {
    return null;
  }

  return (
    <div className={`${styles.shell} global-route-guide-shell`}>
      <section className={styles.board} aria-label={copy.boardTitle}>
        <div className={styles.rails}>
          <div className={styles.rail}>
            {guideNodes.map((node) => {
              const isActive = node.id === activeNodeId;
              return (
                <Link
                  key={node.id}
                  href={node.href}
                  className={`${styles.node}${isActive ? ` ${styles.nodeActive}` : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {node.index} {getCompactNodeTitle(node.id, node.title, language)}
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
