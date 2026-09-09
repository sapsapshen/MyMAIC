/**
 * TeacherAvatarLayer — bottom-right female instructor portrait for Remotion.
 * Uses the reference photo + audio-driven mouth overlay.
 */

import React from 'react';
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import { FEMALE_TEACHER_AVATAR_STATIC } from '../../../lib/teacher-avatar';
import { TeacherMouthOverlay } from '../../teacher-avatar-svg';
import type { SlideData, TeacherAvatarProps } from './types';
import { clampOpenness } from '../../../lib/lip-sync';

interface TeacherAvatarLayerProps {
  slides: SlideData[];
  teacher: TeacherAvatarProps;
}

function resolveMouthOpenness(slides: SlideData[], globalFrame: number): number {
  for (const slide of slides) {
    const audioStart = slide.audioStartFrame;
    const audioEnd = audioStart + slide.audioDurationFrames;
    if (globalFrame < audioStart || globalFrame >= audioEnd) {
      continue;
    }

    const lipSync = slide.lipSyncOpenness;
    if (!lipSync || lipSync.length === 0) {
      return 0;
    }

    const localFrame = globalFrame - audioStart;
    const exact = Math.min(lipSync.length - 1, Math.max(0, localFrame));
    const i0 = Math.floor(exact);
    const i1 = Math.min(lipSync.length - 1, i0 + 1);
    const t = exact - i0;
    const a = lipSync[i0] ?? 0;
    const b = lipSync[i1] ?? a;
    return clampOpenness(a + (b - a) * t);
  }

  return 0;
}

export const TeacherAvatarLayer: React.FC<TeacherAvatarLayerProps> = ({
  slides,
  teacher,
}) => {
  const frame = useCurrentFrame();
  const mouthOpenness = resolveMouthOpenness(slides, frame);
  const width = 144;
  const height = Math.round(width * 410 / 356);

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute',
          right: 24,
          bottom: 24,
          width,
          height,
          borderRadius: 26,
          overflow: 'hidden',
          background: 'rgba(255, 255, 255, 0.96)',
          border: `1.5px solid ${teacher.accentColor}55`,
          boxShadow: '0 16px 36px rgba(15, 23, 42, 0.28)',
        }}
      >
        <Img
          src={staticFile(FEMALE_TEACHER_AVATAR_STATIC)}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center',
          }}
        />
        <TeacherMouthOverlay mouthOpenness={mouthOpenness} uid="remotion-teacher" />
      </div>
    </AbsoluteFill>
  );
};
