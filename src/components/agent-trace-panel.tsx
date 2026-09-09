'use client';

import { useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AgentTraceTimeline } from '@/components/agent-trace-timeline';
import type { AgentRun, AgentTraceEventType, GeneratedAgent } from '@/lib/types';
import { ChevronLeft } from '@/components/ui/icons';
import { useOverlayDialog } from '@/lib/hooks/use-overlay-dialog';

interface AgentTracePanelProps {
  open: boolean;
  agent: GeneratedAgent | undefined;
  runs: AgentRun[];
  eventLabels: Record<AgentTraceEventType, string>;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  onClose: () => void;
}

const ROLE_LABELS: Record<string, Record<string, string>> = {
  'zh-CN': { teacher: '教师', assistant: '助教', student: '学生' },
  'es-ES': { teacher: 'Profesor', assistant: 'Asistente', student: 'Estudiante' },
  'en-US': { teacher: 'Teacher', assistant: 'Assistant', student: 'Student' },
};

function getRoleLabel(role: string, language: string) {
  return ROLE_LABELS[language]?.[role] || role;
}

export function AgentTracePanel({ open, agent, runs, eventLabels, language, onClose }: AgentTracePanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const roleLabel = agent ? getRoleLabel(agent.role, language) : '';
  const agentRuns = agent ? runs.filter((r) => r.agentId === agent.id) : [];
  const totalEvents = agentRuns.reduce((sum, r) => sum + r.events.length, 0);

  useOverlayDialog({
    open: Boolean(open && agent),
    containerRef: panelRef,
    initialFocusRef: closeButtonRef,
    onClose,
  });

  const text = language === 'zh-CN'
    ? { panelTitle: '智能体轨迹', events: '条事件', runs: '次运行', back: '返回', empty: '暂无活动记录' }
    : language === 'es-ES'
      ? { panelTitle: 'Trazas del agente', events: 'eventos', runs: 'ejecuciones', back: 'Volver', empty: 'Sin registro de actividad' }
      : { panelTitle: 'Agent Trace', events: 'events', runs: 'runs', back: 'Back', empty: 'No activity recorded' };

  return (
    <AnimatePresence>
      {open && agent ? (
        <>
          <motion.div
            className="cr-agent-trace-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.aside
            ref={panelRef}
            className="cr-agent-trace-panel"
            role="dialog"
            aria-modal="true"
            aria-label={text.panelTitle}
            tabIndex={-1}
            initial={{ x: '-100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
          >
            <header className="cr-agent-trace-panel__header">
              <button ref={closeButtonRef} type="button" className="cr-agent-trace-panel__close" onClick={onClose}>
                <ChevronLeft size={14} />
                {text.back}
              </button>
              <div className="cr-agent-trace-panel__agent-info">
                <div
                  className="cr-agent-trace-panel__avatar"
                  style={{ background: agent.accentColor }}
                >
                  {agent.name.charAt(0)}
                </div>
                <div>
                  <strong className="cr-agent-trace-panel__name">{agent.name}</strong>
                  <div className="cr-agent-trace-panel__badges">
                    <span className="cr-agent-trace-panel__role" style={{ borderColor: agent.accentColor }}>
                      {roleLabel}
                    </span>
                    <span className="cr-agent-trace-panel__stats">
                      {agentRuns.length}{text.runs} · {totalEvents}{text.events}
                    </span>
                  </div>
                </div>
              </div>
            </header>

            <div className="cr-agent-trace-panel__body">
              {agentRuns.length === 0 ? (
                <div className="cr-agent-trace-panel__empty">
                  <p>{text.empty}</p>
                </div>
              ) : (
                agentRuns.map((run, runIdx) => (
                  <div key={run.id} className="cr-agent-trace-panel__run">
                    <div className="cr-agent-trace-panel__run-header">
                      <span className="cr-agent-trace-panel__run-badge">
                        {language === 'zh-CN' ? `运行 ${runIdx + 1}` : language === 'es-ES' ? `Ejecución ${runIdx + 1}` : `Run ${runIdx + 1}`}
                      </span>
                      <span className="cr-agent-trace-panel__run-meta">
                        {run.events.length}{text.events}
                      </span>
                      {run.status === 'completed' && <span className="cr-agent-trace-panel__run-status cr-agent-trace-panel__run-status--completed">{eventLabels.completed}</span>}
                      {run.status === 'failed' && <span className="cr-agent-trace-panel__run-status cr-agent-trace-panel__run-status--failed">{eventLabels.failed}</span>}
                        {run.status === 'running' && <span className="cr-agent-trace-panel__run-status cr-agent-trace-panel__run-status--running">{language === 'zh-CN' ? '运行中' : language === 'es-ES' ? 'En ejecución' : 'Running'}</span>}
                    </div>
                    <AgentTraceTimeline
                      events={run.events}
                      language={language}
                      eventLabels={eventLabels}
                    />
                  </div>
                ))
              )}
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
