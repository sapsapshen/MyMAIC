'use client';

import { useId, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight, ChevronDown } from '@/components/ui/icons';
import type { PBLSession, PBLMilestone, PBLRole } from '@/lib/types';

interface PBLSessionPanelProps {
  session: PBLSession;
  visible: boolean;
  onClose?: () => void;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  /** Called when a milestone submission changes */
  onMilestoneUpdate?: (milestone: PBLMilestone) => void;
}

const PBL_LABELS: Record<string, Record<string, string>> = {
  'zh-CN': {
    title: 'PBL 项目学习',
    roles: '角色选择',
    milestones: '里程碑',
    submit: '提交交付物',
    approved: '已通过',
    locked: '未解锁',
    active: '进行中',
    submitted: '已提交',
    deliverable: '交付提示',
    feedback: '反馈',
    close: '关闭',
  },
  'en-US': {
    title: 'PBL Project-Based Learning',
    roles: 'Role Selection',
    milestones: 'Milestones',
    submit: 'Submit Deliverable',
    approved: 'Approved',
    locked: 'Locked',
    active: 'In Progress',
    submitted: 'Submitted',
    deliverable: 'Deliverable Hint',
    feedback: 'Feedback',
    close: 'Close',
  },
  'es-ES': {
    title: 'Aprendizaje Basado en Proyectos',
    roles: 'Selección de Rol',
    milestones: 'Hitos',
    submit: 'Enviar Entregable',
    approved: 'Aprobado',
    locked: 'Bloqueado',
    active: 'En Progreso',
    submitted: 'Enviado',
    deliverable: 'Pista de Entregable',
    feedback: 'Retroalimentación',
    close: 'Cerrar',
  },
};

const STATUS_LABELS_KEY: Record<string, keyof typeof PBL_LABELS['en-US']> = {
  locked: 'locked',
  active: 'active',
  submitted: 'submitted',
  approved: 'approved',
};

