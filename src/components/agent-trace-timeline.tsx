'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { AgentTraceEvent, AgentTraceEventType } from '@/lib/types';
import { AlertTriangle, Bot, Check, Wrench } from '@/components/ui/icons';

interface AgentTraceTimelineProps {
  events: AgentTraceEvent[];
  language: 'zh-CN' | 'en-US' | 'es-ES';
  eventLabels: Record<AgentTraceEventType, string>;
}

function ThinkingBlock({ event, label }: { event: AgentTraceEvent; label: string }) {
  const [expanded, setExpanded] = useState(false);
  const content = event.content || '';
  const shouldTruncate = content.length > 150;
  const displayContent = shouldTruncate && !expanded ? content.slice(0, 150) + '...' : content;

  return (
    <div className="cr-trace-event cr-trace-event--thinking">
      <button
        type="button"
        className="cr-trace-event__header"
        onClick={() => shouldTruncate && setExpanded(!expanded)}
        aria-expanded={expanded}
      >
        <span className="cr-trace-event__icon" aria-hidden="true"><Bot size={13} /></span>
        <span className="cr-trace-event__label">{label}</span>
        <span className="cr-trace-event__seq">#{event.seq}</span>
      </button>
      <AnimatePresence>
        {expanded ? (
          <motion.div
            className="cr-trace-event__content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <p>{displayContent}</p>
          </motion.div>
        ) : (
          <p className="cr-trace-event__preview">{displayContent}</p>
        )}
      </AnimatePresence>
    </div>
  );
}

function ToolUseBlock({ event, label }: { event: AgentTraceEvent; label: string }) {
  const [expanded, setExpanded] = useState(false);
  const inputStr = event.input ? JSON.stringify(event.input, null, 2) : '';

  return (
    <div className="cr-trace-event cr-trace-event--tool-use">
      <button
        type="button"
        className="cr-trace-event__header"
        onClick={() => inputStr && setExpanded(!expanded)}
        aria-expanded={expanded}
      >
        <span className="cr-trace-event__icon" aria-hidden="true"><Wrench size={13} /></span>
        <span className="cr-trace-event__label">{label}</span>
        {event.tool ? <span className="cr-trace-event__tool">{event.tool}</span> : null}
        <span className="cr-trace-event__seq">#{event.seq}</span>
      </button>
      <AnimatePresence>
        {expanded && inputStr ? (
          <motion.pre
            className="cr-trace-event__code"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {inputStr}
          </motion.pre>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function ToolResultBlock({ event, label }: { event: AgentTraceEvent; label: string }) {
  const [expanded, setExpanded] = useState(false);
  const outputStr = event.output || '';
  const shouldTruncate = outputStr.length > 200;
  const displayOutput = shouldTruncate && !expanded ? outputStr.slice(0, 200) + '...' : outputStr;

  return (
    <div className="cr-trace-event cr-trace-event--tool-result">
      <button
        type="button"
        className="cr-trace-event__header"
        onClick={() => shouldTruncate && setExpanded(!expanded)}
        aria-expanded={expanded}
      >
        <span className="cr-trace-event__icon" aria-hidden="true"><Check size={13} /></span>
        <span className="cr-trace-event__label">{label}</span>
        {event.tool ? <span className="cr-trace-event__tool">{event.tool}</span> : null}
        <span className="cr-trace-event__seq">#{event.seq}</span>
      </button>
      <AnimatePresence>
        {expanded ? (
          <motion.pre
            className="cr-trace-event__code"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {outputStr}
          </motion.pre>
        ) : (
          <p className="cr-trace-event__preview">{displayOutput}</p>
        )}
      </AnimatePresence>
    </div>
  );
}

function TextBlock({ event }: { event: AgentTraceEvent }) {
  return (
    <div className="cr-trace-event cr-trace-event--text">
      <p>{event.content}</p>
    </div>
  );
}

function ErrorBlock({ event }: { event: AgentTraceEvent }) {
  return (
    <div className="cr-trace-event cr-trace-event--error">
      <span className="cr-trace-event__icon" aria-hidden="true"><AlertTriangle size={13} /></span>
      <span>{event.error || event.content || 'Unknown error'}</span>
    </div>
  );
}

function StatusBlock({ event, label }: { event: AgentTraceEvent; label: string }) {
  const isCompleted = event.type === 'completed';
  return (
    <div className={`cr-trace-event cr-trace-event--status ${isCompleted ? 'cr-trace-event--completed' : 'cr-trace-event--failed'}`}>
      <span className="cr-trace-event__dot" aria-hidden="true" />
      <span>{label}</span>
      <span className="cr-trace-event__seq">#{event.seq}</span>
    </div>
  );
}

export function AgentTraceTimeline({ events, language, eventLabels }: AgentTraceTimelineProps) {
  const sorted = [...events].sort((a, b) => a.seq - b.seq);

  if (sorted.length === 0) {
    return (
      <div className="cr-trace-empty">
        <p>{language === 'zh-CN' ? '暂无详细活动记录' : language === 'es-ES' ? 'Sin registro detallado' : 'No detailed activity record'}</p>
      </div>
    );
  }

  return (
    <div className="cr-trace-timeline" role="list" aria-label={language === 'zh-CN' ? '智能体活动时间线' : language === 'es-ES' ? 'Línea de tiempo de actividad del agente' : 'Agent activity timeline'}>
      {sorted.map((event) => {
        const label = eventLabels[event.type] || event.type;
        const key = event.id;

        switch (event.type) {
          case 'thinking':
            return <ThinkingBlock key={key} event={event} label={label} />;
          case 'tool_use':
            return <ToolUseBlock key={key} event={event} label={label} />;
          case 'tool_result':
            return <ToolResultBlock key={key} event={event} label={label} />;
          case 'text':
            return <TextBlock key={key} event={event} />;
          case 'error':
            return <ErrorBlock key={key} event={event} />;
          case 'completed':
          case 'failed':
            return <StatusBlock key={key} event={event} label={label} />;
          default:
            return null;
        }
      })}
    </div>
  );
}
