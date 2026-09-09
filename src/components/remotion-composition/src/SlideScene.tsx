/**
 * SlideScene — renders a single slide with Remotion-driven animations.
 *
 * Replaces the GSAP timeline animations from the HyperFrames HTML composition.
 * Each animation uses `interpolate()` + `Easing` or `spring()` to match the
 * original power2/power3 easing curves.
 */

import React from 'react';
import {
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  Easing,
  Img,
  AbsoluteFill,
} from 'remotion';
import type { SlideData } from './types';

interface SlideSceneProps {
  slide: SlideData;
}

/** Convert a 0xRRGGBB hex string to a CSS #RRGGBB value. */
function hexColor(value: string): string {
  return value.startsWith('0x') ? `#${value.slice(2)}` : value;
}

/**
 * Attempt to replicate GSAP's power2.out / power3.out via Easing.out curves.
 * GSAP power2 ≈ cubic-bezier(0.25, 0.46, 0.45, 0.94) ≈ Easing.out(Easing.cubic)
 * GSAP power3 ≈ stronger ease-out ≈ Easing.out(Easing.quad) is close enough
 */
const POWER2_OUT = Easing.out(Easing.cubic);
const POWER3_OUT = Easing.out(Easing.quad);
const POWER2_IN = Easing.in(Easing.cubic);

