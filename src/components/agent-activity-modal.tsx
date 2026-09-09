'use client';

import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AgentTraceTimeline } from '@/components/agent-trace-timeline';
import type { AgentRun, AgentTraceEventType, GeneratedAgent } from '@/lib/types';
import { ChevronLeft, ChevronRight } from '@/components/ui/icons';
import { useOverlayDialog } from '@/lib/hooks/use-overlay-dialog';

interface AgentActivityModalProps {
  open: boolean;
  onClose: () => void;
  run: AgentRun;
  agent?: GeneratedAgent;
  turnIndex: number;
  totalTurns: number;
  onPrevTurn?: () => void;
  onNextTurn?: () => void;
  onOpenReviewPage?: () => void;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  eventLabels: Record<AgentTraceEventType, string>;
}

function roleBadgeLabel(role: string, language: string) {
  if (role === 'teacher') return language === 'zh-CN' ? '教师' : language === 'es-ES' ? 'Profesor' : 'Teacher';
  if (role === 'assistant') return language === 'zh-CN' ? '助教' : language === 'es-ES' ? 'Asistente' : 'Assistant';
  return language === 'zh-CN' ? '学生' : language === 'es-ES' ? 'Estudiante' : 'Student';
}

function statusLabel(status: AgentRun['status'], language: string) {
  if (status === 'running') return language === 'zh-CN' ? '运行中' : language === 'es-ES' ? 'En ejecución' : 'Running';
  if (status === 'failed') return language === 'zh-CN' ? '失败' : language === 'es-ES' ? 'Fallido' : 'Failed';
  return language === 'zh-CN' ? '完成' : language === 'es-ES' ? 'Completado' : 'Completed';
}

function turnLabel(turnIndex: number, totalTurns: number, language: string) {
  const zh = `第 ${turnIndex + 1} 轮，共 ${totalTurns} 轮`;
  const es = `Turno ${turnIndex + 1} de ${totalTurns}`;
  const en = `Turn ${turnIndex + 1} of ${totalTurns}`;
  return language === 'zh-CN' ? zh : language === 'es-ES' ? es : en;
}

export function AgentActivityModal({
  open,
  onClose,
  run,
  agent,
  turnIndex,
  totalTurns,
  onPrevTurn,
  onNextTurn,
  onOpenReviewPage,
  language,
  eventLabels,
}: AgentActivityModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useOverlayDialog({
    open,
    containerRef: panelRef,
    initialFocusRef: closeButtonRef,
    onClose,
  });

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && onPrevTurn) {
        e.preventDefault();
        onPrevTurn();
      }
      if (e.key === 'ArrowRight' && onNextTurn) {
        e.preventDefault();
        onNextTurn();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, onPrevTurn, onNextTurn]);

  const text = language === 'zh-CN'
    ? {
        title: '智能体轨迹',
        openReview: '打开完整回顾页',
        close: '关闭',
      }
    : language === 'es-ES'
      ? {
          title: 'Trazas del agente',
          openReview: 'Abrir página de revisión',
          close: 'Cerrar',
        }
      : {
          title: 'Agent trace',
          openReview: 'Open full review page',
          close: 'Close',
        };

  return (
    <AnimatePresence>
      {open ? (
        <div className="cr-agent-modal" role="dialog" aria-modal="true" aria-label={text.title}>
          <motion.button
            type="button"
            className="cr-agent-modal__backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          <motion.div
            ref={panelRef}
            className="cr-agent-modal__panel"
            tabIndex={-1}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
          >
            <div className="cr-agent-modal__header">
              <div className="cr-agent-modal__agent-info">
                <div
                  className="cr-agent-modal__avatar"
                  style={{ backgroundColor: agent?.accentColor || '#6b7280' }}
                >
                  {(agent?.name || run.speaker || '?').charAt(0).toUpperCase()}
                </div>
                <div>
                  <strong>{agent?.name || run.speaker}</strong>
                  <div className="cr-agent-modal__badges">
                    <span className="cr-agent-modal__role" style={{ borderColor: agent?.accentColor }}>
                      {roleBadgeLabel(run.role, language)}
                    </span>
                    <span className={`cr-agent-modal__status cr-agent-modal__status--${run.status}`}>
                      {statusLabel(run.status, language)}
                    </span>
                    <span className="cr-agent-modal__turn">
                      {turnLabel(turnIndex, totalTurns, language)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="cr-agent-modal__body">
              <AgentTraceTimeline events={run.events} language={language} eventLabels={eventLabels} />
            </div>

            <div className="cr-agent-modal__footer">
              <div className="cr-agent-modal__nav">
                <button
                  type="button"
                  className="cr-agent-modal__nav-btn"
                  onClick={onPrevTurn}
                  disabled={!onPrevTurn || turnIndex === 0}
                >
                  <ChevronLeft size={14} />
                  {language === 'zh-CN' ? '上一轮' : language === 'es-ES' ? 'Anterior' : 'Previous'}
                </button>
                <button
                  type="button"
                  className="cr-agent-modal__nav-btn"
                  onClick={onNextTurn}
                  disabled={!onNextTurn || turnIndex >= totalTurns - 1}
                >
                  {language === 'zh-CN' ? '下一轮' : language === 'es-ES' ? 'Siguiente' : 'Next'}
                  <ChevronRight size={14} />
                </button>
              </div>
              <div className="cr-agent-modal__actions">
                {onOpenReviewPage && (
                  <button
                    type="button"
                    className="cr-agent-modal__review-link"
                    onClick={onOpenReviewPage}
                  >
                    {text.openReview}
                  </button>
                )}
                <button
                  ref={closeButtonRef}
                  type="button"
                  className="cr-agent-modal__close"
                  onClick={onClose}
                >
                  {text.close}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
