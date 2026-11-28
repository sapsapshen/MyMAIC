'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';
import { LearningDomainPicker } from '@/components/learning-domain-picker';
import type { CustomLearningDomain } from '@/lib/learning-domains';
import { SubscribeFooter } from '@/components/subscribe-footer';
import styles from './settings.module.css';

const THEMES: Array<{
  id: ThemeId;
  labels: Record<UiLanguage, string>;
  altLabels: Record<UiLanguage, string>;
  description: Record<UiLanguage, string>;
  swatches: string[];
}> = [
  {
    id: 'campus-light',
    labels: {
      'zh-CN': '校园明亮',
      'en-US': 'Campus Light',
      'es-ES': 'Campus Luminoso',
    },
    altLabels: {
      'zh-CN': '校园明亮',
      'en-US': 'Campus Light',
      'es-ES': '校园明亮',
    },
    description: {
      'zh-CN': '日光、开放校园与自然通透的呼吸感。适合以创作和学习成长为中心的明亮场景。',
      'en-US': 'Daylight, an open campus, and a natural sense of breathing room. Built for bright, learning-first classrooms.',
      'es-ES': 'Luz diurna, campus abierto y una sensacion natural de aire. Pensado para aulas luminosas centradas en el aprendizaje.',
    },
    swatches: ['#F4F7F2', '#FFFFFF', '#176B4D', '#C58A2B', '#10231B'],
  },
  {
    id: 'charter-navy',
    labels: {
      'zh-CN': '宪章海军',
      'en-US': 'Charter Navy',
      'es-ES': 'Azul Marino Institucional',
    },
    altLabels: {
      'zh-CN': '宪章海军',
      'en-US': 'Charter Navy',
      'es-ES': 'Azul Marino Institucional',
    },
    description: {
      'zh-CN': '海军蓝、学术宪章与克制黄铜。适合正式、研究导向的专业控制台与演示厅。',
      'en-US': 'Navy ground, academic charter, and restrained brass. Built for formal, research-grade consoles and briefings.',
      'es-ES': 'Fondo azul marino, carta academica y laton mesurado. Para consolas profesionales y sesiones formales.',
    },
    swatches: ['#071525', '#0E233A', '#A9C7F5', '#C6A66A', '#F6F2E8'],
  },
];

const PAGE_COPY: Record<
  UiLanguage,
  {
    eyebrow: string;
    title: string;
    desc: string;
    livePreview: string;
    ready: string;
    aiTeacher: string;
    sampleBody: string;
    generateClassroom: string;
    enterClassroom: string;
    domainTitle: string;
    domainDescription: string;
    domainSaving: string;
    domainSaved: string;
    domainError: string;
    accountTitle: string;
    accountDesc: string;
    displayName: string;
    email: string;
    saveProfile: string;
    profileSaved: string;
    profileError: string;
    passwordTitle: string;
    currentPassword: string;
    newPassword: string;
    changePassword: string;
    passwordSaved: string;
    passwordError: string;
    customPlaceholder: string;
    customAdd: string;
    customRemove: string;
  }
