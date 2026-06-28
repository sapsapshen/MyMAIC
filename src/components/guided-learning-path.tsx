'use client';

import { useMemo } from 'react';
import type { LearningPath, LearningPathNode } from '@/lib/types';

interface GuidedLearningPathProps {
  path: LearningPath;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  onNodeClick?: (node: LearningPathNode) => void;
  onCheckpointConfirm?: (node: LearningPathNode, passed: boolean) => void;
  compact?: boolean;
}

function getTypeLabel(node: LearningPathNode, language: GuidedLearningPathProps['language']) {
  if (node.type === 'checkpoint') {
    return language === 'es-ES' ? 'Control' : language === 'en-US' ? 'Checkpoint' : '检查点';
  }
  if (node.type === 'quiz') {
    return language === 'es-ES' ? 'Quiz' : language === 'en-US' ? 'Quiz' : '测验';
  }
  if (node.type === 'branch') {
    return language === 'es-ES' ? 'Rama' : language === 'en-US' ? 'Branch' : '分支';
  }
  return language === 'es-ES' ? 'Contenido' : language === 'en-US' ? 'Content' : '内容';
}

export function GuidedLearningPath({ path, language, onNodeClick, onCheckpointConfirm, compact }: GuidedLearningPathProps) {
  const progress = useMemo(() => {
    const completed = path.nodes.filter((n) => n.status === 'completed').length;
    return {
      completed,
      total: path.nodes.length,
      percent: path.nodes.length > 0 ? Math.round((completed / path.nodes.length) * 100) : 0,
    };
  }, [path.nodes]);

  const copy = {
    title: language === 'es-ES' ? 'Ruta de aprendizaje' : language === 'en-US' ? 'Learning path' : '学习路径',
    completed: language === 'es-ES' ? 'completado' : language === 'en-US' ? 'completed' : '完成',
    available: language === 'es-ES' ? 'Disponible' : language === 'en-US' ? 'Available' : '可进入',
    locked: language === 'es-ES' ? 'Bloqueado' : language === 'en-US' ? 'Locked' : '未解锁',
    understood: language === 'es-ES' ? 'Entendido' : language === 'en-US' ? 'Understood' : '已理解',
    review: language === 'es-ES' ? 'Repasar' : language === 'en-US' ? 'Review' : '复习',
  };

  if (path.nodes.length === 0) return null;

  return (
    <div className={`glp${compact ? ' glp--compact' : ''}`}>
      {!compact && (
        <div className="glp__header">
          <h3>{copy.title}</h3>
          <span>{progress.completed}/{progress.total} {copy.completed}</span>
        </div>
      )}

      <div className="glp__progress" aria-hidden="true">
        <div className="glp__progress-fill" style={{ width: `${progress.percent}%` }} />
      </div>

      <div className="glp__list">
        {path.nodes.map((node, index) => {
          const isCurrent = path.currentNodeId === node.nodeId;
          const isLocked = node.status === 'locked';
          const isCompleted = node.status === 'completed';
          const hasCheckpointActions = node.type === 'checkpoint' && node.status === 'available' && onCheckpointConfirm;
          const statusLabel = isCompleted ? copy.completed : isLocked ? copy.locked : copy.available;

          return (
            <div key={node.nodeId} className="glp__row">
              <div className="glp__rail" aria-hidden="true">
                <span
                  className={`glp__dot${
                    isCompleted ? ' glp__dot--completed' : isLocked ? ' glp__dot--locked' : ' glp__dot--available'
                  }${isCurrent ? ' glp__dot--current' : ''}`}
                >
                  {isCompleted ? <span className="glp__dot-check" /> : index + 1}
                </span>
                {index < path.nodes.length - 1 ? <span className={`glp__line${isCompleted ? ' glp__line--completed' : ''}`} /> : null}
              </div>

              {hasCheckpointActions ? (
                <div className={`glp__card glp__card--static${isCurrent ? ' glp__card--current' : ''}`}>
                  <div className="glp__card-top">
                    <strong>{node.title}</strong>
                    <span className="glp__type">{getTypeLabel(node, language)}</span>
                  </div>
                  <div className="glp__card-bottom">
                    <span className="glp__status">{statusLabel}</span>
                    <div className="glp__actions">
                      <button
                        type="button"
                        className="glp__action glp__action--primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCheckpointConfirm(node, true);
                        }}
                      >
                        {copy.understood}
                      </button>
                      <button
                        type="button"
                        className="glp__action"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCheckpointConfirm(node, false);
                        }}
                      >
                        {copy.review}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!isLocked) {
                      onNodeClick?.(node);
                    }
                  }}
                  disabled={isLocked}
                  className={`glp__card${isCurrent ? ' glp__card--current' : ''}${isLocked ? ' glp__card--locked' : ''}`}
                >
                  <div className="glp__card-top">
                    <strong>{node.title}</strong>
                    <span className="glp__type">{getTypeLabel(node, language)}</span>
                  </div>
                  <div className="glp__card-bottom">
                    <span className="glp__status">{statusLabel}</span>
                  </div>
                </button>
              )}
            </div>
          );
        })}
      </div>

      <style jsx>{`
        .glp {
          display: grid;
          gap: ${compact ? '12px' : '16px'};
          padding: ${compact ? '0' : '2px'};
        }

        .glp__header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .glp__header h3 {
          margin: 0;
          font-size: 0.95rem;
          font-weight: 700;
          color: var(--text);
        }

        .glp__header span,
        .glp__status {
          color: var(--text-secondary);
          font-size: 0.78rem;
        }

        .glp__progress {
          height: 8px;
          overflow: hidden;
          border-radius: 999px;
          background: color-mix(in srgb, var(--surface) 76%, var(--bg) 24%);
          border: 1px solid color-mix(in srgb, var(--line) 80%, transparent);
        }

        .glp__progress-fill {
          height: 100%;
          border-radius: inherit;
          background: linear-gradient(90deg, var(--brand), color-mix(in srgb, var(--brand) 72%, white 28%));
          transition: width 260ms ease;
        }

        .glp__list {
          display: grid;
          gap: ${compact ? '10px' : '12px'};
        }

        .glp__row {
          display: grid;
          grid-template-columns: 28px minmax(0, 1fr);
          gap: 12px;
          align-items: stretch;
        }

        .glp__rail {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }

        .glp__dot {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 0.78rem;
          font-weight: 700;
          border: 1px solid var(--line);
          background: color-mix(in srgb, var(--surface) 88%, var(--bg) 12%);
          color: var(--text-secondary);
        }

        .glp__dot--available {
          color: var(--brand);
          border-color: color-mix(in srgb, var(--brand) 34%, var(--line) 66%);
        }

        .glp__dot--completed {
          background: color-mix(in srgb, var(--journey-accent, var(--brand)) 18%, var(--surface) 82%);
          border-color: color-mix(in srgb, var(--journey-accent, var(--brand)) 42%, var(--line) 58%);
          color: var(--text);
        }

        .glp__dot-check {
          width: 11px;
          height: 7px;
          border-left: 2px solid currentColor;
          border-bottom: 2px solid currentColor;
          transform: translateY(-1px) rotate(-45deg);
        }

        .glp__dot--locked {
          opacity: 0.72;
        }

        .glp__dot--current {
          box-shadow: 0 0 0 4px color-mix(in srgb, var(--brand) 14%, transparent);
        }

        .glp__line {
          width: 1px;
          flex: 1;
          min-height: 22px;
          background: color-mix(in srgb, var(--line) 88%, transparent);
        }

        .glp__line--completed {
          background: color-mix(in srgb, var(--journey-accent, var(--brand)) 56%, var(--line) 44%);
        }

        .glp__card {
          display: grid;
          gap: 10px;
          width: 100%;
          padding: ${compact ? '12px' : '14px'};
          border-radius: 18px;
          border: 1px solid var(--line);
          background: color-mix(in srgb, var(--surface) 94%, var(--bg) 6%);
          color: var(--text);
          text-align: left;
          transition: border-color var(--motion-base) ease, transform var(--motion-fast, 160ms) ease, background var(--motion-base) ease;
        }

        .glp__card--static {
          cursor: default;
        }

        .glp__card:not(.glp__card--static):not(.glp__card--locked):hover {
          transform: translateY(-1px);
          border-color: var(--line-strong);
          background: color-mix(in srgb, var(--surface) 86%, var(--brand-soft) 14%);
        }

        .glp__card--current {
          border-color: color-mix(in srgb, var(--brand) 42%, var(--line) 58%);
          background: color-mix(in srgb, var(--surface) 84%, var(--brand-soft) 16%);
        }

        .glp__card--locked {
          cursor: not-allowed;
          opacity: 0.75;
        }

        .glp__card-top,
        .glp__card-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .glp__card-top {
          align-items: start;
        }

        .glp__card strong {
          font-size: ${compact ? '0.9rem' : '0.96rem'};
          line-height: 1.4;
        }

        .glp__type {
          flex: 0 0 auto;
          padding: 4px 9px;
          border-radius: 999px;
          border: 1px solid color-mix(in srgb, var(--line) 82%, transparent);
          background: color-mix(in srgb, var(--surface) 74%, var(--bg) 26%);
          color: var(--text-secondary);
          font-size: 0.72rem;
          white-space: nowrap;
        }

        .glp__actions {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .glp__action {
          min-height: 32px;
          padding: 0 12px;
          border-radius: 999px;
          border: 1px solid var(--line);
          background: transparent;
          color: var(--text);
          cursor: pointer;
        }

        .glp__action--primary {
          background: var(--brand);
          border-color: var(--brand);
          color: var(--brand-contrast);
        }

        @media (max-width: 720px) {
          .glp__card-top,
          .glp__card-bottom {
            flex-direction: column;
            align-items: start;
          }
        }
      `}</style>
    </div>
  );
}