function MilestoneCard({
  milestone,
  role,
  labels,
  onSubmit,
}: {
  milestone: PBLMilestone;
  role: PBLRole | null;
  labels: Record<string, string>;
  onSubmit?: (content: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(milestone.submittedContent ?? '');
  const milestonePanelId = useId();

  const isLocked = milestone.status === 'locked';
  const isApproved = milestone.status === 'approved';
  const statusLabel = labels[STATUS_LABELS_KEY[milestone.status] ?? milestone.status];
  return (
    <motion.div
      className="pbl-milestone-card"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      style={{ borderLeftColor: isApproved ? '#10B981' : isLocked ? '#94A3B8' : role?.accentColor ?? 'var(--color-brand)' }}
    >
      <button
        type="button"
        className="pbl-milestone-header"
        onClick={() => !isLocked && setOpen((v) => !v)}
        disabled={isLocked}
        aria-expanded={open}
        aria-controls={milestonePanelId}
      >
        <div className="pbl-milestone-index">{milestone.index}</div>
        <div className="pbl-milestone-info">
          <span className="pbl-milestone-title">{milestone.title}</span>
          <span className="pbl-milestone-status">
            {statusLabel}
          </span>
        </div>
        {!isLocked && (
          <span className="pbl-milestone-chevron" data-open={open}>
            {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={milestonePanelId}
            className="pbl-milestone-body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <p className="pbl-milestone-desc">{milestone.description}</p>

            {milestone.status !== 'approved' && (
              <div className="pbl-milestone-hint">
                <strong>{labels.deliverable}:</strong> {milestone.deliverableHint}
              </div>
            )}

            {milestone.feedback && (
              <div className="pbl-milestone-feedback">
                <strong>{labels.feedback}:</strong> {milestone.feedback}
              </div>
            )}

            {milestone.status !== 'approved' && milestone.status !== 'submitted' && (
              <div className="pbl-milestone-actions">
                <textarea
                  className="pbl-textarea"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={milestone.deliverableHint}
                  aria-label={`${milestone.title} ${labels.deliverable}`}
                  rows={3}
                />
                <button
                  type="button"
                  className="pbl-submit-btn"
                  onClick={() => onSubmit?.(draft)}
                  disabled={!draft.trim()}
                >
                  {labels.submit}
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .pbl-milestone-card {
          border-left: 3px solid var(--color-brand);
          background: var(--color-surface);
          border-radius: var(--radius-lg);
          overflow: hidden;
          margin-bottom: 8px;
          border: 1px solid var(--line);
        }
        .pbl-milestone-header {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 12px;
          width: 100%;
          border: 0;
          background: transparent;
          text-align: left;
          cursor: pointer;
        }
        .pbl-milestone-header:disabled { cursor: not-allowed; }
        .pbl-milestone-header:hover { background: var(--brand-soft, rgba(99,102,241,0.06)); }
        .pbl-milestone-header:focus-visible {
          outline: 2px solid var(--color-brand);
          outline-offset: -2px;
        }
        .pbl-milestone-index {
          width: 24px; height: 24px;
          border-radius: 50%;
          background: var(--color-brand);
          color: #fff;
          font-size: 12px;
          font-weight: 700;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
        }
        .pbl-milestone-info { flex: 1; display: flex; align-items: center; gap: 8px; }
        .pbl-milestone-title { font-size: 14px; font-weight: 600; color: var(--color-text); }
        .pbl-milestone-status { font-size: 12px; font-weight: 500; }
        .pbl-milestone-chevron { font-size: 10px; color: var(--color-text-secondary); transition: transform 0.2s; }
        .pbl-milestone-chevron[data-open="true"] { transform: rotate(90deg); }
        .pbl-milestone-body { padding: 0 12px 12px; display: flex; flex-direction: column; gap: 8px; }
        .pbl-milestone-desc { font-size: 13px; color: var(--color-text-secondary); line-height: 1.5; }
        .pbl-milestone-hint {
          padding: 8px 10px;
          background: var(--brand-soft, rgba(99,102,241,0.06));
          border-radius: var(--radius-md);
          font-size: 12px;
          color: var(--color-text-secondary);
        }
        .pbl-milestone-feedback {
          padding: 8px 10px;
          background: rgba(16,185,129,0.08);
          border-radius: var(--radius-md);
          font-size: 12px;
          color: #10B981;
        }
        .pbl-milestone-actions { display: flex; flex-direction: column; gap: 8px; }
        .pbl-textarea {
          width: 100%;
          padding: 8px 10px;
          border: 1px solid var(--line);
          border-radius: var(--radius-md);
          background: var(--color-bg);
          color: var(--color-text);
          font-size: 13px;
          resize: vertical;
          outline: none;
          transition: border-color var(--motion-base) ease;
        }
        .pbl-textarea:focus { border-color: var(--color-brand); }
        .pbl-submit-btn {
          align-self: flex-end;
          padding: 6px 16px;
          border: none;
          border-radius: var(--radius-md);
          background: var(--color-brand);
          color: #fff;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: opacity var(--motion-base) ease;
        }
        .pbl-submit-btn:hover:not(:disabled) { opacity: 0.85; }
        .pbl-submit-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      `}</style>
    </motion.div>
  );
}

export function PBLSessionPanel({
  session,
  visible,
  onClose,
  language = 'en-US',
  onMilestoneUpdate,
}: PBLSessionPanelProps) {
  const labels = PBL_LABELS[language] ?? PBL_LABELS['en-US'];
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(session.currentRoleId);
  const [tab, setTab] = useState<'roles' | 'milestones'>('roles');

  const selectedRole = session.roles.find((r) => r.id === selectedRoleId) ?? null;

  function handleRoleSelect(roleId: string) {
    setSelectedRoleId(roleId);
    // Unlock the first milestone if picking a role for the first time
    if (!session.currentRoleId) {
      const firstLocked = session.milestones.find((m) => m.status === 'locked');
      if (firstLocked) {
        onMilestoneUpdate?.({ ...firstLocked, status: 'active' });
      }
    }
  }

  function handleMilestoneSubmit(milestoneId: string, content: string) {
    const m = session.milestones.find((m) => m.id === milestoneId);
    if (m) {
      onMilestoneUpdate?.({ ...m, status: 'submitted', submittedContent: content });
    }
  }

  if (!visible) return null;

  return (
    <div className="pbl-panel">
      <div className="pbl-panel__header">
        <span className="pbl-panel__title">{labels.title}</span>
        {onClose && (
          <button className="pbl-panel__close" onClick={onClose} type="button">
            {labels.close}
          </button>
        )}
      </div>

      <div className="pbl-panel__tabs">
        <button
          className={`pbl-tab ${tab === 'roles' ? 'pbl-tab--active' : ''}`}
          onClick={() => setTab('roles')}
        >
          {labels.roles}
        </button>
        <button
          className={`pbl-tab ${tab === 'milestones' ? 'pbl-tab--active' : ''}`}
          onClick={() => setTab('milestones')}
        >
          {labels.milestones}
        </button>
      </div>

      <div className="pbl-panel__body">
        <AnimatePresence mode="wait">
          {tab === 'roles' && (
            <motion.div
              key="roles"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pbl-roles-grid"
            >
              {session.roles.map((role) => (
                <button
                  key={role.id}
                  className={`pbl-role-card ${selectedRoleId === role.id ? 'pbl-role-card--selected' : ''}`}
                  style={{
                    borderColor: selectedRoleId === role.id ? role.accentColor : undefined,
                    '--role-color': role.accentColor,
                  } as React.CSSProperties}
                  onClick={() => handleRoleSelect(role.id)}
                >
                  <div className="pbl-role-card__dot" style={{ background: role.accentColor }} />
                  <div className="pbl-role-card__name">{role.name}</div>
                  <div className="pbl-role-card__persona">{role.persona}</div>
                  <ul className="pbl-role-card__resp">
                    {role.responsibilities.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </button>
              ))}
            </motion.div>
          )}

          {tab === 'milestones' && (
            <motion.div
              key="milestones"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pbl-milestones-list"
            >
              {session.milestones
                .slice()
                .sort((a, b) => a.index - b.index)
                .map((m) => (
                  <MilestoneCard
                    key={m.id}
                    milestone={m}
                    role={selectedRole}
                    labels={labels}
                    onSubmit={(content) => handleMilestoneSubmit(m.id, content)}
                  />
                ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <style>{`
        .pbl-panel {
          display: flex;
          flex-direction: column;
          height: 100%;
          border-radius: var(--radius-xl);
          border: 1px solid var(--line);
          background: var(--color-surface);
          overflow: hidden;
          box-shadow: var(--shadow-soft);
        }
        .pbl-panel__header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          border-bottom: 1px solid var(--line);
          background: var(--color-surface);
          flex-shrink: 0;
        }
        .pbl-panel__title { font-size: 13px; font-weight: 600; color: var(--color-text); }
        .pbl-panel__close {
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid var(--line);
          background: transparent;
          color: var(--color-text-secondary);
          font-size: 12px;
          cursor: pointer;
        }
        .pbl-panel__tabs {
          display: flex;
          border-bottom: 1px solid var(--line);
          background: var(--color-surface);
          flex-shrink: 0;
        }
        .pbl-tab {
          flex: 1;
          padding: 8px 12px;
          border: none;
          background: transparent;
          color: var(--color-text-secondary);
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          border-bottom: 2px solid transparent;
          transition: color var(--motion-base) ease, border-color var(--motion-base) ease;
        }
        .pbl-tab--active {
          color: var(--color-brand);
          border-bottom-color: var(--color-brand);
        }
        .pbl-panel__body {
          flex: 1;
          overflow-y: auto;
          padding: 12px;
        }
        .pbl-roles-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
          gap: 10px;
        }
        .pbl-role-card {
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding: 12px;
          border: 2px solid var(--line);
          border-radius: var(--radius-lg);
          background: var(--color-bg);
          cursor: pointer;
          text-align: left;
          transition: border-color var(--motion-base) ease, box-shadow var(--motion-base) ease;
        }
        .pbl-role-card:hover { box-shadow: var(--shadow-soft); }
        .pbl-role-card--selected { box-shadow: 0 0 0 3px color-mix(in srgb, var(--role-color) 20%, transparent); }
        .pbl-role-card__dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
        .pbl-role-card__name { font-size: 13px; font-weight: 700; color: var(--color-text); }
        .pbl-role-card__persona { font-size: 11px; color: var(--color-text-secondary); line-height: 1.4; }
        .pbl-role-card__resp { list-style: none; display: flex; flex-direction: column; gap: 3px; margin-top: 4px; }
        .pbl-role-card__resp li {
          font-size: 11px;
          color: var(--color-text-secondary);
          padding-left: 8px;
          position: relative;
        }
        .pbl-role-card__resp li::before {
          content: '·';
          position: absolute;
          left: 0;
          color: var(--role-color);
          font-weight: 700;
        }
        .pbl-milestones-list { display: flex; flex-direction: column; }
      `}</style>
    </div>
  );
}
