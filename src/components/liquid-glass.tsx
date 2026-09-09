'use client';

/**
 * liquid-glass.tsx
 *
 * LiquidGlass React 组件 — 依据《Liquid Glass for the Web 实现指南》的 Jesse 方案：
 *   1. 生成位移/高光贴图（canvas → blob URL，Safari 兼容）
 *   2. 创建 SVG 滤镜（feGaussianBlur + feDisplacementMap + feBlend）
 *   3. 克隆「背景元素」到折射层，应用 filter: url(#filter)（全浏览器支持）
 *   4. 折射层叠加在真实内容之上（pointer-events: none），原界面不受影响
 *
 * 无障碍：prefers-reduced-transparency → 撤掉折射换不透明面板；
 *         prefers-reduced-motion → 不做折射渐变。
 * 兜底：环境不支持 canvas/SVG filter → 退回纯 CSS 磨砂玻璃。
 */

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  canvasToBlobUrl,
  convexSquircle,
  createLiquidGlassFilter,
  generateDisplacementMap,
  generateHighlightMap,
  isLiquidGlassSupported,
  prefersReducedTransparency,
  type LiquidGlassFilterHandle,
} from '@/lib/liquid-glass';

export type LiquidGlassShape = 'pill' | 'capsule' | 'round';

export interface LiquidGlassProps {
  /** 要克隆为折射背景的目标元素选择器（如 ".plat-nav__inner"） */
  backdropSelector: string;
  /** 玻璃形状，决定圆角 */
  shape?: LiquidGlassShape;
  /** 折射位移强度（px），默认 40 */
  scale?: number;
  /** 磨砂模糊量（stdDeviation），默认 6 */
  blur?: number;
  /** 玻璃底色 tint，默认半透明白 */
  tint?: string;
  /** 高光不透明度 (0~1)，默认 0.35 */
  highlightOpacity?: number;
  /** 贴图分辨率，默认 256（Safari 性能友好） */
  resolution?: number;
  /** 容器额外类名 */
  className?: string;
  /** 内容层额外类名 */
  contentClassName?: string;
  /** 容器内联样式 */
  style?: CSSProperties;
  children: ReactNode;
}

/**
 * 克隆背景元素到折射层，并按偏移对齐，使玻璃区域恰好显示背后的背景片段。
 * 同时移除克隆体中的其它液态玻璃节点，避免递归。
 */
function cloneBackdropInto(
  refractionEl: HTMLDivElement,
  backdropEl: Element,
  glassEl: HTMLElement,
) {
  // 清空旧克隆
  refractionEl.textContent = '';

  const backdropRect = backdropEl.getBoundingClientRect();
  const glassRect = glassEl.getBoundingClientRect();
  const offsetX = glassRect.left - backdropRect.left;
  const offsetY = glassRect.top - backdropRect.top;

  // 克隆背景（深拷贝）；将其它液态玻璃节点设为不可见（保留占位以维持布局，
  // 避免相邻元素错位导致折射错位），而非移除
  const clone = backdropEl.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[data-lg-id]').forEach((node) => {
    (node as HTMLElement).style.visibility = 'hidden';
  });
  // 移除可能干扰的属性
  clone.removeAttribute('id');

  // 用一个定位包装层承载克隆体，使其与背景对齐
  const wrapper = document.createElement('div');
  wrapper.className = 'lg__clone';
  wrapper.style.width = `${backdropRect.width}px`;
  wrapper.style.height = `${backdropRect.height}px`;
  wrapper.style.transform = `translate(${-offsetX}px, ${-offsetY}px)`;
  wrapper.appendChild(clone);

  refractionEl.appendChild(wrapper);
}

