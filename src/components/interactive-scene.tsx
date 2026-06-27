'use client';

import { useEffect, useRef } from 'react';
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

export function InteractiveSceneViewer({
  scene,
  visible,
  onClose,
  language = 'en-US',
}: InteractiveSceneViewerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const labels = INTERACTIVE_LABELS[language] ?? INTERACTIVE_LABELS['en-US'];

  useEffect(() => {
    if (!visible || !hostRef.current) return;

    const shadow = hostRef.current.attachShadow({ mode: 'open' });

    const wrapper = document.createElement('div');
    wrapper.className = 'interactive-wrapper';
    wrapper.style.cssText = `
      display: flex;
      flex-direction: column;
      height: 100%;
      font-family: var(--font-sans, system-ui, sans-serif);
      background: var(--color-bg, #fff);
      color: var(--color-text, #1e293b);
    `;

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      * { box-sizing: border-box; margin: 0; padding: 0; }
      .interactive-wrapper {
        display: flex;
        flex-direction: column;
        height: 100%;
        background: var(--color-bg, #fff);
        color: var(--color-text, #1e293b);
        font-family: var(--font-sans, system-ui, sans-serif);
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
      .interactive-content {
        flex: 1;
        overflow: auto;
        padding: 16px;
      }
      .interactive-narration {
        margin-top: 12px;
        padding: 10px 14px;
        background: var(--color-surface-tint, rgba(99, 102, 241, 0.06));
        border-left: 3px solid var(--color-brand, #6366f1);
        border-radius: 0 6px 6px 0;
        font-size: 13px;
        line-height: 1.6;
        color: var(--color-text-secondary, #64748b);
      }
      .interactive-narration-label {
        font-weight: 600;
        color: var(--color-brand, #6366f1);
        margin-right: 6px;
      }
    `;

    const header = document.createElement('div');
    header.className = 'interactive-header';
    header.innerHTML = `
      <span class="interactive-title">${scene.title ?? 'Interactive'}</span>
      <button class="interactive-close" data-action="close">${labels.close}</button>
    `;
    header.querySelector('[data-action="close"]')?.addEventListener('click', () => onClose?.());

    const content = document.createElement('div');
    content.className = 'interactive-content';
    content.innerHTML = scene.htmlContent ?? '<p>No content</p>';

    const container = document.createElement('div');
    container.appendChild(styleEl);
    container.appendChild(header);
    container.appendChild(content);

    if (scene.narration) {
      const narration = document.createElement('div');
      narration.className = 'interactive-narration';
      narration.innerHTML = `<span class="interactive-narration-label">${labels.narration}:</span>${scene.narration}`;
      content.appendChild(narration);
    }

    wrapper.appendChild(container);
    shadow.appendChild(wrapper);

    return () => {
      shadow.innerHTML = '';
    };
  }, [visible, scene, labels, onClose]);

  if (!visible) return null;

  return (
    <div className="interactive-scene-viewer">
      <div ref={hostRef} className="interactive-scene-host" />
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
        .interactive-scene-host {
          flex: 1;
          min-height: 0;
        }
      `}</style>
    </div>
  );
}
