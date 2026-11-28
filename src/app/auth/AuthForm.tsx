'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { LearningDomainPicker } from '@/components/learning-domain-picker';
import './auth.css';

const AUTH_LABELS = {
  'zh-CN': {
    signIn: '登录',
    signUp: '注册',
    eyebrow: '账号访问',
    title: '进入 MyMAIC 教学工作台',
    subtitle: '使用统一账号继续管理课堂、订阅与生成资产。',
    email: '邮箱地址',
    password: '密码（至少 8 位）',
    passwordSignIn: '密码',
    displayName: '显示名称（可选）',
    domainTitle: '学习领域（可选）',
    domainDescription: '选择感兴趣的领域，练习页会优先展示相关预设；不选则显示全部。',
    signInButton: '继续',
    signUpButton: '创建账号',
    successTitle: '登录成功',
    successSubtitle: '正在进入工作台',
    successButton: '正在进入',
    continueTo: '登录后将进入',
    shortcutsLabel: '快捷入口',
    openPricing: '查看订阅方案',
    openHome: '返回首页',
    destinationWorkspace: '工作台',
    destinationPricing: '订阅页',
    destinationSettings: '设置页',
    destinationClassroom: '课堂页',
    destinationHome: '首页',
    loginError: '邮箱或密码错误，请重试。',
    emailTaken: '这个邮箱已经注册过，请直接登录。',
    tooManyAttempts: '尝试次数太多，请稍后再试。',
    registerError: '创建账号失败，请检查输入后重试。',
  },
  'en-US': {
    signIn: 'Sign in',
    signUp: 'Create account',
    eyebrow: 'Account Access',
    title: 'Enter MyMAIC',
    subtitle: 'Use one account to manage classrooms, subscriptions, and generated assets.',
    email: 'Email address',
    password: 'Password (8+ characters)',
    passwordSignIn: 'Password',
    displayName: 'Display name (optional)',
    domainTitle: 'Learning domains (optional)',
    domainDescription: 'Pick the topics you care about to prioritize matching practice presets. Leave empty to see all.',
    signInButton: 'Continue',
    signUpButton: 'Create account',
    successTitle: 'Signed in',
    successSubtitle: 'Opening your workspace',
    successButton: 'Opening',
    continueTo: 'Continue to',
    shortcutsLabel: 'Quick links',
    openPricing: 'Review plans',
    openHome: 'Back to home',
    destinationWorkspace: 'workspace',
    destinationPricing: 'pricing',
    destinationSettings: 'settings',
    destinationClassroom: 'classroom',
    destinationHome: 'home',
    loginError: 'Incorrect email or password. Please try again.',
    emailTaken: 'That email is already registered. Sign in instead.',
    tooManyAttempts: 'Too many attempts. Please try again in a few minutes.',
    registerError: 'Could not create your account. Check your details and try again.',
  },
  'es-ES': {
    signIn: 'Iniciar sesion',
    signUp: 'Crear cuenta',
    eyebrow: 'Acceso a cuenta',
    title: 'Entra al espacio MyMAIC',
    subtitle: 'Usa una sola cuenta para gestionar aulas, suscripciones y activos generados.',
    email: 'Correo electronico',
    password: 'Contrasena (8+ caracteres)',
    passwordSignIn: 'Contrasena',
    displayName: 'Nombre visible (opcional)',
    domainTitle: 'Áreas de aprendizaje (opcional)',
    domainDescription: 'Elige tus temas para priorizar los presets de práctica. Sin selección verás todos.',
    signInButton: 'Continuar',
    signUpButton: 'Crear cuenta',
    successTitle: 'Sesion iniciada',
    successSubtitle: 'Abriendo tu espacio',
    successButton: 'Abriendo',
    continueTo: 'Despues entraras a',
    shortcutsLabel: 'Accesos rapidos',
    openPricing: 'Ver planes',
    openHome: 'Volver al inicio',
    destinationWorkspace: 'espacio',
    destinationPricing: 'precios',
    destinationSettings: 'ajustes',
    destinationClassroom: 'aula',
    destinationHome: 'inicio',
    loginError: 'Correo o contrasena incorrectos. Intenta otra vez.',
    emailTaken: 'Ese correo ya tiene cuenta. Inicia sesion.',
    tooManyAttempts: 'Demasiados intentos. Intenta de nuevo en unos minutos.',
    registerError: 'No se pudo crear la cuenta. Revisa los datos e intenta de nuevo.',
  },
};

type AuthMode = 'signin' | 'signup';

