'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import QRCode from 'qrcode';
import { ArrowRight, BookOpen, Check, GraduationCap, Lock } from 'lucide-react';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import type { AuthSessionView, BillingPlanSummary } from '@/lib/account';
import { getPricingContent, type PaymentMethodId, type PricingPlanId } from './pricing-content';
import { AmbientImageCarousel } from '@/components/ambient-image-carousel';
import { ShinyText } from '@/components/rb-effects';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { CAMPUS_CAROUSEL } from '@/lib/visual-assets';
import styles from './pricing.module.css';

const PLAN_ICONS = {
  teacher: BookOpen,
  student: GraduationCap,
} as const;

const PRICING_THEME_CLASS: Record<ThemeId, string> = {
  vivid: styles.themeVivid,
  dark: styles.themeDark,
  classic: styles.themeClassic,
  'high-contrast': styles.themeHighContrast,
};

const UI_CHROME: Record<UiLanguage, {
  accountContext: string;
  entitlementState: string;
  syncAccount: string;
  signInFirst: string;
  signInBody: string;
  signInCta: string;
  emptyEntitlement: string;
  teacherAccess: string;
  studentAccess: string;
  qrTitle: string;
  qrHint: string;
  qrOpenLink: string;
  refreshAccess: string;
  creatingCheckout: string;
  signInToContinue: string;
  activationPrefix: string;
  step1Label: string;
  step2Label: string;
  step3Label: string;
  secureCheckout: string;
  orderSummary: string;
}> = {
  'zh-CN': {
    accountContext: '账号上下文',
    entitlementState: '实时权限状态',
    syncAccount: '正在同步账号与订阅状态…',
    signInFirst: '请先登录',
    signInBody: '登录后即可选择方案并完成订阅。',
    signInCta: '前往登录 / 注册',
    emptyEntitlement: '当前账号还没有激活中的月付权益。',
    teacherAccess: '教师权益',
    studentAccess: '学生权益',
    qrTitle: '扫码完成本次月付开通',
    qrHint: '二维码已生成，支付后等待回调确认。',
    qrOpenLink: '打开原始付款链接',
    refreshAccess: '刷新账号权限',
    creatingCheckout: '正在创建支付…',
    signInToContinue: '登录后继续支付',
    activationPrefix: '确认开通',
    step1Label: '选择方案',
    step2Label: '支付方式',
    step3Label: '确认支付',
    secureCheckout: '安全支付',
    orderSummary: '订单摘要',
  },
  'en-US': {
    accountContext: 'Account context',
    entitlementState: 'Live entitlement state',
    syncAccount: 'Syncing account and subscription state...',
    signInFirst: 'Sign in before subscribing',
    signInBody: 'Sign in to select a plan and complete your subscription.',
    signInCta: 'Go to sign in / create account',
    emptyEntitlement: 'This account does not have an active monthly entitlement yet.',
    teacherAccess: 'Teacher access',
    studentAccess: 'Student access',
    qrTitle: 'Scan to complete this monthly activation',
    qrHint: 'The QR code is ready. Access refreshes after payment is verified.',
    qrOpenLink: 'Open raw payment link',
    refreshAccess: 'Refresh account access',
    creatingCheckout: 'Creating checkout...',
    signInToContinue: 'Sign in to continue',
    activationPrefix: 'Confirm activation',
    step1Label: 'Select plan',
    step2Label: 'Payment method',
    step3Label: 'Confirm',
    secureCheckout: 'Secure checkout',
    orderSummary: 'Order summary',
  },
  'es-ES': {
    accountContext: 'Contexto de cuenta',
    entitlementState: 'Estado de permisos',
    syncAccount: 'Sincronizando cuenta y suscripciones…',
    signInFirst: 'Primero entra con tu cuenta',
    signInBody: 'Inicia sesion para elegir un plan y completar la suscripcion.',
    signInCta: 'Ir a iniciar sesion / crear cuenta',
    emptyEntitlement: 'Esta cuenta todavia no tiene una suscripcion activa.',
    teacherAccess: 'Acceso docente',
    studentAccess: 'Acceso estudiante',
    qrTitle: 'Escanea para completar esta activacion mensual',
    qrHint: 'El QR ya esta listo. Los permisos se actualizan tras la verificacion.',
    qrOpenLink: 'Abrir enlace de pago',
    refreshAccess: 'Actualizar permisos',
    creatingCheckout: 'Creando pago…',
    signInToContinue: 'Inicia sesion para continuar',
    activationPrefix: 'Confirmar activacion',
    step1Label: 'Elegir plan',
    step2Label: 'Metodo de pago',
    step3Label: 'Confirmar',
    secureCheckout: 'Pago seguro',
    orderSummary: 'Resumen del pedido',
  },
};

