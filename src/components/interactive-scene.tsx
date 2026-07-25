'use client';

import { useMemo, useRef, useCallback } from 'react';
import type { InteractiveScene } from '@/lib/types';

interface InteractiveSceneViewerProps {
  scene: InteractiveScene;
  visible: boolean;
  onClose?: () => void;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
}

const INTERACTIVE_LABELS: Record<string, Record<string, string>> = {
  'zh-CN': {
    title: '互动实验',
    close: '关闭',
    narration: '旁白',
    sandboxTip: '此为沙箱实验环境',
  },
  'en-US': {
    title: 'Interactive Experiment',
    close: 'Close',
    narration: 'Narration',
    sandboxTip: 'Sandbox environment',
  },
  'es-ES': {
    title: 'Experimento Interactivo',
    close: 'Cerrar',
    narration: 'Narración',
    sandboxTip: 'Entorno de sandbox',
  },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function buildSrcdoc(scene: InteractiveScene): string {
  const safeTitle = escapeHtml(scene.title ?? 'Interactive');
  const htmlContent = scene.htmlContent ?? '<p>No content</p>';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: system-ui, -apple-system, sans-serif;
    padding: 16px;
    color: #1e293b;
    background: #fff;
    line-height: 1.6;
  }
  h1.scene-title { font-size: 14px; font-weight: 600; margin-bottom: 12px; }
</style>
</head>
<body>
<h1 class="scene-title">${safeTitle}</h1>
${htmlContent}
</body>
</html>`;
}

export function InteractiveSceneViewer({
  scene,
  visible,
  onClose,
  language = 'en-US',
}: InteractiveSceneViewerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const labels = INTERACTIVE_LABELS[language] ?? INTERACTIVE_LABELS['en-US'];

  const srcdoc = useMemo(() => buildSrcdoc(scene), [scene]);

  const handleClose = useCallback(() => onClose?.(), [onClose]);

  if (!visible) return null;

  return (
    <div className="interactive-scene-viewer">
      <div className="interactive-header">
        <span className="interactive-title">{scene.title ?? labels.title}</span>
        <button className="interactive-close" onClick={handleClose}>
          {labels.close}
        </button>
      </div>
      <iframe
        ref={iframeRef}
        className="interactive-scene-frame"
        sandbox="allow-scripts allow-modals"
        srcDoc={srcdoc}
        title={scene.title ?? labels.title}
      />
      {scene.narration && (
        <div className="interactive-narration">
          <span className="interactive-narration-label">{labels.narration}:</span>
          {scene.narration}
        </div>
      )}
      <style>{`
        .interactive-scene-viewer {
          display: flex;
          flex-direction: column;
          height: 100%;
          border-radius: var(--radius-xl);
          border: 1px solid var(--line);
          background: var(--color-surface);
          overflow: hidden;
          box-shadow: var(--shadow-soft);
        }
        .interactive-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          border-bottom: 1px solid var(--line, #e2e8f0);
          background: var(--color-surface, #f8fafc);
          flex-shrink: 0;
        }
        .interactive-title { font-size: 13px; font-weight: 600; }
        .interactive-close {
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid var(--line, #e2e8f0);
          background: transparent;
          color: var(--color-text-secondary, #64748b);
          font-size: 12px;
          cursor: pointer;
        }
        .interactive-close:hover {
          border-color: var(--color-brand, #6366f1);
          color: var(--color-brand, #6366f1);
        }
        .interactive-scene-frame {
          flex: 1;
          min-height: 0;
          border: none;
          width: 100%;
        }
        .interactive-narration {
          padding: 10px 14px;
          background: var(--color-surface-tint, rgba(99, 102, 241, 0.06));
          border-top: 1px solid var(--line, #e2e8f0);
          font-size: 13px;
          line-height: 1.6;
          color: var(--color-text-secondary, #64748b);
          flex-shrink: 0;
        }
        .interactive-narration-label {
          font-weight: 600;
          color: var(--color-brand, #6366f1);
          margin-right: 6px;
        }
      `}</style>
    </div>
  );
}