export function LiquidGlass({
  backdropSelector,
  shape = 'pill',
  scale = 40,
  blur = 6,
  tint = 'rgba(255, 255, 255, 0.10)',
  highlightOpacity = 0.35,
  resolution = 256,
  className,
  contentClassName,
  style,
  children,
}: LiquidGlassProps) {
  const lgId = useId().replace(/[:]/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const refractionRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const refraction = refractionRef.current;
    if (!container || !refraction) return;

    // 能力检测 + 无障碍偏好
    if (!isLiquidGlassSupported() || prefersReducedTransparency()) {
      return;
    }

    let handle: LiquidGlassFilterHandle | null = null;
    let displacementUrl: string | null = null;
    let highlightUrl: string | null = null;
    let rafId = 0;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    let mutationTimer: ReturnType<typeof setTimeout> | null = null;
    let observer: MutationObserver | null = null;
    let cancelled = false;

    const findBackdrop = (): Element | null => {
      // 优先用选择器；找不到则回退到父元素
      const found = backdropSelector ? document.querySelector(backdropSelector) : null;
      return found ?? container.parentElement;
    };

    const syncClone = () => {
      const backdrop = findBackdrop();
      if (!backdrop || !container || !refraction) return;
      cloneBackdropInto(refraction, backdrop, container);
    };

    const setup = async () => {
      try {
        // 1. 生成位移贴图与高光贴图
        const displacementCanvas = generateDisplacementMap(resolution, convexSquircle, 1.4);
        const highlightCanvas = generateHighlightMap(resolution);

        // 2. 转 blob URL（⭐ Safari 兼容关键）
        try {
          displacementUrl = await canvasToBlobUrl(displacementCanvas);
          highlightUrl = await canvasToBlobUrl(highlightCanvas);
        } catch {
          return; // 贴图生成失败 → 退回兜底
        }
        if (cancelled) return;

        // 3. 创建 SVG 滤镜
        handle = createLiquidGlassFilter({
          displacementUrl,
          highlightUrl,
          resolution,
          scale,
          blur,
          highlightOpacity,
        });
        if (cancelled) {
          handle.destroy();
          return;
        }

        // 4. 应用滤镜到折射层
        refraction.style.filter = `url(#${handle.filterId})`;

        // 5. 克隆背景并激活
        syncClone();
        setActive(true);
      } catch {
        // 失败 → 退回兜底（保持 fallback 样式）
      }
    };

    // 防抖对齐 + 重新克隆
    const scheduleSync = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(syncClone);
      }, 120);
    };

    setup();

    // 监听窗口尺寸变化
    window.addEventListener('resize', scheduleSync);

    // 监听背景内容变化（如导航按钮切换），防抖重新克隆。
    // 过滤掉液态玻璃节点内部的变更（如自身激活/折射层刷新），避免递归触发。
    const backdrop = findBackdrop();
    if (backdrop && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver((mutations) => {
        const hasExternalChange = mutations.some((m) => {
          const target = m.target as Element | null;
          if (target && typeof target.closest === 'function' && target.closest('[data-lg-id]')) {
            return false;
          }
          return true;
        });
        if (!hasExternalChange) return;
        if (mutationTimer) clearTimeout(mutationTimer);
        mutationTimer = setTimeout(syncClone, 120);
      });
      observer.observe(backdrop, { childList: true, subtree: true, attributes: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', scheduleSync);
      observer?.disconnect();
      if (resizeTimer) clearTimeout(resizeTimer);
      if (mutationTimer) clearTimeout(mutationTimer);
      cancelAnimationFrame(rafId);
      if (displacementUrl) URL.revokeObjectURL(displacementUrl);
      if (highlightUrl) URL.revokeObjectURL(highlightUrl);
      handle?.destroy();
      if (refraction) {
        refraction.style.filter = '';
        refraction.textContent = '';
      }
      setActive(false);
    };
    // 依赖：参数变化时重建。backdropSelector 用于初始查找。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backdropSelector, scale, blur, highlightOpacity, resolution]);

  return (
    <div
      ref={containerRef}
      data-lg-id={lgId}
      className={`lg lg--${shape}${active ? ' lg--active' : ''}${className ? ` ${className}` : ''}`}
      style={style}
    >
      {/* 折射层：背景副本 + SVG 滤镜，不可交互 */}
      <div ref={refractionRef} className="lg__refraction" aria-hidden="true" />
      {/* 玻璃 tint + 高光镶边 */}
      <div
        className="lg__tint"
        aria-hidden="true"
        style={active ? { background: tint } : undefined}
      />
      {/* 真实可交互内容 */}
      <div className={`lg__content${contentClassName ? ` ${contentClassName}` : ''}`}>
        {children}
      </div>
    </div>
  );
}
