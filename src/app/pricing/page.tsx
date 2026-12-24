'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, BookOpen, Check, ChevronDown, GraduationCap, Landmark, Lock, ReceiptText } from 'lucide-react';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import { SUPPORT_EMAIL } from '@/lib/site';
import type { AuthSessionView, BillingPlanSummary, PaymentOrderSummary } from '@/lib/account';
import { getPricingContent, type PaymentMethodId, type PricingPlanId } from './pricing-content';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { IslandPayment } from '@/components/island/island-payment';
import { getIslandCopy } from '@/components/island/island-copy';
import styles from './pricing.module.css';

const PLAN_ICONS = {
  'teacher-lite': BookOpen,
  teacher: BookOpen,
  student: GraduationCap,
} as const;

/** API 不可用时至少把三档公开价格展示出来，避免定价页空白。 */
const FALLBACK_LESSON_PACKS: LessonPackSummary[] = [
  { id: 'pack_single_lesson', code: 'single-lesson', name: '单节课', description: '生成 1 节完整课堂', currency: 'CNY', amountMinor: 1990, credits: 1, validDays: 30 },
  { id: 'pack_twelve_lessons', code: 'twelve-lessons', name: '12 节课', description: '生成 12 节完整课堂', currency: 'CNY', amountMinor: 7900, credits: 12, validDays: 60 },
  { id: 'pack_twenty_lessons', code: 'twenty-lessons', name: '20 节课', description: '生成 20 节完整课堂', currency: 'CNY', amountMinor: 19900, credits: 20, validDays: 90 },
];

const PRICING_THEME_CLASS: Record<ThemeId, string> = {
  'campus-light': styles.themeShell,
  'charter-navy': styles.themeShell,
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
  paymentUnavailable: string;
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
    paymentUnavailable: '支付通道暂时不可用，请稍后重试，或先购买课包/使用免费试用额度。',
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
    paymentUnavailable: 'The payment channel is temporarily unavailable. Try again later, or use a lesson pack / your free trial credit.',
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
    paymentUnavailable: 'El canal de pago no esta disponible ahora. Intentalo mas tarde o usa un paquete de clases o tu credito de prueba.',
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
    title: '方案与价格',
    subtitle: '按月订阅方案、课堂额度包与机构席位报价。',
  },
  'en-US': {
    eyebrow: 'Education Delivery Plans',
    title: 'Plans and pricing',
    subtitle: 'Monthly plans, classroom credit packs, and institutional seat quotes.',
  },
  'es-ES': {
    eyebrow: 'Planes de entrega educativa',
    title: 'Planes y precios',
    subtitle: 'Suscripciones mensuales, paquetes de créditos y precios por puestos.',
  },
};

interface QrCheckoutState {
  orderId: string;
  provider: PaymentMethodId;
  qrContent: string;
  providerReference?: string | null;
  message: string;
}


// Credit packs are stored in the database with Chinese names, which leaked into
// the English and Spanish pricing pages. Copy is keyed by pack code so a DB
// edit cannot reintroduce the leak.
const PACK_COPY: Record<string, Record<'en-US' | 'es-ES', { name: string; description: string }>> = {
  'single-lesson': {
    'en-US': { name: 'Single lesson', description: 'One complete classroom with handout and practice sheet, valid for 30 days.' },
    'es-ES': { name: 'Clase suelta', description: 'Una clase completa con material y hoja de practicas, valida 30 dias.' },
  },
  'five-lessons': {
    'en-US': { name: '5 lessons', description: 'Five complete classrooms, valid for 30 days.' },
    'es-ES': { name: '5 clases', description: 'Cinco clases completas, validas 30 dias.' },
  },
  'twelve-lessons': {
    'en-US': { name: '12 lessons', description: 'Twelve complete classrooms, about ¥6.58 each, valid for 60 days.' },
    'es-ES': { name: '12 clases', description: 'Doce clases completas, unos ¥6,58 cada una, validas 60 dias.' },
  },
  'twenty-lessons': {
    'en-US': { name: '20 lessons', description: 'Twenty complete classrooms, about ¥9.95 each, valid for 90 days.' },
    'es-ES': { name: '20 clases', description: 'Veinte clases completas, unos ¥9,95 cada una, validas 90 dias.' },
  },
};

