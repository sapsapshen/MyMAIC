import type { UiLanguage } from '@/lib/hooks/use-ui-preferences';

export type PricingPlanId = 'teacher' | 'student';
export type PaymentMethodId = 'paypal' | 'alipay' | 'wechat';

export interface PricingPlan {
  id: PricingPlanId;
  name: string;
  audience: string;
  price: string;
  billingPeriod: string;
  description: string;
  badge: string;
  features: string[];
  cta: string;
  helper: string;
}

export interface PaymentMethod {
  id: PaymentMethodId;
  label: string;
  mark: string;
  note: string;
  detail: string;
}

interface PricingContent {
  navLabel: string;
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  heroHighlights: string[];
  planSectionLabel: string;
  planSectionTitle: string;
  comparisonTitle: string;
  comparisonBody: string;
  plans: PricingPlan[];
  paymentSectionLabel: string;
  paymentSectionTitle: string;
  paymentSectionBody: string;
  paymentMethods: PaymentMethod[];
  selectedPlanLabel: string;
  selectedMethodLabel: string;
  monthlyLabel: string;
  stepsTitle: string;
  steps: string[];
  trustStrip: Array<{ title: string; body: string }>;
}

const PRICING_CONTENT: Record<UiLanguage, PricingContent> = {
  'zh-CN': {
    navLabel: '付费',
    heroKicker: '教师与学生分层月付',
    heroTitle: '把教师增效与学生进步，拆成两条清晰的月付订阅路径。',
    heroSubtitle:
      '顶部入口统一收敛到专业付费页。教师方案聚焦备课、课堂编排与复盘；学生方案聚焦问答、诊断与个性化练习，按月结算，PayPal 直接跳转，支付宝与微信支付支持生成扫码支付。',
    heroHighlights: ['按月付费', '教师 / 学生分开购买', 'PayPal / 支付宝 / 微信支付'],
    planSectionLabel: 'Monthly plans',
    planSectionTitle: '两类身份，两套节奏，一眼就能选对。',
    comparisonTitle: '统一视觉，不打断决策',
    comparisonBody:
      '页面延续当前站点的玻璃感面板、品牌高亮与分层排版，只保留语种切换，不在付费流程中暴露主题切换，减少分心。',
    plans: [
      {
        id: 'teacher',
        name: '教师月付',
        audience: '适合老师、教研组、内容负责人',
        price: '¥199',
        billingPeriod: '/月',
        description: '围绕备课提速、课堂协作、学情复盘与教案沉淀设计。',
        badge: '专业教学控制台',
        features: ['多智能体备课与课堂脚本', '学情洞察卡与复盘建议', '课堂素材与视频生成工作流'],
        cta: '选择教师月付',
        helper: '按月续费，可随时调整团队采购节奏。',
      },
      {
        id: 'student',
        name: '学生月付',
        audience: '适合个人学习者、训练营学员',
        price: '¥49',
        billingPeriod: '/月',
        description: '聚焦即时问答、能力诊断、个性化练习与课后陪练。',
        badge: '高频陪练入口',
        features: ['Mentor Pal 连续答疑', '弱点诊断与练习建议', '课后复习路径与轻量记录'],
        cta: '选择学生月付',
        helper: '以个人账户按月订阅，适合轻量持续学习。',
      },
    ],
    paymentSectionLabel: 'Payment methods',
    paymentSectionTitle: '先选月付身份，再选最顺手的支付方式。',
    paymentSectionBody: 'PayPal 走跳转式收银台；支付宝与微信支付走扫码支付。若商户参数或公网回调域名未配置，系统会直接提示缺失项。',
    paymentMethods: [
      {
        id: 'paypal',
        label: 'PayPal',
        mark: 'PP',
        note: '适合国际卡、跨地区采购与企业财务流程。',
        detail: '当前为正式跳转式结算，适合国际用户与需要统一财务留痕的团队场景。',
      },
      {
        id: 'alipay',
        label: '支付宝',
        mark: '支',
        note: '适合国内采购与网页扫码开通月付。',
        detail: '优先生成支付宝二维码；若缺少 AppID、私钥或回调地址，会返回明确配置提示。',
      },
      {
        id: 'wechat',
        label: '微信支付',
        mark: '微',
        note: '适合移动端扫码完成订阅与续费。',
        detail: '优先生成微信原生支付二维码；若缺少商户号、证书序列号、私钥或回调地址，会返回明确配置提示。',
      },
    ],
    selectedPlanLabel: '已选方案',
    selectedMethodLabel: '当前支付方式',
    monthlyLabel: '月付模式',
    stepsTitle: '开通流程',
    steps: ['确认身份与月付方案', '选择 PayPal、支付宝或微信支付', '完成订阅后立即解锁对应工作台'],
    trustStrip: [
      { title: '月付优先', body: '无需先做年付承诺，便于教师试点与学生短周期学习。' },
      { title: '双角色隔离', body: '教师与学生看到的权益与入口完全区分，避免混淆。' },
      { title: '三语切换', body: '可在顶部直接切换中文、English、Espanol。' },
    ],
  },
  'en-US': {
    navLabel: 'Pricing',
    heroKicker: 'Separate monthly plans for teachers and students',
    heroTitle: 'Turn teaching operations and learner growth into two clear monthly subscription paths.',
    heroSubtitle:
      'The top navigation now leads into a dedicated billing page. Teacher plans focus on lesson design, classroom orchestration, and post-class review; student plans focus on tutoring, diagnosis, and guided practice with monthly billing, PayPal redirect checkout, and QR payment generation for Alipay and WeChat Pay.',
    heroHighlights: ['Monthly billing', 'Teacher and student plans', 'PayPal / Alipay / WeChat Pay'],
    planSectionLabel: 'Monthly plans',
    planSectionTitle: 'Two roles, two rhythms, one fast decision surface.',
    comparisonTitle: 'Consistent visual language, less decision friction',
    comparisonBody:
      'The page keeps the current product atmosphere with layered glass panels, brand highlights, and structured typography. Language switching stays available, while theme switching is intentionally removed from the billing flow.',
    plans: [
      {
        id: 'teacher',
        name: 'Teacher Monthly',
        audience: 'For instructors, curriculum leads, and teaching teams',
        price: '¥199',
        billingPeriod: '/mo',
        description: 'Built for faster planning, classroom coordination, learner insight review, and reusable teaching assets.',
        badge: 'Instruction control center',
        features: ['Multi-agent lesson planning and scripts', 'Learner insight cards and recap guidance', 'Media and video generation workflow'],
        cta: 'Choose teacher monthly',
        helper: 'Monthly renewal keeps pilots and team rollouts flexible.',
      },
      {
        id: 'student',
        name: 'Student Monthly',
        audience: 'For individual learners and cohort members',
        price: '¥49',
        billingPeriod: '/mo',
        description: 'Optimized for Mentor Pal guidance, weak-point diagnosis, personalized drills, and after-class support.',
        badge: 'High-frequency study lane',
        features: ['Mentor Pal guided Q&A', 'Weakness diagnosis and practice prompts', 'Review paths and lightweight learning records'],
        cta: 'Choose student monthly',
        helper: 'Personal monthly subscription for steady week-by-week learning.',
      },
    ],
    paymentSectionLabel: 'Payment methods',
    paymentSectionTitle: 'Select the monthly plan first, then use the payment rail that fits best.',
    paymentSectionBody:
      'PayPal uses a redirect checkout. Alipay and WeChat Pay generate scannable QR checkout when merchant credentials and a public callback URL are configured; otherwise the page returns an explicit setup blocker.',
    paymentMethods: [
      {
        id: 'paypal',
        label: 'PayPal',
        mark: 'PP',
        note: 'Best for international cards, cross-region procurement, and finance teams.',
        detail: 'Live redirect checkout for global users or teams that need clean finance records.',
      },
      {
        id: 'alipay',
        label: 'Alipay',
        mark: 'A',
        note: 'Fast for domestic procurement and QR payment from web.',
        detail: 'Generates an Alipay QR code when AppID, private key, and callback URL are available.',
      },
      {
        id: 'wechat',
        label: 'WeChat Pay',
        mark: 'W',
        note: 'Designed for mobile-first QR subscription and renewal moments.',
        detail: 'Generates a native WeChat Pay QR code when merchant credentials, serial number, private key, and callback URL are available.',
      },
    ],
    selectedPlanLabel: 'Selected plan',
    selectedMethodLabel: 'Current payment rail',
    monthlyLabel: 'Monthly model',
    stepsTitle: 'Activation flow',
    steps: ['Confirm role and monthly plan', 'Choose PayPal, Alipay, or WeChat Pay', 'Unlock the matching workspace immediately after activation'],
    trustStrip: [
      { title: 'Monthly first', body: 'No annual commitment required for pilots, semesters, or short learning cycles.' },
      { title: 'Role separation', body: 'Teacher and student benefits stay clearly separated at every step.' },
      { title: 'Language ready', body: 'Switch between Chinese, English, and Spanish from the top bar.' },
    ],
  },
  'es-ES': {
    navLabel: 'Planes',
    heroKicker: 'Mensualidades separadas para docentes y estudiantes',
    heroTitle: 'Convierte la operacion docente y el progreso del alumno en dos rutas claras de suscripcion mensual.',
    heroSubtitle:
      'La entrada superior lleva ahora a una pagina profesional de pago. El plan docente se centra en preparacion, orquestacion de clase y revision; el plan de estudiante se centra en tutoria, diagnostico y practica guiada con cobro mensual, checkout redirigido con PayPal y generacion de QR para Alipay y WeChat Pay.',
    heroHighlights: ['Pago mensual', 'Planes separados por rol', 'PayPal / Alipay / WeChat Pay'],
    planSectionLabel: 'Planes mensuales',
    planSectionTitle: 'Dos perfiles, dos ritmos, una decision mucho mas clara.',
    comparisonTitle: 'Lenguaje visual consistente, menos friccion',
    comparisonBody:
      'La pagina conserva el ambiente actual del producto con paneles en capas, acentos de marca y tipografia jerarquica. El cambio de idioma sigue disponible y el cambio de tema se elimina dentro del flujo de pago.',
    plans: [
      {
        id: 'teacher',
        name: 'Mensual Docente',
        audience: 'Para profesorado, coordinacion academica y equipos docentes',
        price: '¥199',
        billingPeriod: '/mes',
        description: 'Pensado para acelerar la planificacion, coordinar la clase y consolidar aprendizajes reutilizables.',
        badge: 'Centro de control docente',
        features: ['Planificacion y guiones con multiagentes', 'Tarjetas de insight del alumno y recap', 'Flujo de generacion de materiales y video'],
        cta: 'Elegir mensual docente',
        helper: 'La renovacion mensual facilita pilotos y despliegues progresivos.',
      },
      {
        id: 'student',
        name: 'Mensual Estudiante',
        audience: 'Para aprendizaje individual y cohorts de entrenamiento',
        price: '¥49',
        billingPeriod: '/mes',
        description: 'Orientado a acompanamiento con Mentor Pal, diagnostico de debilidades y practica personalizada.',
        badge: 'Ruta de estudio frecuente',
        features: ['Preguntas guiadas con Mentor Pal', 'Diagnostico de debilidades y ejercicios', 'Rutas de repaso y registro ligero'],
        cta: 'Elegir mensual estudiante',
        helper: 'Suscripcion personal mensual para avanzar con constancia.',
      },
    ],
    paymentSectionLabel: 'Metodos de pago',
    paymentSectionTitle: 'Primero elige el plan mensual y luego el canal de pago mas comodo.',
    paymentSectionBody:
      'PayPal usa checkout con redireccion. Alipay y WeChat Pay generan QR escaneable cuando existen credenciales de comercio y una URL publica de callback; si falta algo, la interfaz muestra el bloqueo exacto.',
    paymentMethods: [
      {
        id: 'paypal',
        label: 'PayPal',
        mark: 'PP',
        note: 'Ideal para tarjetas internacionales, compras entre regiones y equipos financieros.',
        detail: 'Checkout redirigido listo para usuarios globales o procesos con trazabilidad contable.',
      },
      {
        id: 'alipay',
        label: 'Alipay',
        mark: 'A',
        note: 'Rapido para compras nacionales y QR desde web.',
        detail: 'Genera QR de Alipay cuando existen AppID, clave privada y URL de callback.',
      },
      {
        id: 'wechat',
        label: 'WeChat Pay',
        mark: 'W',
        note: 'Pensado para renovaciones y suscripciones por QR desde movil.',
        detail: 'Genera QR nativo de WeChat Pay cuando existen credenciales de comercio, serial, clave privada y callback.',
      },
    ],
    selectedPlanLabel: 'Plan seleccionado',
    selectedMethodLabel: 'Canal de pago actual',
    monthlyLabel: 'Modalidad mensual',
    stepsTitle: 'Flujo de activacion',
    steps: ['Confirma el rol y el plan mensual', 'Elige PayPal, Alipay o WeChat Pay', 'Activa de inmediato el espacio correspondiente tras la suscripcion'],
    trustStrip: [
      { title: 'Mensual primero', body: 'Sin compromiso anual para pilotos, semestres o ciclos cortos.' },
      { title: 'Roles separados', body: 'Los beneficios de docente y estudiante se distinguen claramente.' },
      { title: 'Cambio de idioma', body: 'Puedes alternar entre 中文, English y Espanol desde arriba.' },
    ],
  },
};

export function getPricingContent(language: UiLanguage): PricingContent {
  return PRICING_CONTENT[language] ?? PRICING_CONTENT['en-US'];
}