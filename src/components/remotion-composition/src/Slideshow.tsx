/**
 * Slideshow — top-level Remotion composition that sequences all slides.
 *
 * Replaces the HyperFrames HTML composition where GSAP timelines controlled
 * visibility of multiple <section> elements. Here we simply render each
 * SlideScene for its designated frame range.
 */

import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile } from 'remotion';
import type { SlideshowProps } from './types';
import { SlideScene } from './SlideScene';
import { TeacherAvatarLayer } from './TeacherAvatarLayer';

export const Slideshow: React.FC<SlideshowProps> = ({
  slides,
  teacher,
}) => {
  return (
    <AbsoluteFill
      style={{
        background:
          'radial-gradient(circle at 15% 20%, rgba(59, 130, 246, 0.22), transparent 28%), ' +
          'radial-gradient(circle at 80% 18%, rgba(14, 165, 233, 0.18), transparent 24%), ' +
          'linear-gradient(160deg, #020617 0%, #0f172a 48%, #111827 100%)',
        fontFamily:
          "ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        color: '#f8fafc',
      }}
    >
      {/* Stage noise overlay */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.08,
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.14) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Stage orbs */}
      <div
        style={{
          position: 'absolute',
          width: 440,
          height: 440,
          borderRadius: 999,
          filter: 'blur(20px)',
          opacity: 0.28,
          background:
            'radial-gradient(circle, rgba(56, 189, 248, 0.95) 0%, rgba(14, 165, 233, 0.18) 45%, transparent 72%)',
          top: -120,
          right: -40,
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: 440,
          height: 440,
          borderRadius: 999,
          filter: 'blur(20px)',
          opacity: 0.28,
          background:
            'radial-gradient(circle, rgba(251, 146, 60, 0.85) 0%, rgba(249, 115, 22, 0.14) 48%, transparent 72%)',
          bottom: -170,
          left: -80,
        }}
      />

      {/* Slides */}
      {slides.map((slide) => (
        <Sequence
          key={slide.id}
          from={slide.startFrame}
          durationInFrames={slide.durationFrames}
        >
          <SlideScene slide={slide} />
        </Sequence>
      ))}

      {/* Audio tracks */}
      {slides.map((slide) => {
        if (!slide.audioSrc || slide.audioDurationFrames <= 0) {
          return null;
        }

        const audioDurationFrames = Math.min(slide.audioDurationFrames, slide.durationFrames);

        return (
          <Sequence
            key={`${slide.id}-audio`}
            from={slide.startFrame}
            durationInFrames={audioDurationFrames}
            layout="none"
          >
            <Audio
              src={staticFile(slide.audioSrc)}
              trimAfter={audioDurationFrames}
              volume={1}
            />
          </Sequence>
        );
      })}
      {teacher ? (
        <TeacherAvatarLayer slides={slides} teacher={teacher} />
      ) : null}
    </AbsoluteFill>
  );
};
