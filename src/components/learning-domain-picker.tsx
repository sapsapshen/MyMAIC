'use client';

import { LEARNING_DOMAIN_GROUPS, getDomainGroupLabel, getDomainLabel, type LearningDomainLanguage } from '@/lib/learning-domains';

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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} role="group" aria-label={copy.title}>
        {LEARNING_DOMAIN_GROUPS.map((group) => (
          <section key={group.id} aria-label={getDomainGroupLabel(group.id, language)}>
            <h4 style={{ margin: '0 0 6px', fontSize: '0.9em', fontWeight: 700 }}>{getDomainGroupLabel(group.id, language)}</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {group.domains.map((domain) => {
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
                      // Explicit high-contrast pair: the design-system chip variables are
                      // transparent by default, which used to paint white text on white.
                      border: `1px ${active ? 'solid' : 'dashed'} ${active ? '#176b4d' : '#5f7a6e'}`,
                      background: active ? '#176b4d' : 'transparent',
                      color: active ? '#ffffff' : '#1f2d24',
                      // A global [aria-pressed="true"] rule paints text with
                      // -webkit-text-fill-color: var(--c-primary), which is the
                      // same green as the active background. Override it here.
                      WebkitTextFillColor: active ? '#ffffff' : '#1f2d24',
                      fontWeight: active ? 600 : 400,
                      opacity: disabled ? 0.6 : 1,
                    }}
                  >
                    {getDomainLabel(domain.id, language)}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </fieldset>
  );
}