> = {
  'zh-CN': {
    eyebrow: '外观',
    title: '主题设置',
    desc: '选择更匹配当前教学场景的视觉风格。切换只改变外观，不会打断课堂、会话或生成进度。',
    livePreview: '实时预览',
    ready: '当前主题已可用于课堂与工作台',
    aiTeacher: 'AI 教师',
    sampleBody: '欢迎来到 Python 入门课。先看变量和数据类型。',
    generateClassroom: '生成课堂',
    enterClassroom: '进入课堂',
    domainTitle: '学习领域',
    domainDescription: '选择感兴趣的领域，练习页会优先展示相关预设；取消全部选择则显示全部。',
    domainSaving: '正在保存...',
    domainSaved: '已保存',
    domainError: '保存失败，请重试。',
    accountTitle: '账号',
    accountDesc: '修改昵称和密码；邮箱是登录凭据，暂不支持修改。',
    displayName: '昵称',
    email: '邮箱',
    saveProfile: '保存昵称',
    profileSaved: '昵称已保存',
    profileError: '保存失败',
    passwordTitle: '修改密码',
    currentPassword: '当前密码',
    newPassword: '新密码（至少 8 位）',
    changePassword: '更新密码',
    passwordSaved: '密码已更新',
    passwordError: '密码错误或更新失败',
    customPlaceholder: '没有合适的？输入自定义领域',
    customAdd: '添加',
    customRemove: '移除',
  },
  'en-US': {
    eyebrow: 'Appearance',
    title: 'Theme Settings',
    desc: 'Pick the visual style that fits your teaching scenario. Switching themes only changes the surface — sessions, progress, and state are never reset.',
    livePreview: 'Live Preview',
    ready: 'This theme is ready for classroom and workspace use',
    aiTeacher: 'AI Teacher',
    sampleBody: 'Welcome to Python basics. Start with variables and data types.',
    generateClassroom: 'Generate Classroom',
    enterClassroom: 'Enter Classroom',
    domainTitle: 'Learning Domains',
    domainDescription: 'Pick the topics you care about to prioritize matching practice presets. Clear all to see everything.',
    domainSaving: 'Saving...',
    domainSaved: 'Saved',
    domainError: 'Could not save. Please try again.',
    accountTitle: 'Account',
    accountDesc: 'Change your display name and password. The email is your sign-in and cannot be changed here.',
    displayName: 'Display name',
    email: 'Email',
    saveProfile: 'Save name',
    profileSaved: 'Name saved',
    profileError: 'Could not save',
    passwordTitle: 'Change password',
    currentPassword: 'Current password',
    newPassword: 'New password (8+ characters)',
    changePassword: 'Update password',
    passwordSaved: 'Password updated',
    passwordError: 'Wrong password or update failed',
    customPlaceholder: 'Missing yours? Add a custom domain',
    customAdd: 'Add',
    customRemove: 'Remove',
  },
  'es-ES': {
    eyebrow: 'Apariencia',
    title: 'Configuracion del tema',
    desc: 'Elige el estilo visual que mejor encaje con tu clase. Cambiar de tema solo altera la superficie: las sesiones, el progreso y el estado nunca se reinician.',
    livePreview: 'Vista previa en vivo',
    ready: 'Este tema ya esta listo para aula y espacio de trabajo',
    aiTeacher: 'Docente IA',
    sampleBody: 'Bienvenido a Python basico. Empecemos con variables y tipos de datos.',
    generateClassroom: 'Generar aula',
    enterClassroom: 'Entrar al aula',
    domainTitle: 'Áreas de aprendizaje',
    domainDescription: 'Elige tus temas para priorizar los presets de práctica. Sin selección verás todos.',
    domainSaving: 'Guardando...',
    domainSaved: 'Guardado',
    domainError: 'No se pudo guardar. Intenta otra vez.',
    accountTitle: 'Cuenta',
    accountDesc: 'Cambia tu nombre y contraseña. El correo es tu acceso y no se puede cambiar aquí.',
    displayName: 'Nombre',
    email: 'Correo',
    saveProfile: 'Guardar nombre',
    profileSaved: 'Nombre guardado',
    profileError: 'No se pudo guardar',
    passwordTitle: 'Cambiar contraseña',
    currentPassword: 'Contraseña actual',
    newPassword: 'Nueva contraseña (8+ caracteres)',
    changePassword: 'Actualizar contraseña',
    passwordSaved: 'Contraseña actualizada',
    passwordError: 'Contraseña incorrecta o fallo al actualizar',
    customPlaceholder: '¿Falta la tuya? Añade un área personalizada',
    customAdd: 'Añadir',
    customRemove: 'Quitar',
  },
};

