'use client';

import { Excalidraw } from '@excalidraw/excalidraw';
import type { ThemeId } from '@/lib/store/theme';

interface WhiteboardPanelProps {
  /** Human-readable title for the whiteboard session */
  title?: string;
  /** Whether the panel is visible */
  visible: boolean;
  /** Called when whiteboard state changes */
  onClose?: () => void;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  themeId?: ThemeId;
}

const UI_LABELS: Record<string, Record<string, string>> = {
  'zh-CN': { title: '共享白板', clear: '清空', close: '关闭' },
  'en-US': { title: 'Shared Whiteboard', clear: 'Clear', close: 'Close' },
  'es-ES': { title: 'Pizarra Compartida', clear: 'Limpiar', close: 'Cerrar' },
};

export function WhiteboardPanel({
  title,
  visible,
  onClose,
  language = 'en-US',
  themeId = 'vivid',
}: WhiteboardPanelProps) {
  const labels = UI_LABELS[language] ?? UI_LABELS['en-US'];
  const highContrastMode = themeId === 'high-contrast';

  if (!visible) return null;

  return (
    <div className="whiteboard-panel">
      <div className="whiteboard-panel__header">
        <span className="whiteboard-panel__title">
          {title || labels.title}
        </span>
        <div className="whiteboard-panel__actions">
          {onClose && (
            <button
              className="whiteboard-panel__btn whiteboard-panel__btn--close"
              onClick={onClose}
              type="button"
            >
              {labels.close}
            </button>
          )}
        </div>
      </div>

      <div className="whiteboard-panel__canvas">
        {highContrastMode ? (
          <div className="whiteboard-panel__monochrome-notice" role="status">
            <strong>高对比度模式已隐藏画布</strong>
            <span>切换到标准主题后可继续编辑白板。</span>
          </div>
        ) : (
          <Excalidraw
            initialData={{ elements: [] }}
            theme="light"
            zenModeEnabled={false}
            viewModeEnabled={false}
          />
        )}
      </div>

      <style>{`
        .whiteboard-panel {
          display: flex;
          flex-direction: column;
          height: 100%;
          border-radius: var(--radius-xl);
          border: 1px solid var(--line);
          background: var(--color-surface);
          overflow: hidden;
          box-shadow: var(--shadow-soft);
        }

        .whiteboard-panel__header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 10px 14px;
          border-bottom: 1px solid var(--line);
          background: var(--color-surface);
          flex-shrink: 0;
        }

        .whiteboard-panel__title {
          font-size: 13px;
          font-weight: 600;
          color: var(--color-text);
          letter-spacing: -0.01em;
        }

        .whiteboard-panel__actions {
          display: flex;
          gap: 8px;
        }

        .whiteboard-panel__btn {
          min-height: 30px;
          padding: 5px 12px;
          border-radius: 999px;
          border: 1px solid var(--line);
          background: var(--color-surface);
          color: var(--color-text-secondary);
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          transition: border-color var(--motion-base) ease,
                      color var(--motion-base) ease;
        }

        .whiteboard-panel__btn:hover {
          border-color: var(--color-brand);
          color: var(--color-brand);
        }

        .whiteboard-panel__canvas {
          flex: 1;
          min-height: 0;
          overflow: hidden;
          background: var(--color-bg);
        }

        .whiteboard-panel__monochrome-notice {
          display: grid;
          min-height: 14rem;
          place-content: center;
          gap: 0.5rem;
          padding: 2rem;
          background: #fff;
          color: #000;
          text-align: center;
        }

        .whiteboard-panel__monochrome-notice strong,
        .whiteboard-panel__monochrome-notice span {
          color: inherit;
        }

        .whiteboard-panel__canvas .excalidraw {
          width: 100%;
          height: 100%;
          border-radius: 0;
          border: none;
        }

        /* Dark theme adjustments */
        [data-theme="dark"] .whiteboard-panel__canvas {
          background: #0f0f1a;
        }

        [data-theme="dark"] .whiteboard-panel {
          border-color: rgba(255, 255, 255, 0.08);
        }

        [data-theme="dark"] .whiteboard-panel__header {
          background: #1a1a2e;
          border-color: rgba(255, 255, 255, 0.08);
        }

        /* Classic theme adjustments */
        [data-theme="classic"] .whiteboard-panel__canvas {
          background: #f5f0e8;
        }

        [data-theme="classic"] .whiteboard-panel {
          border-color: rgba(61, 52, 40, 0.12);
        }
      `}</style>
    </div>
  );
}

