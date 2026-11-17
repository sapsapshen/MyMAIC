'use client';

/**
 * CompanionAvatarSvg — 学习伴侣的虚拟角色（内联 SVG，无外部资源）。
 *
 * 造型刻意从简：圆头 + 书页形发饰 + 随状态变化的眼部/口部。
 * 颜色走 --c-* 主题 token，双主题（campus-light / charter-navy）都成立。
 */

import { useId } from 'react';
import type { CompanionEngagement } from '@/lib/companion/types';

export interface CompanionAvatarSvgProps {
  size?: number;
  engagement?: CompanionEngagement;
  /** 是否有新提示（驱动一次轻微脉冲）。 */
  alerting?: boolean;
  className?: string;
}

const MOOD_COLOR: Record<CompanionEngagement, string> = {
  focused: '#1f9d6b',
  idle: '#c9922c',
  away: '#8a8f98',
  returning: '#2f7ed8',
  offline: '#8a8f98',
};

function Eyes({ engagement }: { engagement: CompanionEngagement }) {
  const closed = engagement === 'away' || engagement === 'offline';
  if (closed) {
    return (
      <>
        <path d="M28 44 q6 4 12 0" stroke="#243044" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M60 44 q6 4 12 0" stroke="#243044" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </>
    );
  }
  return (
    <>
      <circle cx="34" cy="44" r="4.2" fill="#243044" />
      <circle cx="66" cy="44" r="4.2" fill="#243044" />
      <circle cx="35.4" cy="42.6" r="1.4" fill="#ffffff" />
      <circle cx="67.4" cy="42.6" r="1.4" fill="#ffffff" />
    </>
  );
}

function Mouth({ engagement }: { engagement: CompanionEngagement }) {
  const happy = engagement === 'focused' || engagement === 'returning';
  const flat = engagement === 'away' || engagement === 'offline';
  if (flat) {
    return <path d="M40 62 h20" stroke="#243044" strokeWidth="2.4" strokeLinecap="round" fill="none" />;
  }
  if (happy) {
    return <path d="M38 58 q12 10 24 0" stroke="#243044" strokeWidth="2.6" strokeLinecap="round" fill="none" />;
  }
  return <path d="M40 60 q10 5 20 0" stroke="#243044" strokeWidth="2.4" strokeLinecap="round" fill="none" />;
}

export function CompanionAvatarSvg({
  size = 56,
  engagement = 'offline',
  alerting = false,
  className,
}: CompanionAvatarSvgProps) {
  const gradientId = useId();
  const accent = MOOD_COLOR[engagement] ?? MOOD_COLOR.offline;

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#eef2f7" />
        </linearGradient>
      </defs>

      {alerting ? (
        <circle cx="50" cy="50" r="47" fill="none" stroke={accent} strokeWidth="2" opacity="0.55">
          <animate attributeName="r" values="44;48;44" dur="2.2s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.55;0.15;0.55" dur="2.2s" repeatCount="indefinite" />
        </circle>
      ) : null}

      {/* 头 */}
      <circle cx="50" cy="50" r="38" fill={`url(#${gradientId})`} stroke={accent} strokeWidth="2.6" />

      {/* 书页形发饰 */}
      <path
        d="M50 12 q18 0 26 12 q-14 -5 -26 2 q-12 -7 -26 -2 q8 -12 26 -12 Z"
        fill={accent}
        opacity="0.9"
      />
      <path d="M50 14 v12" stroke="#ffffff" strokeWidth="1.6" opacity="0.7" />

      <Eyes engagement={engagement} />
      <Mouth engagement={engagement} />

      {/* 状态点 */}
      <circle cx="84" cy="18" r="6" fill={accent} stroke="#ffffff" strokeWidth="2" />
    </svg>
  );
}

export { MOOD_COLOR as COMPANION_MOOD_COLOR };
