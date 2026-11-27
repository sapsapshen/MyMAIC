'use client';

import { LEARNING_DOMAINS, getDomainLabel, type LearningDomainLanguage } from '@/lib/learning-domains';

export interface LearningDomainPickerCopy {
  title: string;
  description: string;
}

interface LearningDomainPickerProps {
  language: LearningDomainLanguage;
  selected: readonly string[];
  onChange: (domains: string[]) => void;
  copy: LearningDomainPickerCopy;
  disabled?: boolean;
}

/** Controlled multi-select: dashed when unselected, solid + highlighted when selected. */
export function LearningDomainPicker({
  language,
  selected,
  onChange,
  copy,
  disabled = false,
}: LearningDomainPickerProps) {
  const toggle = (id: string) => {
    if (selected.includes(id)) {
      onChange(selected.filter((domain) => domain !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  return (
    <fieldset
      className="learning-domain-picker"
      data-guide-focus="learning-domain-picker"
      style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
    >
      <legend style={{ padding: 0, marginBottom: 6, fontWeight: 600 }}>{copy.title}</legend>
      <p style={{ margin: '0 0 10px', opacity: 0.75, fontSize: '0.85em' }}>{copy.description}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="group" aria-label={copy.title}>
        {LEARNING_DOMAINS.map((domain) => {
          const active = selected.includes(domain.id);
          return (
            <button
              key={domain.id}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              title={domain.description[language]}
              onClick={() => toggle(domain.id)}
              style={{
                cursor: disabled ? 'not-allowed' : 'pointer',
                padding: '6px 12px',
                borderRadius: 999,
                border: `1px ${active ? 'solid' : 'dashed'} var(--practice-chip-active-border, var(--color-brand, #2563eb))`,
                background: active
                  ? 'var(--practice-chip-active-bg, var(--color-brand, #2563eb))'
                  : 'var(--practice-chip-bg, transparent)',
                color: active ? '#ffffff' : 'var(--practice-ink, inherit)',
                fontWeight: active ? 600 : 400,
                opacity: disabled ? 0.6 : 1,
              }}
            >
              {getDomainLabel(domain.id, language)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