export default function SettingsPage() {
  const { themeId, setTheme } = useThemeStore();
  const { isReady, language } = useUiPreferences();
  const resolvedLanguage: UiLanguage = isReady ? language : 'zh-CN';
  const copy = PAGE_COPY[resolvedLanguage];
  const secondaryLanguage: UiLanguage = resolvedLanguage === 'zh-CN' ? 'en-US' : 'zh-CN';

  const [domains, setDomains] = useState<string[]>([]);
  const [customDomains, setCustomDomains] = useState<CustomLearningDomain[]>([]);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [profileState, setProfileState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordState, setPasswordState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const domainsHydrated = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/session', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (cancelled || !payload?.session?.user) return;
        setEmail(payload.session.user.email || '');
        setDisplayName(payload.session.user.displayName || '');
      })
      .catch(() => undefined);
    fetch('/api/preferences/domains')
      .then((response) => (response.ok ? response.json() : Promise.resolve(null)))
      .then((payload) => {
        if (cancelled || !payload || !Array.isArray(payload.domains)) return;
        setDomains(payload.domains.filter((id: unknown): id is string => typeof id === 'string'));
        if (Array.isArray(payload.custom)) {
          setCustomDomains(payload.custom.filter((entry: unknown): entry is CustomLearningDomain => {
            if (!entry || typeof entry !== 'object') return false;
            const item = entry as Partial<CustomLearningDomain>;
            return typeof item.id === 'string' && typeof item.groupId === 'string' && typeof item.label === 'string';
          }));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) domainsHydrated.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persistDomains = (next: string[], nextCustom: CustomLearningDomain[]) => {
    setSaveState('saving');
    fetch('/api/preferences/domains', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domains: next, custom: nextCustom }),
    })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('save failed'))))
      .then((payload) => {
        if (Array.isArray(payload?.domains)) {
          setDomains(payload.domains.filter((id: unknown): id is string => typeof id === 'string'));
        }
        if (Array.isArray(payload?.custom)) setCustomDomains(payload.custom);
        setSaveState('saved');
      })
      .catch(() => setSaveState('error'));
  };

  const handleDomainsChange = (next: string[]) => {
    setDomains(next);
    if (!domainsHydrated.current) return;
    persistDomains(next, customDomains);
  };

  const addCustomDomain = (groupId: string, label: string) => {
    const clean = label.trim().slice(0, 40);
    if (!clean || customDomains.length >= 20) return;
    const id = `custom:${groupId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`.toLowerCase();
    const entry: CustomLearningDomain = { id, groupId, label: clean, description: clean };
    const nextCustom = [...customDomains, entry];
    const nextDomains = [...domains, id];
    setCustomDomains(nextCustom);
    setDomains(nextDomains);
    persistDomains(nextDomains, nextCustom);
  };

  const removeCustomDomain = (id: string) => {
    const nextCustom = customDomains.filter((entry) => entry.id !== id);
    const nextDomains = domains.filter((domain) => domain !== id);
    setCustomDomains(nextCustom);
    setDomains(nextDomains);
    persistDomains(nextDomains, nextCustom);
  };

  const saveProfile = () => {
    setProfileState('saving');
    fetch('/api/account/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName }),
    })
      .then((response) => (response.ok ? undefined : Promise.reject(new Error('failed'))))
      .then(() => setProfileState('saved'))
      .catch(() => setProfileState('error'));
  };

  const changePassword = () => {
    setPasswordState('saving');
    fetch('/api/account/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    })
      .then((response) => (response.ok ? undefined : Promise.reject(new Error('failed'))))
      .then(() => {
        setPasswordState('saved');
        setCurrentPassword('');
        setNewPassword('');
      })
      .catch(() => setPasswordState('error'));
  };

  const saveStatus = saveState === 'saving'
    ? copy.domainSaving
    : saveState === 'saved'
      ? copy.domainSaved
      : saveState === 'error'
        ? copy.domainError
        : '';

  return (
    <div className={styles.settings}>
      <div className={`${styles.header} ds-wrap`}>
        <span className="ds-eyebrow">{copy.eyebrow}</span>
        <h1>{copy.title}</h1>
        <p>{copy.desc}</p>
        <div className={styles.actions}>
          <Link href="/practice" className="ds-btn ds-btn--primary">
            {copy.generateClassroom}
          </Link>
          <Link href="/mentor" className="ds-btn ds-btn--quiet">
            {copy.enterClassroom}
          </Link>
        </div>
      </div>

      <div className={`${styles.main} ds-wrap`}>
        <section
          aria-label={copy.domainTitle}
          style={{ gridColumn: '1 / -1', padding: 20, borderRadius: 16, border: '1px solid var(--practice-input-border, var(--c-border, #d0d5dd))' }}
        >
          <LearningDomainPicker
            language={resolvedLanguage}
            selected={domains}
            onChange={handleDomainsChange}
            copy={{
              title: copy.domainTitle,
              description: copy.domainDescription,
              customPlaceholder: copy.customPlaceholder,
              customAdd: copy.customAdd,
              customRemove: copy.customRemove,
            }}
            custom={customDomains}
            onAddCustom={addCustomDomain}
            onRemoveCustom={removeCustomDomain}
          />
          <p role="status" aria-live="polite" style={{ margin: '10px 0 0', minHeight: '1em', fontSize: '0.85em', opacity: 0.75 }}>
            {saveStatus}
          </p>
        </section>

        <section
          aria-label={copy.accountTitle}
          style={{ gridColumn: '1 / -1', padding: 20, borderRadius: 16, border: '1px solid var(--practice-input-border, var(--c-border, #d0d5dd))', display: 'grid', gap: 14 }}
        >
          <div>
            <h2 style={{ fontSize: 18, margin: '0 0 4px' }}>{copy.accountTitle}</h2>
            <p style={{ margin: 0, opacity: .72 }}>{copy.accountDesc}</p>
          </div>
          <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <label style={{ display: 'grid', gap: 4 }}>
              <span>{copy.email}</span>
              <input value={email} readOnly style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid rgba(0,0,0,.18)', background: 'rgba(0,0,0,.04)' }} />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span>{copy.displayName}</span>
              <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={80} style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid rgba(0,0,0,.18)' }} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="ds-btn ds-btn--primary" disabled={!displayName.trim() || profileState === 'saving'} onClick={saveProfile}>
              {copy.saveProfile}
            </button>
            <span role="status" style={{ fontSize: 13, opacity: .75 }}>
              {profileState === 'saved' ? copy.profileSaved : profileState === 'error' ? copy.profileError : ''}
            </span>
          </div>
          <h3 style={{ fontSize: 16, margin: '6px 0 0' }}>{copy.passwordTitle}</h3>
          <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <label style={{ display: 'grid', gap: 4 }}>
              <span>{copy.currentPassword}</span>
              <input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid rgba(0,0,0,.18)' }} />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span>{copy.newPassword}</span>
              <input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid rgba(0,0,0,.18)' }} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="ds-btn ds-btn--quiet" disabled={newPassword.length < 8 || !currentPassword || passwordState === 'saving'} onClick={changePassword}>
              {copy.changePassword}
            </button>
            <span role="status" style={{ fontSize: 13, opacity: .75 }}>
              {passwordState === 'saved' ? copy.passwordSaved : passwordState === 'error' ? copy.passwordError : ''}
            </span>
          </div>
        </section>

        <div className={styles.themeGrid} data-guide-focus="theme-grid">
          {THEMES.map((theme) => {
            const active = themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                className={`${styles.themeCard}${active ? ` ${styles.themeCardActive}` : ''}`}
                onClick={() => setTheme(theme.id)}
                aria-pressed={active}
              >
                <div className={styles.palette} aria-hidden="true">
                  {theme.swatches.map((color, i) => (
                    <span key={i} className={styles.swatch} style={{ backgroundColor: color }} />
                  ))}
                </div>

                <div className={styles.titleRow}>
                  <span className={styles.name}>{theme.labels[resolvedLanguage]}</span>
                  <span className={styles.nameAlt}>{theme.altLabels[secondaryLanguage]}</span>
                </div>

                <p className={styles.description}>{theme.description[resolvedLanguage]}</p>

                {active && (
                  <span className={styles.check} aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <aside className={styles.previewSection} aria-label={copy.livePreview}>
          <span className="ds-eyebrow">{copy.livePreview}</span>
          <div className={styles.previewCard}>
            <div className={styles.sample}>
              <span className={styles.sampleAvatar} aria-hidden="true">
                AI
              </span>
              <div className={styles.sampleText}>
                <strong>{copy.aiTeacher}</strong>
                <p>{copy.sampleBody}</p>
              </div>
            </div>

            <div className={styles.previewMeta}>
              <span className={styles.statusDot} aria-hidden="true" />
              {copy.ready}
            </div>

            <div className={styles.sampleActions}>
              <Link href="/practice" className="ds-btn ds-btn--primary">
                {copy.generateClassroom}
              </Link>
              <Link href="/mentor" className="ds-btn ds-btn--quiet">
                {copy.enterClassroom}
              </Link>
            </div>
          </div>
        </aside>
      </div>

      <SubscribeFooter locale={resolvedLanguage} />
    </div>
  );
}