const PRICING_INTRO: Record<UiLanguage, { eyebrow: string; title: string; subtitle: string }> = {
  'zh-CN': {
    eyebrow: '教育交付订阅',
    title: '订阅 MyMAIC',
    subtitle: '统一接入课堂生成、视频与账号权益。',
  },
  'en-US': {
    eyebrow: 'Education Delivery Plans',
    title: 'Choose a MyMAIC plan',
    subtitle: 'Unify classroom generation, video output, and account access.',
  },
  'es-ES': {
    eyebrow: 'Planes de entrega educativa',
    title: 'Elige un plan MyMAIC',
    subtitle: 'Unifica aulas, video y permisos de cuenta.',
  },
};

interface QrCheckoutState {
  orderId: string;
  provider: PaymentMethodId;
  qrContent: string;
  providerReference?: string | null;
  message: string;
}

export default function PricingPage() {
  return (
    <Suspense fallback={<main className={styles.shell} aria-hidden="true" />}>
      <PricingPageContent />
    </Suspense>
  );
}

const METHOD_ICONS: Record<string, React.ReactNode> = {
  paypal: <svg viewBox="0 0 24 24" fill="currentColor" width={24} height={24}><path d="M7.076 21.337H2.47a.641.641 0 0 1-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106zm14.146-14.42a3.35 3.35 0 0 0-.607-.541c-.013.076-.026.175-.041.254-.93 4.778-4.005 7.201-9.138 7.201h-2.19a.563.563 0 0 0-.556.479l-1.187 7.527h-.506l-.24 1.516a.56.56 0 0 0 .554.647h3.882c.46 0 .85-.334.922-.788.06-.26.76-4.852.816-5.09a.932.932 0 0 1 .923-.788h.58c3.76 0 6.705-1.528 7.565-5.946.36-1.847.174-3.388-.777-4.471z"/></svg>,
  wechat: <svg viewBox="0 0 24 24" fill="currentColor" width={24} height={24}><path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178A1.17 1.17 0 0 1 4.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178 1.17 1.17 0 0 1-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 0 1 .598.082l1.584.926a.272.272 0 0 0 .14.047c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 0 1-.023-.156.49.49 0 0 1 .201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-6.656-6.088V8.89c-.135-.01-.27-.027-.407-.03zm-2.53 3.274c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.969-.982z"/></svg>,
  alipay: <svg viewBox="0 0 24 24" fill="currentColor" width={24} height={24}><path d="M16.076,13.732c0.862-1.494,1.55-3.196,2.003-5.045h-4.731V6.988h5.795V6.04h-5.795V3.207h-2.365 c-0.415,0-0.415,0.408-0.415,0.408V6.04H4.707v0.948h5.861v1.699H5.729v0.948h9.386c-0.343,1.18-0.805,2.288-1.352,3.294 c-3.045-1.002-6.295-1.814-8.337-1.314c-1.305,0.321-2.146,0.893-2.641,1.493c-2.267,2.751-0.641,6.929,4.147,6.929 c2.831,0,5.559-1.574,7.673-4.168C17.758,17.381,24,19.976,24,19.976v0.157c0,2.117-1.719,3.833-3.843,3.833H3.845 C1.72,23.966,0,22.249,0,20.132V3.868C0,1.75,1.72,0.034,3.845,0.034h16.312C22.281,0.034,24,1.75,24,3.868v12.409 c0,0-0.784-0.062-4.24-1.216C18.8,14.74,17.511,14.25,16.076,13.732z M5.834,13.034c-0.6,0.059-1.725,0.324-2.341,0.866 c-1.845,1.604-0.741,4.537,2.993,4.537c2.17,0,4.339-1.384,6.042-3.599C10.104,13.659,8.052,12.816,5.834,13.034z"/></svg>
};

