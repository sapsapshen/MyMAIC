'use client';

/**
 * StudyCompanionDock — 学习伴侣虚拟角色，常驻所有页面右下角。
 *
 * 挂载点：`src/app/layout.tsx`（ThemeProvider 内），因此覆盖全站，
 * 包括自己渲染 chrome 的 `/`、`/practice`、`/dashboard`。
 *
 * 行为：
 *   - 默认折叠为头像；有新提示时显示气泡
 *   - 可拖拽（位置持久化到 localStorage），边界钳制在视口内
 *   - 展开为抽屉（CompanionPanel）
 *   - 尊重 prefers-reduced-motion
 */

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { useCompanion } from '@/lib/hooks/use-companion';
import { companionCopy } from '@/lib/companion/copy';
import { COMPANION_OPEN_EVENT, type CompanionOpenDetail } from '@/lib/companion/events';
import { GuidedLearningPanel } from '@/components/learning-path/guided-learning-panel';
import { CompanionAvatarSvg } from './companion-avatar-svg';
import { CompanionPanel } from './companion-panel';
import styles from './companion.module.css';

const POSITION_KEY = 'mymaic:companion-position';
const MARGIN = 16;
const AVATAR_SIZE = 56;
const PANEL_WIDTH = 320;
const PANEL_HEIGHT = 420;
const GUIDE_WIDTH = 420;
const GUIDE_HEIGHT = 560;

type CompanionView = 'none' | 'panel' | 'guide';

interface StoredPosition {
  x: number;
  y: number;
}

