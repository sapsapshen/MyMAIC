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
  /** Whether the mouth level comes from analysed audio or is at rest. */
  mouthSource?: 'audio' | 'idle';
}

/*
 * Mouth calibration for female-teacher.png (356×412, viewBox 100×115.17,
 * 1 unit ≈ 3.56 px, measured from the portrait pixels):
 *
 *   lips span x 161–205 px → 45.2–57.6 units, centred at x = 51.4
 *   lip line y 232 px → 65.15 units, upper lip top 63.75, lower lip bottom 66.6
 *
 * The overlay therefore sits centred on the real mouth and is wide enough to
 * hide it completely; a feathered skin patch avoids the "two mouths" seam.
 */
const MOUTH_CX = 51.4;
const MOUTH_CY = 65.15;
const MOUTH_HALF_WIDTH = 6.2;
/** Maximum extra opening in viewBox units (≈ 2 px at the 112 px avatar). */
const MOUTH_MAX_OPENING = 1.9;

function coverPath(cx: number, cy: number): string {
  const left = cx - 7.9;
  const right = cx + 7.9;
  const top = cy - 2.35;
  const bottom = cy + 4.05;
  const radius = 2.4;
  return [
    `M ${left + radius} ${top}`,
    `H ${right - radius}`,
    `Q ${right} ${top} ${right} ${top + radius}`,
    `V ${bottom - radius}`,
    `Q ${right} ${bottom} ${right - radius} ${bottom}`,
    `H ${left + radius}`,
    `Q ${left} ${bottom} ${left} ${bottom - radius}`,
    `V ${top + radius}`,
    `Q ${left} ${top} ${left + radius} ${top} Z`,
  ].join(' ');
}

function upperLipPath(cx: number, cy: number, halfWidth: number, opening: number): string {
  const left = cx - halfWidth;
  const right = cx + halfWidth;
  const outerY = cy + 0.1;
  // The mouth line barely moves up when the jaw drops.
  const innerY = cy + 0.16 - opening * 0.04;
  const bow = cy - 1.32 - opening * 0.05;
  const notch = cy - 0.9;

  return [
    `M ${left} ${outerY}`,
    `C ${left + halfWidth * 0.24} ${cy - 0.62}, ${cx - halfWidth * 0.56} ${bow}, ${cx - halfWidth * 0.3} ${bow + 0.06}`,
    `C ${cx - halfWidth * 0.12} ${notch}, ${cx + halfWidth * 0.12} ${notch}, ${cx + halfWidth * 0.3} ${bow + 0.06}`,
    `C ${cx + halfWidth * 0.56} ${bow}, ${right - halfWidth * 0.24} ${cy - 0.62}, ${right} ${outerY}`,
    `C ${right - halfWidth * 0.3} ${innerY + 0.24}, ${cx + halfWidth * 0.22} ${innerY + 0.2}, ${cx} ${innerY + 0.26}`,
    `C ${cx - halfWidth * 0.22} ${innerY + 0.2}, ${left + halfWidth * 0.3} ${innerY + 0.24}, ${left} ${outerY} Z`,
  ].join(' ');
}

function lowerLipPath(cx: number, cy: number, halfWidth: number, opening: number): string {
  const left = cx - halfWidth * 0.96;
  const right = cx + halfWidth * 0.96;
  const top = cy + 0.22 + opening;
  const bottom = top + 1.42 - opening * 0.16;

  return [
    `M ${left} ${cy + 0.12}`,
    `C ${left + halfWidth * 0.34} ${top - 0.28}, ${cx - halfWidth * 0.2} ${top - 0.12}, ${cx} ${top - 0.04}`,
    `C ${cx + halfWidth * 0.2} ${top - 0.12}, ${right - halfWidth * 0.34} ${top - 0.28}, ${right} ${cy + 0.12}`,
    `C ${right - halfWidth * 0.12} ${bottom - 0.2}, ${cx + halfWidth * 0.42} ${bottom + 0.16}, ${cx} ${bottom + 0.06}`,
    `C ${cx - halfWidth * 0.42} ${bottom + 0.16}, ${left + halfWidth * 0.12} ${bottom - 0.2}, ${left} ${cy + 0.12} Z`,
  ].join(' ');
}

function oralCavityPath(cx: number, cy: number, halfWidth: number, opening: number): string {
  const left = cx - halfWidth * 0.84;
  const right = cx + halfWidth * 0.84;
  const top = cy + 0.1;
  const bottom = cy + 0.28 + opening;

  return [
    `M ${left} ${top}`,
    `C ${cx - halfWidth * 0.36} ${top + 0.06}, ${cx - halfWidth * 0.14} ${top + 0.16}, ${cx} ${top + 0.18}`,
    `C ${cx + halfWidth * 0.14} ${top + 0.16}, ${cx + halfWidth * 0.36} ${top + 0.06}, ${right} ${top}`,
    `C ${right - halfWidth * 0.1} ${bottom - 0.1}, ${cx + halfWidth * 0.4} ${bottom + 0.1}, ${cx} ${bottom}`,
    `C ${cx - halfWidth * 0.4} ${bottom + 0.1}, ${left + halfWidth * 0.1} ${bottom - 0.1}, ${left} ${top} Z`,
  ].join(' ');
}

/**
 * Lip overlay calibrated against the reference portrait: muted rose lips,
 * a dark oral cavity and a bright lower-lip highlight, all matched to the
 * photo's own colours so the mouth reads as part of the illustration.
 */
