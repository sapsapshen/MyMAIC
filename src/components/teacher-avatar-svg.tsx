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

function mouthCoverPath(cx: number, cy: number, halfWidth: number, opening: number): string {
  const top = cy - 2.2 - opening * 0.16;
  const bottom = cy + 2.45 + opening * 0.62;
  const left = cx - halfWidth - 1.05;
  const right = cx + halfWidth + 1.05;

  return [
    `M ${left} ${cy + 0.1}`,
    `C ${left + 0.8} ${top}, ${cx - halfWidth * 0.38} ${top - 0.34}, ${cx} ${top + 0.08}`,
    `C ${cx + halfWidth * 0.38} ${top - 0.34}, ${right - 0.8} ${top}, ${right} ${cy + 0.1}`,
    `C ${right - 0.58} ${bottom}, ${cx + halfWidth * 0.34} ${bottom + 0.28}, ${cx} ${bottom + 0.12}`,
    `C ${cx - halfWidth * 0.34} ${bottom + 0.28}, ${left + 0.58} ${bottom}, ${left} ${cy + 0.1} Z`,
  ].join(' ');
}

function upperLipPath(cx: number, cy: number, halfWidth: number, opening: number): string {
  const left = cx - halfWidth;
  const right = cx + halfWidth;
  const outerY = cy + 0.2 - opening * 0.12;
  const cupidY = cy - 1.58 - opening * 0.18;
  const innerY = cy + 0.44;

  return [
    `M ${left} ${outerY}`,
    `C ${left + halfWidth * 0.23} ${cy - 1.18}, ${cx - halfWidth * 0.5} ${cy - 1.42}, ${cx - halfWidth * 0.14} ${cy - 0.54}`,
    `C ${cx - halfWidth * 0.07} ${cupidY}, ${cx + halfWidth * 0.07} ${cupidY}, ${cx + halfWidth * 0.14} ${cy - 0.54}`,
    `C ${cx + halfWidth * 0.5} ${cy - 1.42}, ${right - halfWidth * 0.23} ${cy - 1.18}, ${right} ${outerY}`,
    `C ${right - halfWidth * 0.25} ${innerY}, ${cx + halfWidth * 0.18} ${innerY + 0.34}, ${cx} ${innerY + 0.18}`,
    `C ${cx - halfWidth * 0.18} ${innerY + 0.34}, ${left + halfWidth * 0.25} ${innerY}, ${left} ${outerY} Z`,
  ].join(' ');
}

function lowerLipPath(cx: number, cy: number, halfWidth: number, opening: number): string {
  const left = cx - halfWidth * 0.94;
  const right = cx + halfWidth * 0.94;
  const top = cy + 0.7 + opening * 0.66;
  const bottom = top + 1.35 + opening * 0.13;

  return [
    `M ${left} ${top}`,
    `C ${cx - halfWidth * 0.5} ${top + 0.48}, ${cx - halfWidth * 0.18} ${top + 0.58}, ${cx} ${top + 0.5}`,
    `C ${cx + halfWidth * 0.18} ${top + 0.58}, ${cx + halfWidth * 0.5} ${top + 0.48}, ${right} ${top}`,
    `C ${right - halfWidth * 0.2} ${bottom}, ${cx + halfWidth * 0.35} ${bottom + 0.18}, ${cx} ${bottom + 0.12}`,
    `C ${cx - halfWidth * 0.35} ${bottom + 0.18}, ${left + halfWidth * 0.2} ${bottom}, ${left} ${top} Z`,
  ].join(' ');
}

function oralCavityPath(cx: number, cy: number, halfWidth: number, opening: number): string {
  const left = cx - halfWidth * 0.82;
  const right = cx + halfWidth * 0.82;
  const top = cy + 0.16;
  const bottom = cy + 0.82 + opening * 0.79;

  return [
    `M ${left} ${top}`,
    `C ${cx - halfWidth * 0.44} ${top - 0.28}, ${cx - halfWidth * 0.16} ${top - 0.1}, ${cx} ${top + 0.08}`,
    `C ${cx + halfWidth * 0.16} ${top - 0.1}, ${cx + halfWidth * 0.44} ${top - 0.28}, ${right} ${top}`,
    `C ${right - halfWidth * 0.12} ${bottom - 0.15}, ${cx + halfWidth * 0.32} ${bottom + 0.18}, ${cx} ${bottom}`,
    `C ${cx - halfWidth * 0.32} ${bottom + 0.18}, ${left + halfWidth * 0.12} ${bottom - 0.15}, ${left} ${top} Z`,
  ].join(' ');
}

/**
 * Red-lip overlay calibrated against the reference portrait.
 * Its center follows the portrait's nose axis, and the oral cavity gains depth
 * only while speech opens the mouth.
 */
export function TeacherMouthOverlay({
  mouthOpenness = 0,
  uid,
}: {
  mouthOpenness?: number;
  uid: string;
}) {
  const level = clampOpenness(mouthOpenness);
  // female-teacher.png: calibrated against the nose and natural lip contour.
  // The previous center at 53.1 was visibly right of the facial midline.
  const cx = 50.35;
  const cy = 64.2;
  const halfWidth = 4.2 + level * 0.4;
  const opening = level * 4.2;
  const isClosed = level < 0.08;
  const coverPath = mouthCoverPath(cx, cy, halfWidth, opening);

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
          <stop offset="0%" stopColor="#F5A6AD" />
          <stop offset="100%" stopColor="#B8465A" />
        </linearGradient>
      </defs>

      <path d={coverPath} fill="#EFC8B3" />

      {isClosed ? (
        <>
          <path d={upperLipPath(cx, cy, halfWidth, 0)} fill={`url(#${uid}-lip)`} />
          <path d={lowerLipPath(cx, cy, halfWidth, 0)} fill={`url(#${uid}-lip-inner)`} />
        </>
      ) : (
        <>
          <path d={oralCavityPath(cx, cy, halfWidth, opening)} fill="#4B1A28" />
          <path
            d={[
              `M ${cx - halfWidth * 0.5} ${cy + 0.85 + opening * 0.6}`,
              `C ${cx - halfWidth * 0.17} ${cy + 0.36 + opening * 0.78}, ${cx + halfWidth * 0.17} ${cy + 0.36 + opening * 0.78}, ${cx + halfWidth * 0.5} ${cy + 0.85 + opening * 0.6}`,
              `C ${cx + halfWidth * 0.28} ${cy + 1.28 + opening * 0.76}, ${cx - halfWidth * 0.28} ${cy + 1.28 + opening * 0.76}, ${cx - halfWidth * 0.5} ${cy + 0.85 + opening * 0.6} Z`,
            ].join(' ')}
            fill={`url(#${uid}-lip-inner)`}
            opacity="0.9"
          />
          <path d={upperLipPath(cx, cy, halfWidth, opening)} fill={`url(#${uid}-lip)`} />
          <path d={lowerLipPath(cx, cy, halfWidth, opening)} fill={`url(#${uid}-lip-inner)`} />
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
