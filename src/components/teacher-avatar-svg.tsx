import { useId, type CSSProperties } from 'react';
import { clampOpenness } from '../lib/lip-sync';
import { FEMALE_TEACHER_AVATAR_SRC } from '../lib/teacher-avatar';

export { FEMALE_TEACHER_AVATAR_SRC, FEMALE_TEACHER_AVATAR_STATIC } from '../lib/teacher-avatar';

export interface TeacherAvatarSvgProps {
  name?: string;
  accentColor?: string;
  /** Mouth openness in [0, 1], driven by lip-sync / live audio. */
  mouthOpenness?: number;
  size?: number;
  className?: string;
  style?: CSSProperties;
  showLabel?: boolean;
  /** Portrait image URL (Next public path or Remotion staticFile URL). */
  imageSrc?: string;
}

/** Opaque skin-tone patches that fully replace the photo's original lip pixels. */
function MouthSkinCover({
  cx,
  cy,
  openGap,
}: {
  cx: number;
  cy: number;
  openGap: number;
}) {
  const coverRx = 6.8 + openGap * 0.2;
  const coverRy = 3.1 + openGap * 0.28;

  return (
    <g>
      {/* Compact skin plate replaces the source portrait's closed lips. */}
      <ellipse cx={cx} cy={cy + 0.15} rx={coverRx} ry={coverRy} fill="#EBC4A6" />
      <ellipse cx={cx} cy={cy + 0.1} rx={coverRx * 0.88} ry={coverRy * 0.82} fill="#F0CAB4" />
      <ellipse cx={cx} cy={cy + 0.05} rx={coverRx * 0.72} ry={coverRy * 0.66} fill="#F4D0BC" />
    </g>
  );
}

/**
 * Red-lip overlay aligned to the reference portrait.
 * Large opaque skin cover hides original lip art; only red lips are drawn on top.
 */
export function TeacherMouthOverlay({
  mouthOpenness = 0,
  uid,
}: {
  mouthOpenness?: number;
  uid: string;
}) {
  const level = clampOpenness(mouthOpenness);
  // Calibrated to female-teacher.png: mouth line sits at ~53.1%w / ~64.2 in the
  // 100×115.17 viewBox. (Old 51.5/75.5 drew the lips down on the collar brooch.)
  const cx = 53.1;
  const cy = 64.2;
  const lipWidth = 10 + level * 2;
  const openGap = level * 4.6;
  const isClosed = level < 0.14;

  return (
    <svg
      viewBox="0 0 100 115.17"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', stroke: 'none' }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-lip`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FF5C7A" />
          <stop offset="50%" stopColor="#FF1744" />
          <stop offset="100%" stopColor="#E60039" />
        </linearGradient>
        <linearGradient id={`${uid}-lip-inner`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFC4D0" />
          <stop offset="100%" stopColor="#FFA8BC" />
        </linearGradient>
      </defs>

      <MouthSkinCover cx={cx} cy={cy} openGap={openGap} />

      {isClosed ? (
        <ellipse
          cx={cx}
          cy={cy + 0.25}
          rx={lipWidth * 0.42}
          ry={1.85}
          fill={`url(#${uid}-lip)`}
        />
      ) : (
        <>
          <ellipse
            cx={cx}
            cy={cy + openGap * 0.2}
            rx={lipWidth * 0.32}
            ry={Math.max(0.62, openGap * 0.38)}
            fill="#471521"
          />

          <ellipse
            cx={cx}
            cy={cy + openGap * 0.42}
            rx={lipWidth * 0.18}
            ry={Math.max(0.28, openGap * 0.09)}
            fill={`url(#${uid}-lip-inner)`}
          />

          <ellipse
            cx={cx}
            cy={cy - openGap * 0.26}
            rx={lipWidth * 0.44}
            ry={1.6 + openGap * 0.05}
            fill={`url(#${uid}-lip)`}
          />

          <ellipse
            cx={cx}
            cy={cy + openGap * 0.4 + 1.0}
            rx={lipWidth * 0.46}
            ry={1.72 + openGap * 0.07}
            fill={`url(#${uid}-lip)`}
          />
        </>
      )}
    </svg>
  );
}

export function TeacherAvatarSvg({
  name = '林老师',
  accentColor = '#5B8DEF',
  mouthOpenness = 0,
  size = 128,
  className,
  style,
  showLabel = false,
  imageSrc = FEMALE_TEACHER_AVATAR_SRC,
}: TeacherAvatarSvgProps) {
  const uid = useId().replace(/:/g, '');
  const label = name.trim().slice(0, 12) || '林老师';
  const height = Math.round(size * 410 / 356);

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: size,
        height,
        borderRadius: Math.round(size * 0.18),
        overflow: 'hidden',
        background: '#eef3f8',
        boxShadow: `inset 0 0 0 1.5px ${accentColor}55`,
        ...style,
      }}
      role="img"
      aria-label={label}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageSrc}
        alt=""
        draggable={false}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center',
          display: 'block',
          userSelect: 'none',
          pointerEvents: 'none',
        }}
      />
      <TeacherMouthOverlay mouthOpenness={mouthOpenness} uid={uid} />
      {showLabel ? (
        <span
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 6,
            textAlign: 'center',
            fontSize: Math.max(9, Math.round(size * 0.07)),
            fontWeight: 700,
            color: '#334155',
            textShadow: '0 1px 2px rgba(255,255,255,0.85)',
            pointerEvents: 'none',
          }}
        >
          {label}
        </span>
      ) : null}
    </div>
  );
}
