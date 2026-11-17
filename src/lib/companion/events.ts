/**
 * 学习伴侣的窗口事件桥。
 *
 * 让任意组件（如 /tutor 的迁移提示卡、/dashboard 的活动流）能请求右下角
 * 角色打开，而无需把 dock 的 state 提升到全局 provider。
 */

export const COMPANION_OPEN_EVENT = 'mymaic:companion-open';

export type CompanionOpenDetail = {
  /** panel = 紧凑面板；guide = 导学侧栏（承载原 GuidedLearningPanel） */
  view?: 'panel' | 'guide';
};

/** 请求打开学习伴侣（默认导学侧栏）。 */
export function openCompanion(view: 'panel' | 'guide' = 'guide'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<CompanionOpenDetail>(COMPANION_OPEN_EVENT, { detail: { view } }));
}