export const SlideScene: React.FC<SlideSceneProps> = ({ slide }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localFrame = frame;

  // ── Slide container fade-in/out ──────────────────────────────────────
  const slideEnterProgress = Math.min(1, Math.max(0, localFrame / (0.45 * fps)));
  const slideOpacity = interpolate(slideEnterProgress, [0, 1], [0, 1], {
    easing: POWER2_OUT,
  });
  const slideY = interpolate(slideEnterProgress, [0, 1], [18, 0], {
    easing: POWER2_OUT,
  });
  const slideScale = interpolate(slideEnterProgress, [0, 1], [1.035, 1], {
    easing: POWER2_OUT,
  });

  // Fade out near end
  const fadeOutStartFrame = slide.durationFrames - Math.round(0.34 * fps);
  let finalOpacity = slideOpacity;
  let finalY = slideY;
  if (localFrame >= fadeOutStartFrame) {
    const fadeOutProgress = Math.min(
      1,
      (localFrame - fadeOutStartFrame) / (0.34 * fps),
    );
    finalOpacity = interpolate(fadeOutProgress, [0, 1], [1, 0], {
      easing: POWER2_IN,
    });
    finalY = interpolate(fadeOutProgress, [0, 1], [0, -16], {
      easing: POWER2_IN,
    });
  }

  // ── Panel slide-up ───────────────────────────────────────────────────
  const panelStartFrame = Math.round(0.06 * fps);
  const panelProgress = Math.min(
    1,
    Math.max(0, (localFrame - panelStartFrame) / (0.55 * fps)),
  );
  const panelOpacity = interpolate(panelProgress, [0, 1], [0, 1], {
    easing: POWER3_OUT,
  });
  const panelY = interpolate(panelProgress, [0, 1], [34, 0], {
    easing: POWER3_OUT,
  });

  // ── Kicker animation ─────────────────────────────────────────────────
  const kickerStartFrame = Math.round(0.12 * fps);
  const kickerProgress = Math.min(
    1,
    Math.max(0, (localFrame - kickerStartFrame) / (0.4 * fps)),
  );
  const kickerOpacity = interpolate(kickerProgress, [0, 1], [0, 1], {
    easing: POWER2_OUT,
  });
  const kickerY = interpolate(kickerProgress, [0, 1], [20, 0], {
    easing: POWER2_OUT,
  });

  // ── Title animation ──────────────────────────────────────────────────
  const titleStartFrame = Math.round(0.18 * fps);
  const titleProgress = Math.min(
    1,
    Math.max(0, (localFrame - titleStartFrame) / (0.48 * fps)),
  );
  const titleOpacity = interpolate(titleProgress, [0, 1], [0, 1], {
    easing: POWER3_OUT,
  });
  const titleY = interpolate(titleProgress, [0, 1], [24, 0], {
    easing: POWER3_OUT,
  });

  // ── Bullet animations (staggered) ────────────────────────────────────
  const bulletStartBase = Math.round(0.32 * fps);
  const bulletStagger = Math.round(0.11 * fps);
  const bulletDuration = Math.round(0.36 * fps);

  // ── Footer animation ─────────────────────────────────────────────────
  const footerStartFrame = Math.round(0.5 * fps);
  const footerProgress = Math.min(
    1,
    Math.max(0, (localFrame - footerStartFrame) / (0.42 * fps)),
  );
  const footerOpacity = interpolate(footerProgress, [0, 1], [0, 1], {
    easing: POWER2_OUT,
  });
  const footerY = interpolate(footerProgress, [0, 1], [20, 0], {
    easing: POWER2_OUT,
  });

  // ── Progress bar ─────────────────────────────────────────────────────
  const progressStartFrame = Math.round(0.08 * fps);
  const progressDuration = Math.max(
    Math.round(0.8 * fps),
    slide.durationFrames - Math.round(0.16 * fps),
  );
  const progressScale = interpolate(
    localFrame - progressStartFrame,
    [0, progressDuration],
    [0, 1],
    {
      easing: Easing.linear,
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    },
  );

  // ── Media frame subtle scale ─────────────────────────────────────────
  const mediaScale = interpolate(
    localFrame,
    [0, Math.max(fps * 1.2, slide.durationFrames - Math.round(0.1 * fps))],
    [1, 1.02],
    {
      easing: Easing.linear,
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    },
  );

  const theme = slide.theme;
  const accentHex = hexColor(theme.accent);
  const canvasHex = hexColor(theme.canvas);
  const textHex = hexColor(theme.text);
  const subtextHex = hexColor(theme.subtext);
  const footerHex = hexColor(theme.footer);

  return (
    <AbsoluteFill
      style={{
        opacity: finalOpacity,
        transform: `translateY(${finalY}px) scale(${slideScale})`,
        padding: 44,
      }}
    >
      {/* Panel */}
      <div
        style={{
          position: 'relative',
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 0.92fr) minmax(340px, 0.78fr)',
          gap: 28,
          width: '100%',
          height: '100%',
          padding: 36,
          borderRadius: 32,
          background: `linear-gradient(160deg, rgba(255,255,255,0.9), rgba(255,255,255,0.78))`,
          color: textHex,
          boxShadow: '0 36px 100px rgba(15, 23, 42, 0.34)',
          overflow: 'hidden',
          opacity: panelOpacity,
          transform: `translateY(${panelY}px)`,
        }}
      >
        {/* Panel gradient overlay */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `linear-gradient(135deg, ${accentHex}3D 0%, transparent 44%, rgba(255,255,255,0.4D) 100%)`,
            pointerEvents: 'none',
          }}
        />

        {/* Copy column */}
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {/* Kicker */}
          <p
            style={{
              margin: '0 0 12px',
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: accentHex,
              opacity: kickerOpacity,
              transform: `translateY(${kickerY}px)`,
            }}
          >
            {slide.kicker}
          </p>

          {/* Title */}
          <h1
            style={{
              margin: 0,
              fontSize: 44,
              lineHeight: 1.05,
              letterSpacing: '-0.04em',
              opacity: titleOpacity,
              transform: `translateY(${titleY}px)`,
            }}
          >
            {slide.title}
          </h1>

          {/* Bullets */}
          <ul
            style={{
              listStyle: 'none',
              margin: '26px 0 0',
              padding: 0,
              display: 'grid',
              gap: 14,
            }}
          >
            {slide.bullets.map((bullet, bulletIndex) => {
              const bStartFrame = bulletStartBase + (bulletIndex + 1) * bulletStagger;
              const bProgress = Math.min(
                1,
                Math.max(0, (localFrame - bStartFrame) / bulletDuration),
              );
              const bOpacity = interpolate(bProgress, [0, 1], [0, 1], {
                easing: POWER2_OUT,
              });
              const bX = interpolate(bProgress, [0, 1], [-26, 0], {
                easing: POWER2_OUT,
              });

              return (
                <li
                  key={bulletIndex}
                  style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'flex-start',
                    padding: '14px 16px',
                    borderRadius: 18,
                    background: canvasHex,
                    color: subtextHex,
                    fontSize: 22,
                    lineHeight: 1.35,
                    boxShadow: 'inset 0 0 0 1px rgba(148, 163, 184, 0.18)',
                    opacity: bOpacity,
                    transform: `translateX(${bX}px)`,
                  }}
                >
                  <span
                    style={{
                      flex: '0 0 10px',
                      width: 10,
                      height: 10,
                      marginTop: 10,
                      borderRadius: 999,
                      background: accentHex,
                      boxShadow: `0 0 0 6px ${accentHex}24`,
                    }}
                  />
                  {bullet}
                </li>
              );
            })}
          </ul>

          {/* Footer */}
          <div
            style={{
              marginTop: 'auto',
              padding: '18px 20px',
              borderRadius: 20,
              background: footerHex,
              opacity: footerOpacity,
              transform: `translateY(${footerY}px)`,
            }}
          >
            <span
              style={{
                display: 'block',
                marginBottom: 8,
                fontSize: 12,
                fontWeight: 800,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: accentHex,
              }}
            >
              {slide.language === 'zh-CN'
                ? '讲解旁白'
                : slide.language === 'es-ES'
                  ? 'Narracion'
                  : 'Narration'}
            </span>
            <p style={{ margin: 0, fontSize: 18, lineHeight: 1.5, color: subtextHex }}>
              {slide.narration}
            </p>
          </div>
        </div>

        {/* Media column */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 0,
          }}
        >
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              minHeight: 440,
              borderRadius: 28,
              overflow: 'hidden',
              background: `linear-gradient(160deg, ${accentHex}29, rgba(255,255,255,0.82))`,
              boxShadow: '0 24px 50px rgba(15, 23, 42, 0.16)',
              transform: `scale(${mediaScale})`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {slide.snapshotImage ? (
              <Img
                src={slide.snapshotImage}
                alt={slide.title}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
              />
            ) : (
              <>
                {/* Abstract background */}
                <div
                  style={{
                    position: 'absolute',
                    width: 300,
                    height: 300,
                    borderRadius: 999,
                    background: `radial-gradient(circle, ${accentHex} 0%, transparent 70%)`,
                    filter: 'blur(8px)',
                    opacity: 0.92,
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    inset: 18,
                    borderRadius: 24,
                    border: '1px solid rgba(255,255,255,0.35)',
                    backgroundImage:
                      'linear-gradient(rgba(255,255,255,0.34) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.34) 1px, transparent 1px)',
                    backgroundSize: '34px 34px',
                    opacity: 0.4,
                  }}
                />
                <div
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    maxWidth: '72%',
                    padding: '18px 22px',
                    borderRadius: 22,
                    background: 'rgba(255,255,255,0.72)',
                    backdropFilter: 'blur(10px)',
                    textAlign: 'center',
                    fontSize: 28,
                    lineHeight: 1.2,
                    fontWeight: 700,
                    color: textHex,
                  }}
                >
                  {slide.title}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Progress bar */}
      <div
        style={{
          position: 'absolute',
          left: 72,
          right: 72,
          bottom: 56,
          height: 8,
          borderRadius: 999,
          background: 'rgba(255,255,255,0.18)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            transformOrigin: 'left center',
            transform: `scaleX(${progressScale})`,
            background: `linear-gradient(90deg, #ffffff 0%, ${accentHex} 68%, ${accentHex}B3 100%)`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
