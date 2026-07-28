'use client';

import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { TeacherAvatarSvg } from '@/components/teacher-avatar-svg';
import { useAudioMouthOpenness, useSpeakingMouthOpenness } from '@/lib/hooks/use-lip-sync';

interface TeacherAvatarOverlayProps {
  name: string;
  accentColor: string;
  className?: string;
}

interface TeacherAvatarSlideOverlayProps extends TeacherAvatarOverlayProps {
  isSpeaking: boolean;
  speechBoundary?: number;
  audioElement?: HTMLAudioElement | null;
}

export function TeacherAvatarSlideOverlay({
  name,
  accentColor,
  isSpeaking,
  speechBoundary = 0,
  audioElement = null,
  className,
}: TeacherAvatarSlideOverlayProps) {
  const fallbackMouthOpenness = useSpeakingMouthOpenness(isSpeaking, speechBoundary);
  const audioMouthOpenness = useAudioMouthOpenness(audioElement, isSpeaking);
  const mouthOpenness = audioElement ? audioMouthOpenness : fallbackMouthOpenness;
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // Pointer capture can be unavailable for synthetic assistive events, but
    // dragging should still work while the pointer remains over the avatar.
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // No-op: onPointerMove still provides a usable drag fallback.
    }
    dragRef.current = { startX: event.clientX, startY: event.clientY, baseX: offset.x, baseY: offset.y };
    setIsDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = overlayRef.current;
    const parent = el?.parentElement;
    if (!drag || !el || !parent) return;
    // The overlay is anchored at right/bottom 16px; clamp so it stays inside the slide area.
    const margin = 16;
    const minX = -(parent.clientWidth - el.offsetWidth - margin);
    const minY = -(parent.clientHeight - el.offsetHeight - margin);
    const nextX = Math.max(minX, Math.min(margin, drag.baseX + (event.clientX - drag.startX)));
    const nextY = Math.max(minY, Math.min(margin, drag.baseY + (event.clientY - drag.startY)));
    setOffset({ x: nextX, y: nextY });
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // See the pointer-capture fallback in handlePointerDown.
    }
    dragRef.current = null;
    setIsDragging(false);
  };

  return (
    <div
      ref={overlayRef}
      className={`teacher-avatar-overlay teacher-avatar-overlay--slide ${className ?? ''}`}
      style={{
        transform: `translate(${offset.x}px, ${offset.y}px)`,
        pointerEvents: 'auto',
        cursor: isDragging ? 'grabbing' : 'grab',
        touchAction: 'none',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      role="img"
      aria-label={name}
    >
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