function packCopy(pack: { code: string; name: string; description: string }, language: string) {
  if (language === 'zh-CN') return { name: pack.name, description: pack.description };
  return PACK_COPY[pack.code]?.[language === 'es-ES' ? 'es-ES' : 'en-US'] ?? { name: pack.name, description: pack.description };
}

export default function PricingPage() {
  return (
    <Suspense fallback={<main className={styles.shell} aria-hidden="true" />}>
      <PricingPageContent />
    </Suspense>
  );
}

const METHOD_BRAND_COLORS: Record<PaymentMethodId, string> = {
  paypal: '#003087',
  alipay: '#1677ff',
  wechat: '#07c160',
};

function renderMethodIcon(methodId: PaymentMethodId, monochrome: boolean) {
  const fill = monochrome ? 'currentColor' : METHOD_BRAND_COLORS[methodId];
  if (methodId === 'paypal') {
    return <svg viewBox="0 0 24 24" fill={fill} width={24} height={24}><path d="M7.076 21.337H2.47a.641.641 0 0 1-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106zm14.146-14.42a3.35 3.35 0 0 0-.607-.541c-.013.076-.026.175-.041.254-.93 4.778-4.005 7.201-9.138 7.201h-2.19a.563.563 0 0 0-.556.479l-1.187 7.527h-.506l-.24 1.516a.56.56 0 0 0 .554.647h3.882c.46 0 .85-.334.922-.788.06-.26.76-4.852.816-5.09a.932.932 0 0 1 .923-.788h.58c3.76 0 6.705-1.528 7.565-5.946.36-1.847.174-3.388-.777-4.471z"/></svg>;
  }
  if (methodId === 'wechat') {
    return <svg viewBox="0 0 24 24" fill={fill} width={24} height={24}><path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178A1.17 1.17 0 0 1 4.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178 1.17 1.17 0 0 1-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 0 1 .598.082l1.584.926a.272.272 0 0 0 .14.047c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 0 1-.023-.156.49.49 0 0 1 .201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-6.656-6.088V8.89c-.135-.01-.27-.027-.407-.03zm-2.53 3.274c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.969-.982z"/></svg>;
  }
  return <svg viewBox="0 0 24 24" fill={fill} width={24} height={24}><path d="M16.076,13.732c0.862-1.494,1.55-3.196,2.003-5.045h-4.731V6.988h5.795V6.04h-5.795V3.207h-2.365 c-0.415,0-0.415,0.408-0.415,0.408V6.04H4.707v0.948h5.861v1.699H5.729v0.948h9.386c-0.343,1.18-0.805,2.288-1.352,3.294 c-3.045-1.002-6.295-1.814-8.337-1.314c-1.305,0.321-2.146,0.893-2.641,1.493c-2.267,2.751-0.641,6.929,4.147,6.929 c2.831,0,5.559-1.574,7.673-4.168C17.758,17.381,24,19.976,24,19.976v0.157c0,2.117-1.719,3.833-3.843,3.833H3.845 C1.72,23.966,0,22.249,0,20.132V3.868C0,1.75,1.72,0.034,3.845,0.034h16.312C22.281,0.034,24,1.75,24,3.868v12.409 c0,0-0.784-0.062-4.24-1.216C18.8,14.74,17.511,14.25,16.076,13.732z M5.834,13.034c-0.6,0.059-1.725,0.324-2.341,0.866 c-1.845,1.604-0.741,4.537,2.993,4.537c2.17,0,4.339-1.384,6.042-3.599C10.104,13.659,8.052,12.816,5.834,13.034z"/></svg>;
}

type LessonPackSummary = {
  id: string;
  code: string;
  name: string;
  description: string;
  currency: string;
  amountMinor: number;
  credits: number;
  validDays: number;
};