function readPosition(): StoredPosition {
  if (typeof window === 'undefined') return { x: 0, y: 0 };
  try {
    const raw = window.localStorage.getItem(POSITION_KEY);
    if (!raw) return { x: 0, y: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredPosition>;
    return {
      x: typeof parsed.x === 'number' ? parsed.x : 0,
      y: typeof parsed.y === 'number' ? parsed.y : 0,
    };
  } catch {
    return { x: 0, y: 0 };
  }
}

export function StudyCompanionDock() {
  const router = useRouter();
  const { language } = useUiPreferences();
  const copy = useMemo(() => companionCopy(language), [language]);

  const {
    state,
    logs,
    evolution,
    connected,
    authenticated,
    loading,
    muted,
    setMuted,
    refreshLogs,
    requestNudge,
  } = useCompanion(language);

  const [view, setView] = useState<CompanionView>('none');
  const open = view !== 'none';
  const [offset, setOffset] = useState<StoredPosition>({ x: 0, y: 0 });
  const [dragEnabled, setDragEnabled] = useState(true);
  const draggingRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOffset(readPosition());
    if (typeof window !== 'undefined' && window.matchMedia) {
      setDragEnabled(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
  }, []);

  // 其它页面（如 /tutor 迁移提示卡、/dashboard 活动流）可请求打开。
  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<CompanionOpenDetail>).detail;
      setView(detail?.view === 'panel' ? 'panel' : 'guide');
    };
    window.addEventListener(COMPANION_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(COMPANION_OPEN_EVENT, onOpen);
  }, []);

  const persist = useCallback((next: StoredPosition) => {
    try {
      window.localStorage.setItem(POSITION_KEY, JSON.stringify(next));
    } catch {
      // 忽略
    }
  }, []);

  // 视口尺寸：SSR 期间没有 window，用保守默认值；拖拽时再按真实视口钳制。
  const viewportWidth = typeof window === 'undefined' ? 1280 : window.innerWidth;
  const viewportHeight = typeof window === 'undefined' ? 800 : window.innerHeight;
  const size = open
    ? {
        w: Math.min(view === 'guide' ? GUIDE_WIDTH : PANEL_WIDTH, viewportWidth - 2 * MARGIN),
        h: Math.min(view === 'guide' ? GUIDE_HEIGHT : PANEL_HEIGHT, viewportHeight - 2 * MARGIN),
      }
    : { w: AVATAR_SIZE, h: AVATAR_SIZE };

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragEnabled) return;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // 合成事件下可能不可用，onPointerMove 仍可兜底
      }
      draggingRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        baseX: offset.x,
        baseY: offset.y,
      };
    },
    [dragEnabled, offset.x, offset.y],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = draggingRef.current;
      if (!drag || typeof window === 'undefined') return;
      const rawX = drag.baseX + (event.clientX - drag.startX);
      const rawY = drag.baseY + (event.clientY - drag.startY);
      // 元素锚定 right/bottom，故 x 只能左移（负），y 只能上移（负）
      const minX = -(window.innerWidth - size.w - 2 * MARGIN);
      const minY = -(window.innerHeight - size.h - 2 * MARGIN);
      setOffset({
        x: Math.max(minX, Math.min(0, rawX)),
        y: Math.max(minY, Math.min(0, rawY)),
      });
    },
    [size.h, size.w],
  );

  const endDrag = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (draggingRef.current) persist(offset);
      draggingRef.current = null;
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // 见 onPointerDown
      }
    },
    [offset, persist],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setView('none');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleAction = useCallback(
    (kind: 'practice' | 'review' | 'rest' | 'explore') => {
      if (kind === 'rest') {
        setView('none');
        return;
      }
      setView('none');
      router.push('/practice');
    },
    [router],
  );

  const engagement = state?.engagement ?? 'offline';
  const bubbleText = state?.nudge?.text ?? null;
  const showBubble = !open && !muted && authenticated && Boolean(bubbleText);

  return (
    <div
      ref={dockRef}
      className={styles.dock}
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      data-open={open}
    >
      {view === 'panel' ? (
        <CompanionPanel
          copy={copy}
          state={state}
          logs={logs}
          evolution={evolution}
          connected={connected}
          authenticated={authenticated}
          muted={muted}
          onToggleMute={() => setMuted(!muted)}
          onRefreshLogs={refreshLogs}
          onRequestNudge={() => void requestNudge()}
          onClose={() => setView('none')}
          onOpenGuide={() => setView('guide')}
          onAction={handleAction}
        />
      ) : null}

      {view === 'guide' ? (
        <div className={styles.guideSheet} role="dialog" aria-label={copy.expand}>
          <header className={styles.guideHeader}>
            <strong className={styles.drawerTitle}>
              {language === 'en-US' ? 'Guided learning' : language === 'es-ES' ? 'Aprendizaje guiado' : '导学'}
            </strong>
            <div className={styles.drawerActions}>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => setView('panel')}
                title={copy.statusTitle}
              >
                ◱
              </button>
              <button type="button" className={styles.iconButton} onClick={() => setView('none')} title={copy.close}>
                ✕
              </button>
            </div>
          </header>
          {/*
            Study-Mate 的功能面在这里承载：路线图 / 分层练习 / 错题账本。
            它是常驻角色的一个视图，而不是一个需要主动访问的页面。
          */}
          <div className={styles.guideBody}>
            <GuidedLearningPanel />
          </div>
        </div>
      ) : null}

      {showBubble ? (
        <div className={styles.bubble} role="status" aria-live="polite">
          <span className={styles.bubbleText}>{bubbleText}</span>
          <button type="button" className={styles.bubbleClose} onClick={() => setMuted(true)} title={copy.mute}>
            ✕
          </button>
        </div>
      ) : null}

      <div
        className={styles.orb}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        style={{ touchAction: 'none', cursor: draggingRef.current ? 'grabbing' : 'grab' }}
      >
        <button
          type="button"
          className={styles.orbButton}
          onClick={() => setView((v) => (v === 'none' ? 'panel' : 'none'))}
          aria-expanded={open}
          aria-label={open ? copy.collapse : copy.expand}
          title={open ? copy.collapse : copy.name}
        >
          <CompanionAvatarSvg size={AVATAR_SIZE} engagement={engagement} alerting={showBubble} />
          <span className={styles.orbStatusDot} data-connected={connected} />
        </button>
      </div>

      {loading && !open ? <span className={styles.srOnly}>{copy.loading}</span> : null}
    </div>
  );
}
