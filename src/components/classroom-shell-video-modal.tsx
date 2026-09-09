import { useRef, type RefObject } from 'react';
import { useOverlayDialog } from '@/lib/hooks/use-overlay-dialog';

interface ClassroomShellVideoModalProps {
  ui: Record<string, string>;
  generatedVideoUrl?: string;
  canDownloadGeneratedVideo?: boolean;
  isVideoModalOpen: boolean;
  videoRef?: RefObject<HTMLVideoElement | null>;
  onClose: () => void;
}

export function ClassroomShellVideoModal({
  ui,
  generatedVideoUrl,
  canDownloadGeneratedVideo,
  isVideoModalOpen,
  videoRef,
  onClose,
}: ClassroomShellVideoModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useOverlayDialog({
    open: Boolean(generatedVideoUrl && isVideoModalOpen),
    containerRef: panelRef,
    initialFocusRef: closeButtonRef,
    onClose,
  });

  if (!generatedVideoUrl || !isVideoModalOpen) {
    return null;
  }

  return (
    <div className="cr-video-modal" role="dialog" aria-modal="true" aria-label={ui.generatedVideo}>
      <button
        type="button"
        className="cr-video-modal__backdrop"
        aria-label={ui.closeVideo}
        onClick={onClose}
      />
      <div ref={panelRef} className="cr-video-modal__panel" tabIndex={-1}>
        <div className="cr-video-modal__head">
          <strong>{ui.generatedVideo}</strong>
          <div className="cr-video-modal__actions">
            {canDownloadGeneratedVideo ? (
              <a
                className="cr-btn cr-btn--primary"
                href={`${generatedVideoUrl}${generatedVideoUrl.includes('?') ? '&' : '?'}download=1`}
                download
              >
                {ui.downloadVideo}
              </a>
            ) : null}
            <button ref={closeButtonRef} type="button" className="cr-btn" onClick={onClose}>
              {ui.closeVideo}
            </button>
          </div>
        </div>
        <video ref={videoRef} src={generatedVideoUrl} controls autoPlay className="cr-video-player" preload="metadata" />
      </div>
    </div>
  );
}
