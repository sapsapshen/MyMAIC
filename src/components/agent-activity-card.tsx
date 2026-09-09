'use client';

import { motion, AnimatePresence } from 'motion/react';
import { AgentTraceTimeline } from '@/components/agent-trace-timeline';
import type { AgentRun, AgentTraceEventType, GeneratedAgent } from '@/lib/types';

interface AgentActivityCardProps {
  run: AgentRun;
  agent?: GeneratedAgent;
  expanded?: boolean;
  onToggle?: () => void;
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

function finalText(events: AgentRun['events']) {
  const textEvent = [...events].reverse().find((e) => e.type === 'text' && e.content?.trim());
  return textEvent?.content || '';
}

function eventSummary(events: AgentRun['events'], language: string) {
  const toolCount = events.filter((e) => e.type === 'tool_use').length;
  const thinkingCount = events.filter((e) => e.type === 'thinking').length;
  const parts: string[] = [];
  if (thinkingCount > 0) parts.push(language === 'zh-CN' ? `${thinkingCount} 次思考` : language === 'es-ES' ? `${thinkingCount} pensamientos` : `${thinkingCount} thinking`);
  if (toolCount > 0) parts.push(language === 'zh-CN' ? `${toolCount} 次工具调用` : language === 'es-ES' ? `${toolCount} llamadas` : `${toolCount} tool calls`);
  return parts.join(' · ') || (language === 'zh-CN' ? '直接回复' : language === 'es-ES' ? 'Respuesta directa' : 'Direct reply');
}

export function AgentActivityCard({
  run,
  agent,
  expanded = false,
  onToggle,
  language,
  eventLabels,
}: AgentActivityCardProps) {
  const accentColor = agent?.accentColor || '#6b7280';
  const initial = (agent?.name || run.speaker || '?').charAt(0).toUpperCase();
  const text = finalText(run.events);
  const summary = eventSummary(run.events, language);
  const status = statusLabel(run.status, language);
  const roleLabel = roleBadgeLabel(run.role, language);

  return (
    <motion.div
      className="cr-agent-card"
      style={{ '--agent-accent': accentColor } as React.CSSProperties}
      layout
    >
      <div className="cr-agent-card__accent" />
      <button
        type="button"
        className="cr-agent-card__header"
        onClick={onToggle}
        aria-expanded={expanded}
      >
        <div className="cr-agent-card__head">
          <div className="cr-agent-card__avatar" style={{ backgroundColor: accentColor }}>
            {initial}
          </div>
          <div className="cr-agent-card__meta">
            <div className="cr-agent-card__name-row">
              <strong>{agent?.name || run.speaker}</strong>
              <span className="cr-agent-card__role-badge" style={{ borderColor: accentColor }}>
                {roleLabel}
              </span>
              <span className={`cr-agent-card__status cr-agent-card__status--${run.status}`}>
                {status}
              </span>
            </div>
            <span className="cr-agent-card__summary">{summary}</span>
          </div>
        </div>
        <span className="cr-agent-card__chevron" aria-hidden="true">
          {expanded ? '▾' : '▸'}
        </span>
      </button>
      {text && (
        <div className="cr-agent-card__text">
          <p>{text}</p>
        </div>
      )}
      <AnimatePresence>
        {expanded && run.events.length > 0 && (
          <motion.div
            className="cr-agent-card__timeline"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <AgentTraceTimeline events={run.events} language={language} eventLabels={eventLabels} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
