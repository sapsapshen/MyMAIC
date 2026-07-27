'use client';

import { TeacherAvatarSvg } from '@/components/teacher-avatar-svg';
import { useSpeakingMouthOpenness } from '@/lib/hooks/use-lip-sync';

interface TeacherAvatarOverlayProps {
  name: string;
  accentColor: string;
  className?: string;
}

interface TeacherAvatarSlideOverlayProps extends TeacherAvatarOverlayProps {
  isSpeaking: boolean;
}

export function TeacherAvatarSlideOverlay({
  name,
  accentColor,
  isSpeaking,
  className,
}: TeacherAvatarSlideOverlayProps) {
  const mouthOpenness = useSpeakingMouthOpenness(isSpeaking);

  return (
    <div className={`teacher-avatar-overlay teacher-avatar-overlay--slide ${className ?? ''}`} aria-hidden="true">
      <TeacherAvatarSvg
        name={name}
        accentColor={accentColor}
        mouthOpenness={mouthOpenness}
        size={112}
        showLabel={false}
      />
    </div>
  );
}
