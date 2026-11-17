'use client';

/**
 * StudyCompanionDock — 学习伴侣虚拟角色，常驻所有页面右下角。
 *
 * 挂载点：`src/app/layout.tsx`（ThemeProvider 内），因此覆盖全站，
 * 包括自己渲染 chrome 的 `/`、`/practice`、`/dashboard`。
 *
 * 行为：
 *   - 默认折叠为头像；有新提示时显示气泡
 *   - 点击头像 / 气泡 = 展开，再次点击 / ✕ / Esc = 收起（两侧都可逆）
 *   - 气泡的 ✕ 只关掉**这一条**提示，不是永久静音；永久静音是抽屉里那个铃铛
 *   - 可拖拽（位置持久化到 localStorage），超过阈值才算拖拽，否则放行点击
 *   - 展开为抽屉（CompanionPanel）；导学是抽屉里的一个视图
 *   - 文案来自 `companionCopy(language)`，页面切语言即整体切换
 *
 * 拖拽与点击的冲突：pointerdown 时不抓取指针，只有位移超过阈值才抓取并标记
 * "这次是拖拽"。抓取会把后续 pointer 事件重定向到容器，pointerup 的落点因此
 * 不再是按钮，浏览器算出的 click 目标也就从按钮变成容器——正是这个原因让
 * "点一下头像想展开"偶尔失灵。阈值 + 抑制标记同时保住了拖拽和点击。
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
/** 位移小于该值视为点击；超过才进入拖拽。 */
const DRAG_THRESHOLD_PX = 4;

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
    canViewDiagnostics,
    loading,
    muted,
    setMuted,
    refreshLogs,
    requestNudge,
  } = useCompanion(language);

  const [view, setView] = useState<CompanionView>('none');
  const open = view !== 'none';
  const [offset, setOffset] = useState<StoredPosition>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  /** 被用户逐条关掉的提示文案；换了一条新提示就会重新出现。 */
  const [dismissedNudge, setDismissedNudge] = useState<string | null>(null);
  const [dragEnabled, setDragEnabled] = useState(true);

  const offsetRef = useRef<StoredPosition>({ x: 0, y: 0 });
  const orbRef = useRef<HTMLDivElement | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  /** 拖拽结束到 click 之间的一次性抑制标记，防止拖完顺手把抽屉收掉。 */
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const stored = readPosition();
    offsetRef.current = stored;
    setOffset(stored);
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

  const applyOffset = useCallback((next: StoredPosition) => {
    offsetRef.current = next;
    setOffset(next);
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
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragEnabled) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;

      suppressClickRef.current = false;

      const startX = event.clientX;
      const startY = event.clientY;
      const baseX = offsetRef.current.x;
      const baseY = offsetRef.current.y;
      let moved = false;

      const onMove = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;

        if (!moved) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
          moved = true;
          setDragging(true);
          suppressClickRef.current = true;
          // 越过阈值后才抓取指针：此时鼠标必然还在头像上，抓取不会丢事件。
          try {
            orbRef.current?.setPointerCapture(moveEvent.pointerId);
          } catch {
            // 合成事件下可能不可用，window 监听仍是兜底
          }
        }

        // 元素锚定 right/bottom，故 x 只能左移（负），y 只能上移（负）
        const minX = -(window.innerWidth - sizeRef.current.w - 2 * MARGIN);
        const minY = -(window.innerHeight - sizeRef.current.h - 2 * MARGIN);
        applyOffset({
          x: Math.max(minX, Math.min(0, baseX + dx)),
          y: Math.max(minY, Math.min(0, baseY + dy)),
        });
      };

      const finish = (endEvent: PointerEvent) => {
        detach();
        setDragging(false);
        try {
          if (orbRef.current?.hasPointerCapture(endEvent.pointerId)) {
            orbRef.current.releasePointerCapture(endEvent.pointerId);
          }
        } catch {
          // 见上
        }
        if (moved) persist(offsetRef.current);
      };

      const detach = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        dragCleanupRef.current = null;
      };

      detach();
      dragCleanupRef.current = detach;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    },
    [applyOffset, dragEnabled, persist],
  );

  // 卸载时摘掉可能还挂着的 window 监听
  useEffect(() => () => dragCleanupRef.current?.(), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setView('none');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const toggleView = useCallback(() => {
    setView((current) => (current === 'none' ? 'panel' : 'none'));
  }, []);

  const handleOrbClick = useCallback(() => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    toggleView();
  }, [toggleView]);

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
  const showBubble =
    !open && !muted && authenticated && Boolean(bubbleText) && bubbleText !== dismissedNudge;

  return (
    <div
      className={styles.dock}
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      data-open={open}
      data-dragging={dragging}
    >
      {view === 'panel' ? (
        <CompanionPanel
          copy={copy}
          language={language}
          state={state}
          logs={logs}
          evolution={evolution}
          connected={connected}
          authenticated={authenticated}
          canViewDiagnostics={canViewDiagnostics}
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
        <div className={styles.guideSheet} role="dialog" aria-label={copy.guideTitle}>
          <header className={styles.guideHeader}>
            <strong className={styles.drawerTitle}>{copy.guideTitle}</strong>
            <div className={styles.drawerActions}>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => setView('panel')}
                title={copy.statusTitle}
                aria-label={copy.statusTitle}
              >
                ◱
              </button>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => setView('none')}
                title={copy.collapse}
                aria-label={copy.collapse}
              >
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
          <button
            type="button"
            className={styles.bubbleToggle}
            onClick={() => setView('panel')}
            title={copy.expand}
          >
            <span className={styles.bubbleText}>{bubbleText}</span>
            <span className={styles.bubbleHint}>{copy.bubbleExpandHint} ›</span>
          </button>
          <button
            type="button"
            className={styles.bubbleDismiss}
            onClick={() => setDismissedNudge(bubbleText)}
            title={copy.dismissNudge}
            aria-label={copy.dismissNudge}
          >
            ✕
          </button>
        </div>
      ) : null}

      <div
        ref={orbRef}
        className={styles.orb}
        onPointerDown={onPointerDown}
        style={{ touchAction: 'none', cursor: dragging ? 'grabbing' : 'grab' }}
      >
        <button
          type="button"
          className={styles.orbButton}
          onClick={handleOrbClick}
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
