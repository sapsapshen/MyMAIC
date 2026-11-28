'use client';

import { useState } from 'react';
import {
  LEARNING_DOMAIN_GROUPS,
  getDomainGroupLabel,
  getDomainLabel,
  type CustomLearningDomain,
  type LearningDomainLanguage,
} from '@/lib/learning-domains';

export interface LearningDomainPickerCopy {
  title: string;
  description: string;
  customPlaceholder?: string;
  customAdd?: string;
  customRemove?: string;
}

interface LearningDomainPickerProps {
  language: LearningDomainLanguage;
  selected: readonly string[];
  onChange: (domains: string[]) => void;
  copy: LearningDomainPickerCopy;
  disabled?: boolean;
  custom?: readonly CustomLearningDomain[];
  onAddCustom?: (groupId: string, label: string) => void;
  onRemoveCustom?: (id: string) => void;
}

/** One text field per stage: the learner names a domain the curated list missed. */
function CustomDomainAdder({
  groupId,
  copy,
  disabled,
  onAdd,
}: {
  groupId: string;
  copy: LearningDomainPickerCopy;
  disabled: boolean;
  onAdd?: (groupId: string, label: string) => void;
}) {
  const [value, setValue] = useState('');
  const submit = () => {
    const label = value.trim().slice(0, 40);
    if (!label || !onAdd) return;
    onAdd(groupId, label);
    setValue('');
  };
  return (
    <form
      onSubmit={(event) => { event.preventDefault(); submit(); }}
      style={{ display: 'flex', gap: 6, marginTop: 10, maxWidth: 360 }}
    >
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={copy.customPlaceholder || '添加自定义领域'} 
        maxLength={40}
        disabled={disabled}
        aria-label={`${copy.customAdd || '添加'}: ${getDomainGroupLabel(groupId, 'zh-CN')}`}
        style={{ flex: 1, minWidth: 0, padding: '6px 10px', borderRadius: 8, border: '1px dashed #5f7a6e', background: 'transparent', color: 'inherit', fontSize: '0.86em' }}
      />
      <button
        type="submit"
        disabled={disabled || !value.trim()}
        aria-label={copy.customAdd || '添加自定义领域'}
        title={copy.customAdd || '添加自定义领域'}
        style={{
          width: 34,
          height: 34,
          flex: 'none',
          alignSelf: 'center',
          display: 'grid',
          placeItems: 'center',
          padding: 0,
          border: 0,
          outline: 'none',
          background: 'transparent',
          color: '#176b4d',
          WebkitTextFillColor: '#176b4d',
          cursor: disabled || !value.trim() ? 'not-allowed' : 'pointer',
          fontSize: 24,
          lineHeight: 1,
          fontWeight: 400,
          opacity: disabled || !value.trim() ? 0.35 : 1,
        }}
      >
        ＋
      </button>
    </form>
  );
}

/** Controlled multi-select: dashed when unselected, solid + highlighted when selected. */
export function LearningDomainPicker({
  language,
  selected,
  onChange,
  copy,
  disabled = false,
  custom = [],
  onAddCustom,
  onRemoveCustom,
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
              {custom.filter((entry) => entry.groupId === group.id).map((entry) => {
                const active = selected.includes(entry.id);
                return (
                  <span key={entry.id} style={{ display: 'inline-flex', alignItems: 'stretch' }}>
                    <button
                      type="button"
                      aria-pressed={active}
                      disabled={disabled}
                      onClick={() => toggle(entry.id)}
                      style={{
                        cursor: disabled ? 'not-allowed' : 'pointer',
                        padding: '6px 8px 6px 12px',
                        borderRadius: '999px 0 0 999px',
                        // Longhands only: React's shorthand/longhand diff
                        // dropped border-right-width on the transition back to
                        // dashed, which shifted the × by 1px.
                        borderWidth: '1px 0 1px 1px',
                        borderStyle: active ? 'solid' : 'dashed',
                        borderColor: active ? '#176b4d' : '#5f7a6e',
                        background: active ? '#176b4d' : 'transparent',
                        color: active ? '#ffffff' : '#1f2d24',
                        WebkitTextFillColor: active ? '#ffffff' : '#1f2d24',
                        // A weight change on selection re-measured the label and
                        // pushed the × sideways. Keep the chip width stable.
                        fontWeight: 600,
                        opacity: disabled ? 0.6 : 1,
                        transition: 'none',
                        transform: 'none',
                      }}
                    >
                      {entry.label}
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`${copy.customRemove || '移除'} ${entry.label}`}
                      title={copy.customRemove || '移除'}
                      onClick={() => onRemoveCustom?.(entry.id)}
                      style={{
                        cursor: disabled ? 'not-allowed' : 'pointer',
                        width: 30,
                        minWidth: 30,
                        padding: 0,
                        display: 'grid',
                        placeItems: 'center',
                        lineHeight: 1,
                        borderRadius: '0 999px 999px 0',
                        border: `1px ${active ? 'solid' : 'dashed'} ${active ? '#176b4d' : '#5f7a6e'}`,
                        background: active ? '#176b4d' : 'transparent',
                        color: active ? '#ffffff' : '#1f2d24',
                        WebkitTextFillColor: active ? '#ffffff' : '#1f2d24',
                        opacity: disabled ? 0.6 : 1,
                        transition: 'none',
                        transform: 'none',
                      }}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
            {onAddCustom ? <CustomDomainAdder groupId={group.id} copy={copy} disabled={disabled} onAdd={onAddCustom} /> : null}
          </section>
        ))}
      </div>
    </fieldset>
  );
}