function PricingPageContent() {
  const { isReady, language } = useUiPreferences();
  const themeId = useThemeStore((state) => state.themeId);
  const router = useRouter();
  const searchParams = useSearchParams();
  const checkoutMode = searchParams.get('mode');
  const [selectedPlan, setSelectedPlan] = useState<PricingPlanId>('teacher');
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>('paypal');
  const [session, setSession] = useState<AuthSessionView | null>(null);
  const [plans, setPlans] = useState<BillingPlanSummary[]>([]);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState('');
  const [qrCheckout, setQrCheckout] = useState<QrCheckoutState | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState('');

  const content = getPricingContent(language);
  const ui = UI_CHROME[language] ?? UI_CHROME['en-US'];
  const intro = PRICING_INTRO[language] ?? PRICING_INTRO['en-US'];
  const requiredAudience = searchParams.get('required');
  const providerStatus = searchParams.get('status');
  const providerName = searchParams.get('provider');
  const activePlan = content.plans.find((plan) => plan.id === selectedPlan) ?? content.plans[0];
  const activeMethod = content.paymentMethods.find((method) => method.id === selectedMethod) ?? content.paymentMethods[0];
  const ActivePlanIcon = PLAN_ICONS[activePlan.id];
  const selectedPlanSummary = plans.find((plan) => plan.audience === selectedPlan);
  const hasTeacherAccess = session?.user?.entitlements.includes('teacher') ?? false;
  const hasStudentAccess = session?.user?.entitlements.includes('student') ?? false;
  const shellClassName = `${styles.shell} ${PRICING_THEME_CLASS[themeId] ?? styles.themeClassic}`;

  const accountLabel = useMemo(() => {
    if (!session?.authenticated || !session.user) {
      return null;
    }
    return session.user.displayName || session.user.email;
  }, [session]);
  const loadPricingData = useCallback(async () => {
    setSessionLoading(true);
    try {
      const [sessionRes, plansRes] = await Promise.all([
        fetch('/api/auth/session', { cache: 'no-store' }),
        fetch('/api/billing/plans', { cache: 'no-store' }),
      ]);

      const sessionPayload = await sessionRes.json().catch(() => null) as { session?: AuthSessionView } | null;
      const plansPayload = await plansRes.json().catch(() => null) as { plans?: BillingPlanSummary[] } | null;

      setSession(sessionPayload?.session ?? {
        authenticated: false,
        user: null,
        subscriptions: [],
        recentOrders: [],
      });
      setPlans(plansPayload?.plans ?? []);
    } finally {
      setSessionLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPricingData();
  }, [loadPricingData]);

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.background;
    const prevBodyBg = document.body.style.background;
    const vividMode = themeId === 'vivid';
    const classicMode = themeId === 'classic';
    const shellBg = vividMode ? '#fff7e8' : classicMode ? '#efe1c3' : '#1a1a1e';
    const bodyBg = vividMode
      ? 'linear-gradient(135deg, #fff7e8 0%, #ffe8ad 48%, #dcfce7 100%)'
      : classicMode
        ? 'radial-gradient(ellipse at 8% 0%, rgba(126, 83, 32, 0.12) 0%, transparent 45%), '
          + 'radial-gradient(ellipse at 92% 100%, rgba(77, 106, 89, 0.10) 0%, transparent 38%), '
          + 'linear-gradient(180deg, #f3e6c8 0%, #e8d4aa 100%)'
        : 'radial-gradient(ellipse at 8% 0%, rgba(201, 162, 39, 0.06) 0%, transparent 45%), '
        + 'radial-gradient(ellipse at 92% 100%, rgba(212, 175, 55, 0.04) 0%, transparent 38%), '
        + '#1a1a1e';
    document.documentElement.style.background = shellBg;
    document.body.style.background = bodyBg;

    function applyRgDark(el: HTMLElement) {
      el.style.setProperty('background', shellBg, 'important');
      el.style.setProperty('box-shadow', vividMode ? 'inset 0 0 0 1px rgba(180,83,9,0.16)' : classicMode ? 'inset 0 0 0 1px rgba(82,56,32,0.16)' : 'inset 0 0 0 1px rgba(255,255,255,0.06)', 'important');
      el.style.setProperty('border', '0', 'important');
      el.style.setProperty('color', vividMode ? '#5f3b1e' : classicMode ? '#4d3a24' : 'rgba(255,255,255,0.8)', 'important');
      el.querySelectorAll('[class*="board"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.setProperty('background', vividMode ? 'rgba(255,253,247,0.94)' : classicMode ? 'rgba(251,242,220,0.96)' : 'rgba(30,30,34,0.98)', 'important');
        c.style.setProperty('border-color', vividMode ? 'rgba(249,115,22,0.22)' : classicMode ? 'rgba(82,56,32,0.18)' : 'rgba(255,255,255,0.1)', 'important');
        c.style.setProperty('box-shadow', 'none', 'important');
      });
      el.querySelectorAll('[class*="node"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.setProperty('background', vividMode ? 'rgba(255,246,218,0.96)' : classicMode ? 'rgba(239,225,195,0.98)' : 'rgba(38,38,42,0.98)', 'important');
        c.style.setProperty('border-color', vividMode ? 'rgba(249,115,22,0.24)' : classicMode ? 'rgba(82,56,32,0.22)' : 'rgba(255,255,255,0.12)', 'important');
        c.style.setProperty('color', vividMode ? '#5f3b1e' : classicMode ? '#6f5d43' : 'rgba(255,255,255,0.72)', 'important');
      });
      el.querySelectorAll('[class*="nodeActive"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.setProperty('background', vividMode ? 'rgba(250,204,21,0.28)' : classicMode ? 'rgba(126,83,32,0.18)' : 'rgba(201,162,39,0.22)', 'important');
        c.style.setProperty('border-color', vividMode ? '#f97316' : classicMode ? '#7e5320' : '#c9a227', 'important');
        c.style.setProperty('color', vividMode ? '#7c2d12' : classicMode ? '#4d3a24' : '#d4af37', 'important');
      });
    }
    function clearRgDark(el: HTMLElement) {
      el.style.removeProperty('background');
      el.style.removeProperty('box-shadow');
      el.style.removeProperty('border');
      el.style.removeProperty('color');
      el.querySelectorAll('[class*="board"], [class*="node"], [class*="nodeActive"]').forEach((child) => {
        const c = child as HTMLElement;
        c.style.removeProperty('background');
        c.style.removeProperty('border-color');
        c.style.removeProperty('box-shadow');
        c.style.removeProperty('color');
      });
    }

    const timer = window.setTimeout(() => {
      const rg = document.querySelector('.global-route-guide-shell') as HTMLElement | null;
      if (rg) applyRgDark(rg);
    }, 500);

    return () => {
      document.documentElement.style.background = prevHtmlBg;
      document.body.style.background = prevBodyBg;
      window.clearTimeout(timer);
      const rg = document.querySelector('.global-route-guide-shell') as HTMLElement | null;
      if (rg) clearRgDark(rg);
    };
  }, [themeId]);

  useEffect(() => {
    if (requiredAudience === 'teacher' || requiredAudience === 'student') {
      setSelectedPlan(requiredAudience);
    }
  }, [requiredAudience]);

  useEffect(() => {
    if (!providerStatus) {
      return;
    }
    setQrCheckout(null);
    setQrImageUrl('');

    if (providerStatus === 'success') {
      void loadPricingData();
      if (checkoutMode === 'managed') {
        setCheckoutMessage(
          language === 'zh-CN'
            ? `支付状态已返回${providerName ? `（${providerName}）` : ''}，当前账号权益已刷新。`
            : language === 'es-ES'
              ? `El estado del pago ya regreso${providerName ? ` (${providerName})` : ''} y los permisos de esta cuenta se actualizaron.`
              : `Payment status returned${providerName ? ` (${providerName})` : ''}; account entitlements have been refreshed.`,
        );
        return;
      }
      setCheckoutMessage(
        language === 'zh-CN'
          ? `支付渠道已返回${providerName ? `（${providerName}）` : ''}成功状态，当前仍需等待渠道确认后再刷新账号权益。`
          : language === 'es-ES'
            ? `El proveedor${providerName ? ` (${providerName})` : ''} ya devolvio un estado exitoso, pero los permisos se actualizaran cuando la confirmacion del pago termine.`
            : `The provider${providerName ? ` (${providerName})` : ''} returned a success status, but account entitlements will refresh after payment confirmation completes.`,
      );
      return;
    }

    if (providerStatus === 'cancel') {
      setCheckoutMessage(language === 'zh-CN' ? '你已取消当前支付流程。' : language === 'es-ES' ? 'Cancelaste el proceso de pago actual.' : 'You canceled the current payment flow.');
      return;
    }

    if (providerStatus === 'pending') {
      setCheckoutMessage(language === 'zh-CN' ? '支付已创建，请在所选渠道完成确认。' : language === 'es-ES' ? 'El pago ya fue creado. Completa la confirmacion en el canal elegido.' : 'Checkout was created. Complete confirmation in the selected payment rail.');
    }
  }, [checkoutMode, language, loadPricingData, providerName, providerStatus]);

  useEffect(() => {
    if (!qrCheckout?.qrContent) {
      setQrImageUrl('');
      return;
    }
    let active = true;
    void QRCode.toDataURL(qrCheckout.qrContent, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#071321',
        light: '#0000',
      },
    })
      .then((dataUrl) => {
        if (active) {
          setQrImageUrl(dataUrl);
        }
      })
      .catch(() => {
        if (active) {
          setQrImageUrl('');
        }
      });
    return () => {
      active = false;
    };
  }, [qrCheckout?.qrContent]);

  useEffect(() => {
    setQrCheckout(null);
    setQrImageUrl('');
  }, [selectedMethod, selectedPlan]);

  const handlePlanSelect = (planId: PricingPlanId) => {
    setSelectedPlan(planId);
    setTimeout(() => {
      document.getElementById('payment-console')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  async function handleCheckout() {
    if (!session?.authenticated) {
      router.push(`/auth?redirect=${encodeURIComponent('/pricing')}`);
      return;
    }

    setCheckoutLoading(true);
    setCheckoutMessage('');
    setQrCheckout(null);
    setQrImageUrl('');

    try {
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audience: selectedPlan, provider: selectedMethod }),
      });
      const payload = await response.json().catch(() => null) as {
        error?: string;
        checkout?: {
          orderId?: string;
          checkoutUrl: string | null;
          displayMode?: 'redirect' | 'qr';
          qrContent?: string | null;
          message?: string;
          providerReference?: string | null;
        };
        session?: AuthSessionView;
      } | null;

      if (!response.ok) {
        setCheckoutMessage(payload?.error || 'Checkout failed.');
        return;
      }

      if (payload?.session) {
        setSession(payload.session);
      }

      if (payload?.checkout?.displayMode === 'qr' && payload.checkout.qrContent) {
        setQrCheckout({
          orderId: payload.checkout.orderId || '',
          provider: selectedMethod,
          qrContent: payload.checkout.qrContent,
          providerReference: payload.checkout.providerReference,
          message: payload.checkout.message || ui.qrHint,
        });
        setCheckoutMessage(payload.checkout.message || ui.qrHint);
        return;
      }

      if (payload?.checkout?.checkoutUrl) {
        window.location.href = payload.checkout.checkoutUrl;
        return;
      }

      setCheckoutMessage(payload?.checkout?.message || (language === 'zh-CN' ? '支付已处理。' : language === 'es-ES' ? 'El pago fue procesado.' : 'Checkout completed.'));
    } catch {
      setCheckoutMessage(language === 'zh-CN' ? '创建支付时发生错误，请稍后再试。' : language === 'es-ES' ? 'Ocurrio un error al crear el pago. Intentalo de nuevo.' : 'An error occurred while creating checkout. Please try again.');
    } finally {
      setCheckoutLoading(false);
    }
  }

  if (!isReady) {
    return <main className={styles.shell} aria-hidden="true" />;
  }

  const methodOrder: PaymentMethodId[] = ['paypal', 'alipay', 'wechat'];
  const sortedMethods = [...content.paymentMethods].sort(
    (a, b) => methodOrder.indexOf(a.id) - methodOrder.indexOf(b.id)
  );

  return (
    <>
    <main className={shellClassName}>
      <section className="drexel-page-hero drexel-page-hero--image">
        <AmbientImageCarousel images={CAMPUS_CAROUSEL} asBackground overlay="scrim" />
        <div className="drexel-page-hero__inner drx-reveal">
          <h1 className="drexel-page-hero__title"><ShinyText>{intro.title}</ShinyText></h1>
          <p className="drexel-page-hero__subtitle">{intro.subtitle}</p>
        </div>
      </section>

      {/* Hero */}
      {checkoutMessage && (
        <section className={styles.hero}>
          <div className={styles.checkoutStatus} role="status" aria-live="polite">
            {checkoutMessage}
          </div>
        </section>
      )}

      {/* Account context - compact top bar */}
      <section className={styles.accountBar}>
        {sessionLoading ? (
          <span className={styles.accountText}>{ui.syncAccount}</span>
        ) : session?.authenticated && session.user ? (
          <div className={styles.accountSignedIn}>
            <div className={styles.accountMeta}>
              <strong>{accountLabel}</strong>
              <span>{session.user.email}</span>
            </div>
            <div className={styles.accountChips}>
              <span className={`${styles.accountChip} ${hasTeacherAccess ? styles.accountChipActive : ''}`}>
                {ui.teacherAccess}
              </span>
              <span className={`${styles.accountChip} ${hasStudentAccess ? styles.accountChipActive : ''}`}>
                {ui.studentAccess}
              </span>
            </div>
          </div>
        ) : (
          <div className={styles.accountSignedOut}>
            <div className={styles.accountMeta}>
              <strong>{ui.signInFirst}</strong>
            </div>
            <Link className={styles.accountLink} href={`/auth?redirect=${encodeURIComponent('/pricing')}`}>
              {ui.signInCta}
            </Link>
          </div>
        )}
      </section>

      {/* Step indicator */}
      <nav className={styles.stepNav} aria-label="Checkout steps">
        <ol className={styles.stepList}>
          <li className={`${styles.stepItem} ${styles.stepActive}`}>
            <span className={styles.stepNumber}>1</span>
            <span className={styles.stepLabel}>{ui.step1Label}</span>
          </li>
          <li className={styles.stepDivider} aria-hidden="true" />
          <li className={styles.stepItem}>
            <span className={styles.stepNumber}>2</span>
            <span className={styles.stepLabel}>{ui.step2Label}</span>
          </li>
          <li className={styles.stepDivider} aria-hidden="true" />
          <li className={styles.stepItem}>
            <span className={styles.stepNumber}>3</span>
            <span className={styles.stepLabel}>{ui.step3Label}</span>
          </li>
        </ol>
      </nav>

      {/* Plans */}
      <section className={styles.planSection} data-guide-focus="pricing-plans" aria-labelledby="plans-heading">
        <div className={`${styles.planGrid} drx-stagger`}>
          {content.plans.map((plan) => {
            const PlanIcon = PLAN_ICONS[plan.id];
            const selected = plan.id === selectedPlan;
            return (
              <div
                key={plan.id}
                className={`${styles.planCard} drx-hover-lift ${selected ? styles.planCardActive : ''}`}
                role="group"
                aria-label={plan.name}
              >
                <div className={styles.planHeader}>
                  <div className={styles.planIcon}><PlanIcon size={22} /></div>
                  <div className={styles.planHeaderText}>
                    <span className={styles.planBadge}>{plan.badge}</span>
                    <h3 className={styles.planName}>{plan.name}</h3>
                  </div>
                </div>

                <div className={styles.planPriceBlock}>
                  <div className={styles.planPrice}>{plan.price}<span>{plan.billingPeriod}</span></div>
                </div>

                <ul className={styles.featureList}>
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <Check size={16} aria-hidden="true" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  className={`${styles.planCta} ${selected ? styles.planCtaSelected : ''}`}
                  onClick={() => handlePlanSelect(plan.id)}
                  aria-pressed={selected}
                >
                  <span>{selected ? content.plans.find(p => p.id === plan.id)?.cta : plan.cta}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Payment console */}
      <section id="payment-console" className={styles.paymentSection} aria-labelledby="payment-heading" data-gsap-reveal>
        <div className={styles.paymentBoard}>
          {/* Payment methods */}
          <div className={styles.methodGrid} role="radiogroup" aria-label="Payment methods">
            {sortedMethods.map((method) => {
              const active = method.id === selectedMethod;
              return (
                <button
                  key={method.id}
                  type="button"
                  className={`${styles.methodCard} ${active ? styles.methodCardActive : ''}`}
                  onClick={() => setSelectedMethod(method.id)}
                  role="radio"
                  aria-checked={active}
                >
                  <span className={styles.methodMark} aria-hidden="true">
                    {METHOD_ICONS[method.id] || method.mark}
                  </span>
                  <div className={styles.methodBody}>
                    <strong>{method.label}</strong>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Order summary + checkout */}
          <aside className={styles.summaryCard}>
            <div className={styles.summaryHeader}>
              <Lock size={14} aria-hidden="true" />
              <span>{ui.secureCheckout}</span>
            </div>

            <div className={styles.summaryBody}>
              <div className={styles.summaryRow}>
                <span className={styles.summaryRowLabel}>{content.selectedPlanLabel}</span>
                <div className={styles.summaryRowValue}>
                  <ActivePlanIcon size={16} aria-hidden="true" />
                  <strong>{activePlan.name}</strong>
                </div>
              </div>

              <div className={styles.summaryRow}>
                <span className={styles.summaryRowLabel}>{content.monthlyLabel}</span>
                <div className={styles.summaryRowValue}>
                  <strong>{selectedPlanSummary ? `${selectedPlanSummary.currency} ${(selectedPlanSummary.amountMinor / 100).toFixed(0)}` : activePlan.price}</strong>
                </div>
              </div>

              <div className={styles.summaryRow}>
                <span className={styles.summaryRowLabel}>{content.selectedMethodLabel}</span>
                <div className={styles.summaryRowValue}>
                  <strong>{activeMethod.label}</strong>
                </div>
              </div>

              <div className={styles.summaryDivider} aria-hidden="true" />

              <div className={styles.summaryTotal}>
                <span>{ui.orderSummary}</span>
                <div className={styles.selectionPrice}>
                  {selectedPlanSummary ? `${selectedPlanSummary.currency} ${(selectedPlanSummary.amountMinor / 100).toFixed(0)}` : activePlan.price}
                  <span>{activePlan.billingPeriod}</span>
                </div>
              </div>
            </div>

            {qrCheckout ? (
              <div className={styles.qrPanel}>
                <div className={styles.qrPanelHeader}>
                  <strong>{ui.qrTitle}</strong>
                  <span>{activeMethod.label}</span>
                </div>
                <div className={styles.qrFigure}>
                  {qrImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrImageUrl} alt={`${activeMethod.label} QR code`} width={200} height={200} />
                  ) : (
                    <div className={styles.qrSkeleton} />
                  )}
                </div>
                <p className={styles.qrCaption}>{qrCheckout.message || ui.qrHint}</p>
                <a className={styles.rawQrLink} href={qrCheckout.qrContent} target="_blank" rel="noreferrer">
                  {ui.qrOpenLink}
                </a>
              </div>
            ) : null}

            <button
              type="button"
              className={styles.checkoutButton}
              onClick={handleCheckout}
              disabled={checkoutLoading || sessionLoading}
            >
              <span>
                {checkoutLoading
                  ? ui.creatingCheckout
                  : session?.authenticated
                    ? `${ui.activationPrefix} ${activePlan.name}`
                    : ui.signInToContinue}
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => void loadPricingData()}
              disabled={sessionLoading}
            >
              {ui.refreshAccess}
            </button>
          </aside>
        </div>
      </section>

    </main>
    <SubscribeFooter locale={language} />
    </>
  );
}
