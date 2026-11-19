'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { TeacherAvatarSvg } from '@/components/teacher-avatar-svg';
import { useAudioMouthOpenness } from '@/lib/hooks/use-lip-sync';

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

interface OverlayOffset {
  x: number;
  y: number;
}

/** Keeps the dragged overlay fully inside its slide, never past its anchor. */
function clampOffset(
  parent: HTMLElement,
  element: HTMLElement,
  offset: OverlayOffset,
  margin = 16,
): OverlayOffset {
  const minX = -Math.max(0, parent.clientWidth - element.offsetWidth - margin);
  const minY = -Math.max(0, parent.clientHeight - element.offsetHeight - margin);
  return {
    x: Math.min(0, Math.max(minX, offset.x)),
    y: Math.min(0, Math.max(minY, offset.y)),
  };
}

export function TeacherAvatarSlideOverlay({
  name,
  accentColor,
  isSpeaking,
  audioElement = null,
  className,
}: TeacherAvatarSlideOverlayProps) {
  const { mouthOpenness, audioDriven } = useAudioMouthOpenness(audioElement, isSpeaking);
  const [offset, setOffset] = useState<OverlayOffset>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  // A collapsed slide panel (the stage can be shorter than the avatar on some
  // layouts) would otherwise paint a clipped avatar fragment on top of the
  // slide controls. Paint nothing there instead of a 16 px sliver.
  const [fitsSlide, setFitsSlide] = useState(true);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);

  const settleInsideSlide = useCallback(() => {
    const element = overlayRef.current;
    const parent = element?.parentElement;
    if (!parent) return;
    // While hidden there is no element to measure: fall back to the largest
    // avatar box (112x129) so the decision stays stable.
    const avatarWidth = element?.offsetWidth ?? 112;
    const avatarHeight = element?.offsetHeight ?? 129;
    const hasRoom = parent.clientHeight >= avatarHeight + 24 && parent.clientWidth >= avatarWidth + 16;
    setFitsSlide((current) => (current === hasRoom ? current : hasRoom));
    if (!hasRoom || !element) return;
    setOffset((current) => {
      const next = clampOffset(parent, element, current);
      return next.x === current.x && next.y === current.y ? current : next;
    });
  }, []);

  // A viewport or panel resize shrinks the slide under the dragged overlay:
  // pull it back inside instead of letting it drift out of the frame.
  useEffect(() => {
    const element = overlayRef.current;
    const parent = element?.parentElement;
    if (!parent) return undefined;
    settleInsideSlide();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => settleInsideSlide());
    observer.observe(parent);
    return () => observer.disconnect();
  }, [settleInsideSlide]);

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
    const element = overlayRef.current;
    const parent = element?.parentElement;
    if (!drag || !element || !parent) return;
    const next = clampOffset(parent, element, {
      x: drag.baseX + (event.clientX - drag.startX),
      y: drag.baseY + (event.clientY - drag.startY),
    });
    setOffset(next);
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

  if (!fitsSlide) return null;

  return (
    <div
      ref={overlayRef}
      className={`teacher-avatar-overlay teacher-avatar-overlay--slide ${className ?? ''}`.trim()}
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
      data-avatar-speaking={isSpeaking ? 'true' : 'false'}
      data-avatar-mouth-source={audioDriven ? 'audio' : 'idle'}
    >
      <TeacherAvatarSvg
        name={name}
        accentColor={accentColor}
        mouthOpenness={mouthOpenness}
        mouthSource={audioDriven ? 'audio' : 'idle'}
        size={112}
        showLabel={false}
      />
    </div>
  );
}