export function AuthForm() {
  const searchParams = useSearchParams();
  const { language } = useUiPreferences();
  const redirect = searchParams.get('redirect') ?? '/pricing';
  const redirectTarget = redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/pricing';
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [domains, setDomains] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [authSucceeded, setAuthSucceeded] = useState(false);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const labels = AUTH_LABELS[language] ?? AUTH_LABELS['en-US'];
  // The 8-character floor is a registration policy, not a login rule: enforcing it when signing in
  // locks out accounts whose password predates it (they never get as far as the hash comparison).
  const minPasswordLength = mode === 'signup' ? 8 : 1;
  const canSubmit = useMemo(
    () => email.trim().length > 0 && password.trim().length >= minPasswordLength,
    [email, password, minPasswordLength],
  );
  const destinationLabel = useMemo(() => {
    if (redirectTarget.startsWith('/pricing')) return labels.destinationPricing;
    if (redirectTarget.startsWith('/settings')) return labels.destinationSettings;
    if (redirectTarget.startsWith('/classroom/')) return labels.destinationClassroom;
    if (redirectTarget.startsWith('/mentor') || redirectTarget.startsWith('/tutor')) return labels.destinationWorkspace;
    if (redirectTarget === '/') return labels.destinationHome;
    return labels.destinationWorkspace;
  }, [labels, redirectTarget]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || authSucceeded) return;
    setLoading(true);
    setErrorMessage('');
    let shouldKeepLoading = false;

    try {
      const endpoint = mode === 'signin' ? '/api/auth/login' : '/api/auth/register';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          displayName: displayName.trim() || undefined,
          language,
          ...(mode === 'signup' ? { domains } : {}),
        }),
      });
      const payload = await res.json().catch(() => null) as { error?: string } | null;

      if (res.ok) {
        shouldKeepLoading = true;
        setAuthSucceeded(true);
        redirectTimerRef.current = setTimeout(() => {
          window.location.replace(redirectTarget);
        }, 360);
      } else {
        // The server answers in English; the form used to print it verbatim.
        // Status codes are a stable contract, the prose is not.
        const fallback = mode === 'signin' ? labels.loginError : labels.registerError;
        setErrorMessage(
          res.status === 409 ? labels.emailTaken
            : res.status === 429 ? labels.tooManyAttempts
              : res.status === 401 ? labels.loginError
                : fallback,
        );
      }
    } catch {
      setErrorMessage(mode === 'signin' ? labels.loginError : labels.registerError);
    } finally {
      if (!shouldKeepLoading) {
        setLoading(false);
      }
    }
  }

  return (
    <div className="auth-page">
      <div className={`auth-card${authSucceeded ? ' auth-card--success' : ''}`}>
        <div className="auth-card__icon">
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="12" fill="var(--color-brand)" opacity="0.12" />
            <path
              d="M20 10a5 5 0 0 1 5 5v3h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2v-3a5 5 0 0 1 5-5h2m0 2h-2a3 3 0 0 0-3 3v3h10v-3a3 3 0 0 0-3-3h-2m0 11v2m-3-2h6"
              stroke="var(--color-brand)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <p className="auth-card__eyebrow">{labels.eyebrow}</p>
        <h1 className="auth-card__title">{labels.title}</h1>
        <p className="auth-card__subtitle">{labels.subtitle}</p>
        <div className="auth-card__context" aria-live="polite">
          <span className="auth-card__context-label">{labels.continueTo}</span>
          <strong className="auth-card__context-value">{destinationLabel}</strong>
        </div>

        <div className="auth-tabs" role="tablist" aria-label={`${labels.signIn} / ${labels.signUp}`}>
          <button
            type="button"
            className={`auth-tab ${mode === 'signin' ? 'auth-tab--active' : ''}`}
            disabled={loading || authSucceeded}
            onClick={() => {
              setMode('signin');
              setErrorMessage('');
            }}
          >
            {labels.signIn}
          </button>
          <button
            type="button"
            className={`auth-tab ${mode === 'signup' ? 'auth-tab--active' : ''}`}
            disabled={loading || authSucceeded}
            onClick={() => {
              setMode('signup');
              setErrorMessage('');
            }}
          >
            {labels.signUp}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-form__field">
            <input
              id="auth-email"
              data-guide-focus="auth-email"
              type="email"
              className={`auth-form__input${errorMessage ? ' auth-form__input--has-error' : ''}`}
              placeholder={labels.email}
              aria-label={labels.email}
              aria-invalid={Boolean(errorMessage)}
              aria-describedby={errorMessage ? 'auth-form-error' : undefined}
              value={email}
              disabled={authSucceeded}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errorMessage) setErrorMessage('');
              }}
              autoFocus
              autoComplete="email"
            />
          </div>

          {mode === 'signup' ? (
            <div className="auth-form__field">
              <input
                type="text"
                className="auth-form__input"
                placeholder={labels.displayName}
                aria-label={labels.displayName}
                value={displayName}
                disabled={authSucceeded}
                onChange={(e) => setDisplayName(e.target.value)}
                autoComplete="name"
              />
            </div>
          ) : null}

          {mode === 'signup' ? (
            <div className="auth-form__field">
              <LearningDomainPicker
                language={language}
                selected={domains}
                onChange={setDomains}
                disabled={loading || authSucceeded}
                copy={{ title: labels.domainTitle, description: labels.domainDescription }}
              />
            </div>
          ) : null}

          <div className="auth-form__field">
            <input
              type="password"
              className={`auth-form__input${errorMessage ? ' auth-form__input--has-error' : ''}`}
              placeholder={mode === 'signup' ? labels.password : labels.passwordSignIn}
              aria-label={labels.password}
              aria-invalid={Boolean(errorMessage)}
              aria-describedby={errorMessage ? 'auth-form-error' : undefined}
              value={password}
              disabled={authSucceeded}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorMessage) setErrorMessage('');
              }}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            />
          </div>

          {errorMessage && (
            <p id="auth-form-error" className="auth-form__error-msg" role="alert">
              {errorMessage}
            </p>
          )}
          <button
            type="submit"
            className="auth-form__submit"
            disabled={loading || authSucceeded || !canSubmit}
          >
            {authSucceeded ? labels.successButton : loading ? <span className="auth-form__spinner" aria-hidden="true" /> : mode === 'signin' ? labels.signInButton : labels.signUpButton}
          </button>
        </form>

        {authSucceeded ? (
          <div className="auth-success" role="status" aria-live="polite">
            <span className="auth-success__mark" aria-hidden="true" />
            <div>
              <strong>{labels.successTitle}</strong>
              <span>{labels.successSubtitle}</span>
            </div>
          </div>
        ) : null}

        {!authSucceeded ? (
          <div className="auth-card__links" aria-label={labels.shortcutsLabel}>
            <Link href="/" className="auth-card__link">
              {labels.openHome}
            </Link>
            <Link href="/pricing" className="auth-card__link">
              {labels.openPricing}
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