export function TeacherMouthOverlay({
  mouthOpenness = 0,
  uid,
  source = 'idle',
}: {
  mouthOpenness?: number;
  uid: string;
  source?: 'audio' | 'idle';
}) {
  const level = clampOpenness(mouthOpenness);
  const opening = level * MOUTH_MAX_OPENING;
  const isClosed = level < 0.06;
  const cx = MOUTH_CX;
  const cy = MOUTH_CY;
  const halfWidth = MOUTH_HALF_WIDTH;
  const lowerLipBottom = cy + 0.22 + opening + 1.42 - opening * 0.16;

  return (
    <svg
      viewBox="0 0 100 115.17"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', stroke: 'none' }}
      aria-hidden="true"
      data-mouth-openness={level.toFixed(3)}
      data-mouth-source={source}
    >
      <defs>
        <linearGradient id={`${uid}-upper`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#C9604F" />
          <stop offset="55%" stopColor="#B0402F" />
          <stop offset="100%" stopColor="#8E241C" />
        </linearGradient>
        <linearGradient id={`${uid}-lower`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#A83B2D" />
          <stop offset="42%" stopColor="#E4705C" />
          <stop offset="100%" stopColor="#C9806E" />
        </linearGradient>
        <radialGradient id={`${uid}-skin`} cx="50%" cy="45%" r="62%">
          <stop offset="0%" stopColor="#F8D4BF" />
          <stop offset="70%" stopColor="#F2C6B0" />
          <stop offset="100%" stopColor="#EABA9F" />
        </radialGradient>
        <filter id={`${uid}-feather`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="0.85" />
        </filter>
        <filter id={`${uid}-soft`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="0.12" />
        </filter>
      </defs>

      {/* Feathered skin patch: hides the portrait's painted lips so only one
          mouth is ever visible, without a hard rectangle over the face. */}
      <path d={coverPath(cx, cy)} fill={`url(#${uid}-skin)`} filter={`url(#${uid}-feather)`} />

      <g filter={`url(#${uid}-soft)`}>
        <path d={upperLipPath(cx, cy, halfWidth, opening)} fill={`url(#${uid}-upper)`} />
        {isClosed ? null : (
          <>
            <path d={oralCavityPath(cx, cy, halfWidth, opening)} fill="#3A100D" />
            <path
              d={`M ${cx - halfWidth * 0.56} ${cy + 0.24 + opening} C ${cx - halfWidth * 0.2} ${cy + 0.12 + opening * 0.86}, ${cx + halfWidth * 0.2} ${cy + 0.12 + opening * 0.86}, ${cx + halfWidth * 0.56} ${cy + 0.24 + opening} C ${cx + halfWidth * 0.3} ${cy + 0.5 + opening * 0.92}, ${cx - halfWidth * 0.3} ${cy + 0.5 + opening * 0.92}, ${cx - halfWidth * 0.56} ${cy + 0.24 + opening} Z`}
              fill="#8E3C33"
              opacity="0.85"
            />
          </>
        )}
        <path d={lowerLipPath(cx, cy, halfWidth, opening)} fill={`url(#${uid}-lower)`} />
        {isClosed ? (
          <>
            {/* Visible mouth line: without it the closed lips read as one red bar. */}
            <path
              d={`M ${cx - halfWidth * 0.9} ${cy + 0.12} C ${cx - halfWidth * 0.42} ${cy + 0.03}, ${cx + halfWidth * 0.42} ${cy + 0.03}, ${cx + halfWidth * 0.9} ${cy + 0.12} C ${cx + halfWidth * 0.42} ${cy + 0.44}, ${cx - halfWidth * 0.42} ${cy + 0.44}, ${cx - halfWidth * 0.9} ${cy + 0.12} Z`}
              fill="#5E120C"
              opacity="0.96"
            />
            <path
              d={`M ${cx - halfWidth * 0.99} ${cy + 0.09} C ${cx - halfWidth * 0.55} ${cy + 0.04}, ${cx + halfWidth * 0.55} ${cy + 0.04}, ${cx + halfWidth * 0.99} ${cy + 0.09} C ${cx + halfWidth * 0.55} ${cy + 0.3}, ${cx - halfWidth * 0.55} ${cy + 0.3}, ${cx - halfWidth * 0.99} ${cy + 0.09} Z`}
              fill="#8E2A20"
              opacity="0.5"
            />
          </>
        ) : null}
        {/* Soft jaw shadow under the lower lip keeps the opening grounded. */}
        <path
          d={`M ${cx - halfWidth * 0.72} ${lowerLipBottom + 0.12} C ${cx - halfWidth * 0.36} ${lowerLipBottom - 0.06}, ${cx + halfWidth * 0.36} ${lowerLipBottom - 0.06}, ${cx + halfWidth * 0.72} ${lowerLipBottom + 0.12} C ${cx + halfWidth * 0.4} ${lowerLipBottom + 0.42}, ${cx - halfWidth * 0.4} ${lowerLipBottom + 0.42}, ${cx - halfWidth * 0.72} ${lowerLipBottom + 0.12} Z`}
          fill="#9E5A4A"
          opacity="0.18"
        />
      </g>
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
  mouthSource = 'idle',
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
      <TeacherMouthOverlay mouthOpenness={mouthOpenness} uid={uid} source={mouthSource} />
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
