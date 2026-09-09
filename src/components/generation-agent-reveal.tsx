'use client';

import { useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { GeneratedAgent } from '@/lib/types';
import { useOverlayDialog } from '@/lib/hooks/use-overlay-dialog';

interface GenerationAgentRevealProps {
  agents: GeneratedAgent[];
  open: boolean;
  onClose: () => void;
  language: 'zh-CN' | 'en-US' | 'es-ES';
}

export function GenerationAgentReveal({
  agents,
  open,
  onClose,
  language,
}: GenerationAgentRevealProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const continueButtonRef = useRef<HTMLButtonElement | null>(null);

  useOverlayDialog({
    open,
    containerRef: panelRef,
    initialFocusRef: continueButtonRef,
    onClose,
  });

  const text = language === 'zh-CN'
    ? {
        eyebrow: 'MAIC 智能体',
        title: '课堂角色已装配',
        description: '这些角色会带着各自的定位进入后续场景生成与课堂互动。',
        roleTeacher: '教师',
        roleAssistant: '助教',
        roleStudent: '学生',
        continue: '继续生成',
      }
    : language === 'es-ES'
      ? {
          eyebrow: 'Agentes MAIC',
          title: 'Agentes del aula listos',
          description: 'Estos roles se usarán en la generación de escenas y en la interacción del aula.',
          roleTeacher: 'Profesor',
          roleAssistant: 'Asistente',
          roleStudent: 'Estudiante',
          continue: 'Continuar generación',
        }
    : {
        eyebrow: 'MAIC Agents',
        title: 'Classroom agents assembled',
        description: 'These roles will feed into later scene generation and classroom interaction.',
        roleTeacher: 'Teacher',
        roleAssistant: 'Assistant',
        roleStudent: 'Student',
        continue: 'Continue generation',
      };

  const roleLabel = (role: 'teacher' | 'assistant' | 'student') => {
    if (role === 'teacher') return text.roleTeacher;
    if (role === 'assistant') return text.roleAssistant;
    return text.roleStudent;
  };

  return (
    <AnimatePresence>
      {open ? (
        <div className="agent-reveal-modal" role="dialog" aria-modal="true" aria-label={text.title}>
          <motion.button
            type="button"
            className="agent-reveal-modal__backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          <motion.div
            ref={panelRef}
            className="agent-reveal-modal__panel"
            tabIndex={-1}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
          >
            <div className="agent-reveal-modal__head">
              <p className="eyebrow">{text.eyebrow}</p>
              <h2>{text.title}</h2>
              <p>{text.description}</p>
            </div>

            <div className="agent-reveal-modal__grid">
              {agents.map((agent, index) => (
                <motion.div
                  key={agent.id}
                  className="agent-reveal-modal__card"
                  initial={{ opacity: 0, y: 18, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: 0.08 + index * 0.08, duration: 0.24, ease: 'easeOut' }}
                  style={{ '--agent-accent': agent.accentColor } as React.CSSProperties}
                >
                  <div className="agent-reveal-modal__accent" />
                  <div className="agent-reveal-modal__badge">{roleLabel(agent.role)}</div>
                  <div className="agent-reveal-modal__avatar">
                    {agent.name.slice(0, 1).toUpperCase()}
                  </div>
                  <strong>{agent.name}</strong>
                  <p>{agent.persona}</p>
                </motion.div>
              ))}
            </div>

            <div className="agent-reveal-modal__footer">
              <div className="agent-reveal-modal__dots" aria-hidden="true">
                {agents.map((agent) => (
                  <span key={agent.id} />
                ))}
              </div>
              <button ref={continueButtonRef} type="button" className="primary-action" onClick={onClose}>
                {text.continue}
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}