function PricingPageContent() {
  const { isReady, language } = useUiPreferences();
  const themeId = useThemeStore((state) => state.themeId);
  const router = useRouter();
  const searchParams = useSearchParams();
  const checkoutMode = searchParams.get('mode');
  const [selectedPlan, setSelectedPlan] = useState<PricingPlanId>('teacher');
  // 人民币定价的买家在国内：支付宝默认置顶，PayPal 排最后。
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>('alipay');
  const [session, setSession] = useState<AuthSessionView | null>(null);
  const [plans, setPlans] = useState<BillingPlanSummary[]>([]);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState('');
  const [qrCheckout, setQrCheckout] = useState<QrCheckoutState | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceTitleType, setInvoiceTitleType] = useState<'personal' | 'company'>('company');
  const [invoiceBuyerTitle, setInvoiceBuyerTitle] = useState('');
  const [invoiceTaxId, setInvoiceTaxId] = useState('');
  const [invoiceEmail, setInvoiceEmail] = useState('');
  const [invoiceRemark, setInvoiceRemark] = useState('');
  const [invoiceOrderId, setInvoiceOrderId] = useState('');
  const [invoiceState, setInvoiceState] = useState<'idle' | 'submitting' | 'success' | 'failed'>('idle');
  const [invoiceMessage, setInvoiceMessage] = useState('');
  const [lessonPacks, setLessonPacks] = useState<LessonPackSummary[]>([]);
  const [packLoadingId, setPackLoadingId] = useState('');

  // 额度包商品走公开接口：未登录也要能看见「单节课多少钱」，
  // 否则用户连要不要注册都判断不了。
  useEffect(() => {
    let active = true;
    fetch('/api/billing/packs', { cache: 'no-store' })
      .then((response) => response.json())
      .then((payload: { packs?: LessonPackSummary[] } | null) => {
        if (active && Array.isArray(payload?.packs)) {
          setLessonPacks(payload.packs);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const content = getPricingContent(language);
  const ui = UI_CHROME[language] ?? UI_CHROME['en-US'];
  const intro = PRICING_INTRO[language] ?? PRICING_INTRO['en-US'];
  const requiredAudience = searchParams.get('required');
  const providerStatus = searchParams.get('status');
  const providerName = searchParams.get('provider');
  const paypalOrderId = searchParams.get('orderId');
  const activePlan = content.plans.find((plan) => plan.id === selectedPlan) ?? content.plans[0];
  const activeMethod = content.paymentMethods.find((method) => method.id === selectedMethod) ?? content.paymentMethods[0];
  const ActivePlanIcon = PLAN_ICONS[activePlan.id];
  const selectedPlanSummary = plans.find((plan) => plan.code === activePlan.planCode);
  const hasTeacherAccess = session?.user?.entitlements.includes('teacher') ?? false;
  const hasStudentAccess = session?.user?.entitlements.includes('student') ?? false;
  const shellClassName = `${styles.shell} ${PRICING_THEME_CLASS[themeId] ?? styles.themeShell}`;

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
        // 不用 lite：发票申请需要 recentOrders 里的已支付订单。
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
      if (providerName === 'paypal' && paypalOrderId) {
        void (async () => {
          try {
            const response = await fetch('/api/billing/providers/paypal/capture', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ orderId: paypalOrderId }),
            });
            const payload = await response.json().catch(() => null) as { error?: string } | null;
            await loadPricingData();
            if (response.ok) {
              setCheckoutMessage(
                language === 'zh-CN'
                  ? 'PayPal 支付已确认，账号权益已刷新。'
                  : language === 'es-ES'
                    ? 'El pago con PayPal se confirmo y los permisos de la cuenta se actualizaron.'
                    : 'PayPal payment confirmed and account entitlements have been refreshed.',
              );
              return;
            }
            setCheckoutMessage(
              payload?.error
                || (language === 'zh-CN'
                  ? 'PayPal 支付确认失败，请联系支持。'
                  : language === 'es-ES'
                    ? 'No se pudo confirmar el pago con PayPal. Contacta con soporte.'
                    : 'PayPal payment could not be confirmed. Contact support.'),
            );
          } catch {
            await loadPricingData();
            setCheckoutMessage(
              language === 'zh-CN'
                ? 'PayPal 支付确认请求失败，请刷新后重试。'
                : language === 'es-ES'
                  ? 'La confirmacion del pago con PayPal fallo. Actualiza e intentalo de nuevo.'
                  : 'The PayPal confirmation request failed. Refresh and try again.',
            );
          }
        })();
        return;
      }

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
  }, [checkoutMode, language, loadPricingData, paypalOrderId, providerName, providerStatus]);

  useEffect(() => {
    if (!qrCheckout?.qrContent) {
      setQrImageUrl('');
      return;
    }
    let active = true;
    void import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(qrCheckout.qrContent, {
          width: 220,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: {
            dark: '#071321',
            light: '#0000',
          },
        }),
      )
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

  // 扫码支付轮询：回调写库后订单变 paid，这里把「付完款要手点刷新」的掉单
  // 体感补掉 —— 最多轮 10 分钟，paid 即刷新权益并清空二维码。
  const qrOrderId = qrCheckout?.orderId;
  useEffect(() => {
    if (!qrOrderId) {
      return;
    }
    let stopped = false;
    let timer: number | undefined;
    let attempts = 0;
    const maxAttempts = 150; // 4s × 150 ≈ 10 min

    const poll = async () => {
      if (stopped) {
        return;
      }
      attempts += 1;
      try {
        const response = await fetch(`/api/billing/orders/${qrOrderId}`, { cache: 'no-store' });
        const payload = (await response.json().catch(() => null)) as
          | { order?: { status?: PaymentOrderSummary['status'] } }
          | null;
        if (payload?.order?.status === 'paid') {
          await loadPricingData();
          if (!stopped) {
            setQrCheckout(null);
            setQrImageUrl('');
            setCheckoutMessage(
              language === 'zh-CN'
                ? '支付已确认，账号权益已自动开通。'
                : language === 'es-ES'
                  ? 'El pago se confirmo y los permisos se activaron automaticamente.'
                  : 'Payment confirmed — entitlements have been activated automatically.',
            );
          }
          return;
        }
      } catch {
        // 网络抖动继续轮询
      }
      if (attempts < maxAttempts && !stopped) {
        timer = window.setTimeout(() => void poll(), 4000);
      }
    };

    timer = window.setTimeout(() => void poll(), 4000);
    return () => {
      stopped = true;
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
  }, [qrOrderId, loadPricingData, language]);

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
        body: JSON.stringify({ audience: selectedPlan, planCode: activePlan.planCode, provider: selectedMethod }),
      });
      const payload = await response.json().catch(() => null) as {
        error?: string;
        code?: string;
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
        // The server no longer echoes provider configuration names. Known
        // availability codes get a localized sentence; anything else keeps the
        // server's (already generic) message.
        setCheckoutMessage(
          payload?.code === 'BILLING_PROVIDER_UNAVAILABLE'
            ? ui.paymentUnavailable
            : payload?.error || ui.paymentUnavailable,
        );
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

  async function handlePackCheckout(packId: string) {
    if (!session?.authenticated) {
      router.push(`/auth?redirect=${encodeURIComponent('/pricing')}`);
      return;
    }

    setPackLoadingId(packId);
    setCheckoutMessage('');
    setQrCheckout(null);
    setQrImageUrl('');

    try {
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId, provider: selectedMethod }),
      });
      const payload = await response.json().catch(() => null) as {
        error?: string;
        code?: string;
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
        // The server no longer echoes provider configuration names. Known
        // availability codes get a localized sentence; anything else keeps the
        // server's (already generic) message.
        setCheckoutMessage(
          payload?.code === 'BILLING_PROVIDER_UNAVAILABLE'
            ? ui.paymentUnavailable
            : payload?.error || ui.paymentUnavailable,
        );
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
        document.getElementById('lesson-packs')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      if (payload?.checkout?.checkoutUrl) {
        window.location.href = payload.checkout.checkoutUrl;
        return;
      }

      setCheckoutMessage(
        payload?.checkout?.message
        || (language === 'zh-CN' ? '支付已处理。' : language === 'es-ES' ? 'El pago fue procesado.' : 'Checkout completed.'),
      );
    } catch {
      setCheckoutMessage(
        language === 'zh-CN'
          ? '创建支付时发生错误，请稍后再试。'
          : language === 'es-ES'
            ? 'Ocurrio un error al crear el pago. Intentalo de nuevo.'
            : 'An error occurred while creating checkout. Please try again.',
      );
    } finally {
      setPackLoadingId('');
    }
  }

  if (!isReady) {
    return <main className="uds-page-skeleton" aria-busy="true" aria-label="Loading" />;
  }

  const methodOrder: PaymentMethodId[] = ['alipay', 'wechat', 'paypal'];
  const sortedMethods = [...content.paymentMethods].sort(
    (a, b) => methodOrder.indexOf(a.id) - methodOrder.indexOf(b.id)
  );
  // A plain filter, not useMemo: this lives after the `!isReady` early return,
  // and a hook here would change the hook order between renders.
  const paidOrders = (session?.recentOrders ?? []).filter((order) => order.status === 'paid');
  const displayedPacks = lessonPacks.length > 0 ? lessonPacks : FALLBACK_LESSON_PACKS;
  const schoolMailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(content.schoolPlan.mailSubject)}&body=${encodeURIComponent(content.schoolPlan.mailBody)}`;
  const customMailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(content.customPlan.mailSubject)}&body=${encodeURIComponent(content.customPlan.mailBody)}`;
  const remarkLabel = language === 'zh-CN'
    ? `${content.invoice.remarkLabel}（${content.invoice.optional}）`
    : `${content.invoice.remarkLabel} (${content.invoice.optional})`;

  async function handleInvoiceSubmit() {
    if (!session?.authenticated || !invoiceOrderId || !invoiceBuyerTitle.trim() || !invoiceEmail.trim()) {
      return;
    }
    setInvoiceState('submitting');
    setInvoiceMessage('');
    try {
      const response = await fetch('/api/billing/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: invoiceOrderId,
          titleType: invoiceTitleType,
          buyerTitle: invoiceBuyerTitle,
          taxId: invoiceTaxId,
          email: invoiceEmail,
          remark: invoiceRemark,
        }),
      });
      if (response.ok) {
        setInvoiceState('success');
        setInvoiceMessage(content.invoice.success);
        return;
      }
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      setInvoiceState('failed');
      setInvoiceMessage(payload?.error || content.invoice.failed);
    } catch {
      setInvoiceState('failed');
      setInvoiceMessage(content.invoice.failed);
    }
  }

  return (
    <>
    <IslandPayment
      orderId={qrCheckout?.orderId || null}
      orders={session?.recentOrders ?? []}
      amountLabel={selectedPlanSummary ? `${selectedPlanSummary.currency} ${(selectedPlanSummary.amountMinor / 100).toFixed(0)}` : activePlan.price}
      providerLabel={activeMethod.label}
      copy={getIslandCopy(language)}
    />
    <main className={`pricing-page ${shellClassName}`}>
      <section className="ss-hero">
        <div className="ss-container">
          <span className="ss-kicker">MyMAIC / Pricing</span>
          <h1 className="ss-title">{intro.title}</h1>
          <p className="ss-lead">{intro.subtitle}</p>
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

          {/* 学校与团队：询价档，不走线上收款（采购走对公与合同）。 */}
          <div className={`${styles.planCard} drx-hover-lift`} role="group" aria-label={content.schoolPlan.name}>
            <div className={styles.planHeader}>
              <div className={styles.planIcon}><Landmark size={22} /></div>
              <div className={styles.planHeaderText}>
                <span className={styles.planBadge}>{content.schoolPlan.badge}</span>
                <h3 className={styles.planName}>{content.schoolPlan.name}</h3>
              </div>
            </div>

            <div className={styles.planPriceBlock}>
              <div className={styles.planPrice}>{content.schoolPlan.price}</div>
            </div>

            <p className={styles.schoolNote}>{content.schoolPlan.audience}</p>

            <ul className={styles.featureList}>
              {content.schoolPlan.features.map((feature) => (
                <li key={feature}>
                  <Check size={16} aria-hidden="true" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <a className={styles.planCta} href={schoolMailto}>
              <span>{content.schoolPlan.cta}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </a>
            <p className={styles.schoolNote}>{content.schoolPlan.note}</p>
          </div>
        </div>
        <p className={styles.schoolNote} role="note">{content.studentMinorNote}</p>
      </section>

      {/* Payment console */}
      <section id="payment-console" className={styles.paymentSection} aria-labelledby="payment-heading" data-gsap-reveal suppressHydrationWarning>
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
                  <span className={styles.methodMark} data-method={method.id} aria-hidden="true">
                    {renderMethodIcon(method.id, false)}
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

            {/* 数电票开票申请：采购流程（学校 / 机构）必需。 */}
            <div className={styles.invoiceBlock}>
              <button
                type="button"
                className={styles.invoiceToggle}
                onClick={() => setInvoiceOpen((open) => !open)}
                aria-expanded={invoiceOpen}
              >
                <span><ReceiptText size={15} aria-hidden="true" style={{ marginRight: 6, verticalAlign: -2 }} />{content.invoice.label}</span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>

              {invoiceOpen ? (
                session?.authenticated ? (
                  paidOrders.length === 0 ? (
                    <p className={styles.invoiceHint}>{content.invoice.noPaidOrder}</p>
                  ) : (
                    <>
                      <p className={styles.invoiceHint}>{content.invoice.hint}</p>
                      <div className={styles.invoiceGrid}>
                        <div>
                          <label className={styles.invoiceLabel} htmlFor="invoice-order">{content.invoice.orderLabel}</label>
                          <select
                            id="invoice-order"
                            className={styles.invoiceSelect}
                            value={invoiceOrderId || paidOrders[0].id}
                            onChange={(event) => setInvoiceOrderId(event.target.value)}
                          >
                            {paidOrders.map((order) => (
                              <option key={order.id} value={order.id}>
                                {`${order.id.slice(0, 14)}… · ${order.currency} ${(order.amountMinor / 100).toFixed(0)} · ${order.provider}`}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <span className={styles.invoiceLabel}>{content.invoice.titleTypeLabel}</span>
                          <div className={styles.invoiceSegment}>
                            <button type="button" data-active={invoiceTitleType === 'personal'} onClick={() => setInvoiceTitleType('personal')}>
                              {content.invoice.personalTitle}
                            </button>
                            <button type="button" data-active={invoiceTitleType === 'company'} onClick={() => setInvoiceTitleType('company')}>
                              {content.invoice.companyTitle}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className={styles.invoiceLabel} htmlFor="invoice-title">{content.invoice.buyerTitleLabel}</label>
                          <input
                            id="invoice-title"
                            className={styles.invoiceInput}
                            value={invoiceBuyerTitle}
                            onChange={(event) => setInvoiceBuyerTitle(event.target.value)}
                          />
                        </div>

                        {invoiceTitleType === 'company' ? (
                          <div>
                            <label className={styles.invoiceLabel} htmlFor="invoice-tax">{content.invoice.taxIdLabel}</label>
                            <input
                              id="invoice-tax"
                              className={styles.invoiceInput}
                              value={invoiceTaxId}
                              onChange={(event) => setInvoiceTaxId(event.target.value)}
                            />
                          </div>
                        ) : null}

                        <div>
                          <label className={styles.invoiceLabel} htmlFor="invoice-email">{content.invoice.emailLabel}</label>
                          <input
                            id="invoice-email"
                            type="email"
                            className={styles.invoiceInput}
                            value={invoiceEmail}
                            onChange={(event) => setInvoiceEmail(event.target.value)}
                          />
                        </div>

                        <div>
                          <label className={styles.invoiceLabel} htmlFor="invoice-remark">
                            {remarkLabel}
                          </label>
                          <input
                            id="invoice-remark"
                            className={styles.invoiceInput}
                            value={invoiceRemark}
                            onChange={(event) => setInvoiceRemark(event.target.value)}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        className={styles.checkoutButton}
                        style={{ marginTop: 12 }}
                        onClick={() => void handleInvoiceSubmit()}
                        disabled={
                          invoiceState === 'submitting'
                          || !invoiceBuyerTitle.trim()
                          || !invoiceEmail.trim()
                          || (invoiceTitleType === 'company' && !invoiceTaxId.trim())
                        }
                      >
                        <span>{invoiceState === 'submitting' ? content.invoice.submitting : content.invoice.submit}</span>
                        <ArrowRight size={16} aria-hidden="true" />
                      </button>

                      {invoiceMessage ? (
                        <p className={styles.invoiceStatus} data-state={invoiceState === 'failed' ? 'failed' : 'success'} role="status">
                          {invoiceMessage}
                        </p>
                      ) : null}
                    </>
                  )
                ) : (
                  <p className={styles.invoiceHint}>{ui.signInBody}</p>
                )
              ) : null}
            </div>
          </aside>
        </div>
      </section>

      {displayedPacks.length > 0 ? (
        <section className="ss-hero" id="lesson-packs" aria-labelledby="lesson-packs-title">
          <div className="ss-container" style={{ width: 'auto', maxWidth: 'none', boxSizing: 'border-box' }}>
            <span className="ss-kicker">Lesson packs</span>
            <h2 className="ss-title" id="lesson-packs-title">
              {language === 'zh-CN'
                ? '不用先订阅：单节课直接买'
                : language === 'es-ES'
                  ? 'Sin suscripcion: compra por clase'
                  : 'No subscription needed: buy by the lesson'}
            </h2>
            <p className="ss-lead">
              {language === 'zh-CN'
                ? '一次生成一节完整课堂（含讲义与练习单），用多少买多少，不压月度承诺。'
                : language === 'es-ES'
                  ? 'Genera una clase completa cuando la necesites. Pagas solo por lo que usas.'
                  : 'Generate one complete classroom when you need it. Pay only for what you use.'}
            </p>
            <div
              style={{
                display: 'grid',
                gap: 16,
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                marginTop: 24,
              }}
            >
              {displayedPacks.map((pack) => (
                <article
                  key={pack.id}
                  style={{
                    border: '1px solid rgba(255,255,255,0.16)',
                    borderRadius: 18,
                    padding: 20,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <h3 style={{ margin: 0, fontSize: 18 }}>{packCopy(pack, language).name}</h3>
                  <p style={{ margin: 0, fontSize: 30, fontWeight: 700, lineHeight: 1.1 }}>
                    {`¥${(pack.amountMinor / 100).toFixed(2)}`}
                  </p>
                  <p style={{ margin: 0, opacity: 0.72, fontSize: 13 }}>
                    {pack.credits}
                    {language === 'zh-CN' ? ' 节课' : language === 'es-ES' ? ' clases' : ' lessons'}
                    {` · ${pack.validDays}`}
                    {language === 'zh-CN' ? ' 天有效' : language === 'es-ES' ? ' dias' : ' days'}
                  </p>
                  <p style={{ margin: 0, opacity: 0.86, fontSize: 13 }}>{packCopy(pack, language).description}</p>
                  <button
                    type="button"
                    className={styles.checkoutButton}
                    style={{ marginTop: 'auto' }}
                    onClick={() => void handlePackCheckout(pack.id)}
                    disabled={packLoadingId === pack.id}
                  >
                    <span>
                      {packLoadingId === pack.id
                        ? (language === 'zh-CN' ? '正在创建支付…' : 'Creating checkout…')
                        : (language === 'zh-CN' ? '购买' : 'Buy')}
                    </span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </article>
              ))}
            </div>
            {checkoutMessage ? (
              <p className="ss-lead" role="status" style={{ marginTop: 16 }}>
                {checkoutMessage}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* 额外收入：定制项目 / 模板投稿 + 视频按量计费 */}
      <section className="ss-hero" id="custom-and-templates" aria-labelledby="custom-plan-title">
        <div className="ss-container" style={{ width: 'auto', maxWidth: 'none', boxSizing: 'border-box' }}>
          <span className="ss-kicker">{content.customPlan.label}</span>
          <h2 className="ss-title" id="custom-plan-title">{content.customPlan.title}</h2>
          <p className="ss-lead">{content.customPlan.body}</p>
          <ul style={{ margin: '20px 0', paddingLeft: 20, lineHeight: 1.8 }}>
            {content.customPlan.features.map((feature) => <li key={feature}>{feature}</li>)}
          </ul>
          <a className={styles.planCta} href={customMailto}>
            <span>{content.customPlan.cta}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
          <div style={{ marginTop: 28, borderTop: '1px solid rgba(255,255,255,0.16)', paddingTop: 20 }}>
            <h3 style={{ margin: 0, fontSize: 20 }}>{content.videoBilling.title}</h3>
            <p className="ss-lead" style={{ marginTop: 10 }}>{content.videoBilling.body}</p>
          </div>
        </div>
      </section>

    </main>
    <SubscribeFooter locale={language} />
    </>
  );
}
