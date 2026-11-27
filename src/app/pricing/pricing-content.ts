import type { UiLanguage } from '@/lib/hooks/use-ui-preferences';

export type PricingPlanId = 'teacher-lite' | 'teacher' | 'student';
export type PaymentMethodId = 'paypal' | 'alipay' | 'wechat';

export interface PricingPlan {
  id: PricingPlanId;
  /** 对应 billing_plans.code，用于同角色多档套餐的精确下单。 */
  planCode: string;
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
  studentMinorNote: string;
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
  invoice: {
    label: string;
    hint: string;
    orderLabel: string;
    noPaidOrder: string;
    titleTypeLabel: string;
    personalTitle: string;
    companyTitle: string;
    buyerTitleLabel: string;
    taxIdLabel: string;
    emailLabel: string;
    remarkLabel: string;
    optional: string;
    submit: string;
    submitting: string;
    success: string;
    failed: string;
  };
  schoolPlan: {
    name: string;
    audience: string;
    price: string;
    badge: string;
    features: string[];
    cta: string;
    note: string;
    mailSubject: string;
    mailBody: string;
  };
  customPlan: {
    label: string;
    title: string;
    body: string;
    features: string[];
    cta: string;
    mailSubject: string;
    mailBody: string;
  };
  videoBilling: {
    title: string;
    body: string;
  };
}

const PRICING_CONTENT: Record<UiLanguage, PricingContent> = {
  'zh-CN': {
    navLabel: '付费',
    heroKicker: '教师轻量版 / 完整版与学生月付',
    heroTitle: '把教师增效与学生进步，拆成一目了然的月付订阅路径。',
    heroSubtitle:
      '教师 ¥99/月为非定制轻量版，¥199/月含定制支持；学生 ¥49/月。单节课与额度包可按需购买，学校与培训机构按教师席位年费 + 实施培训费询价。PayPal 直接跳转，支付宝与微信支付支持扫码支付。',
    heroHighlights: ['按月付费', '教师两档 / 学生分开购买', 'PayPal / 支付宝 / 微信支付'],
    planSectionLabel: 'Monthly plans',
    planSectionTitle: '教师两档、学生一档，一眼就能选对。',
    comparisonTitle: '统一视觉，不打断决策',
    comparisonBody:
      '页面延续当前站点的玻璃感面板、品牌高亮与分层排版，只保留语种切换，不在付费流程中暴露主题切换，减少分心。',
    plans: [
      {
        id: 'teacher-lite',
        planCode: 'teacher-lite-monthly',
        name: '教师轻量版',
        audience: '适合已认证教师、个人备课与小班教学',
        price: '¥99',
        billingPeriod: '/月',
        description: '非定制标准版：备课、课堂脚本、辅导与复盘，不含定制与实施支持。',
        badge: '认证教师自助',
        features: ['多智能体备课与课堂脚本', '学情洞察卡与复盘建议', '标准素材与视频工作流'],
        cta: '选择教师轻量版',
        helper: '按月续费，不附加定制服务；需要定制支持请选择 ¥199 完整版。',
      },
      {
        id: 'teacher',
        planCode: 'teacher-monthly',
        name: '教师完整版',
        audience: '适合需要定制支持、教研协作与采购留痕的团队',
        price: '¥199',
        billingPeriod: '/月',
        description: '在轻量版基础上包含定制支持、课堂协作与教案沉淀。',
        badge: '含定制支持',
        features: ['轻量版全部能力', '定制场景与脚本调整支持', '课堂协作、复盘与教案沉淀'],
        cta: '选择教师完整版',
        helper: '按月续费，可随时调整团队采购节奏。',
      },
      {
        id: 'student',
        planCode: 'student-monthly',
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
    studentMinorNote: '学生方案面向个人学习者；未成年人请在监护人同意与陪同下使用，勿在对话中提交个人敏感信息。',
    paymentSectionLabel: 'Payment methods',
    paymentSectionTitle: '先选月付身份，再选最顺手的支付方式。',
    paymentSectionBody: 'PayPal 走跳转式收银台；支付宝与微信支付走扫码支付。若商户参数或公网回调域名未配置，系统会直接提示缺失项。',
    paymentMethods: [
      {
        id: 'alipay',
        label: '支付宝',
        mark: '支',
        note: '国内采购首选，网页扫码即可开通月付。',
        detail: '生成支付宝二维码，支付回调确认后权益自动开通；若缺少 AppID、私钥或回调地址，会返回明确配置提示。',
      },
      {
        id: 'wechat',
        label: '微信支付',
        mark: '微',
        note: '移动端扫码完成订阅与续费。',
        detail: '生成微信原生支付二维码，支付回调确认后权益自动开通；若缺少商户号、证书序列号、私钥或回调地址，会返回明确配置提示。',
      },
      {
        id: 'paypal',
        label: 'PayPal',
        mark: 'PP',
        note: '适合国际卡、跨地区采购与企业财务流程。',
        detail: '正式跳转式结算，适合国际用户与需要统一财务留痕的团队场景。',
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
    invoice: {
      label: '申请开票（数电票）',
      hint: '关联一笔已支付订单，开具数电票（全面数字化电子发票）。开票后发送到你的邮箱。',
      orderLabel: '关联订单',
      noPaidOrder: '还没有可开票的已支付订单——完成一次订阅后再回来申请。',
      titleTypeLabel: '抬头类型',
      personalTitle: '个人',
      companyTitle: '企业 / 单位',
      buyerTitleLabel: '抬头名称',
      taxIdLabel: '税号（统一社会信用代码）',
      emailLabel: '接收邮箱',
      remarkLabel: '备注',
      optional: '选填',
      submit: '提交开票申请',
      submitting: '正在提交…',
      success: '开票申请已登记，我们会在开票后发送到你的邮箱。',
      failed: '开票申请提交失败，请稍后再试或联系支持。',
    },
    schoolPlan: {
      name: '学校与团队',
      audience: '适合学校、教研组、培训机构与政府采购',
      price: '席位年费 + 实施培训费',
      badge: '校级采购',
      features: ['按教师席位年费开通，含管理员控制台', '实施与培训服务单独报价', '对公转账、合同与采购流程支持', '数电票开票与财务留痕'],
      cta: '邮件询价',
      note: '邮件请写明学校 / 机构名称、教师席位数量、期望开通时间与培训需求，我们会回复席位年费与实施培训费报价及合同样本。',
      mailSubject: 'MyMAIC 学校与培训机构席位询价',
      mailBody: '学校/机构名称：\n教师席位数量：\n期望开通时间：\n实施与培训需求：\n其他要求：',
    },
    customPlan: {
      label: 'Additional services',
      title: '定制项目 / 模板投稿',
      body: '需要学科定制、私有模板或把你的课堂模板上架到模板市场？通过邮件告诉我们场景与交付范围，我们按项目单独报价。',
      features: ['定制项目：学科场景、脚本与私有化素材', '模板投稿：投稿课堂模板并按采用情况结算', '视频渲染按量计费：复用现有额度包，不另设新币种'],
      cta: '邮件沟通定制 / 投稿',
      mailSubject: 'MyMAIC 定制项目 / 模板投稿咨询',
      mailBody: '需求类型（定制项目 / 模板投稿）：\n学科与场景：\n模板或交付范围：\n期望时间：\n联系方式：',
    },
    videoBilling: {
      title: '视频渲染按量计费',
      body: '视频渲染使用与课堂生成相同的额度包：¥19.9 / 1 节、¥79 / 12 节、¥199 / 20 节，按实际消耗扣减，不单独售卖视频币。',
    },
  },
  'en-US': {
    navLabel: 'Pricing',
    heroKicker: 'Teacher Lite, Teacher Pro, and student monthly plans',
    heroTitle: 'Turn teaching operations and learner growth into clear monthly subscription paths.',
    heroSubtitle:
      'Teacher Lite is ¥99/mo without customization, Teacher Pro is ¥199/mo with custom support, and Student is ¥49/mo. Single lessons and credit packs are available on demand; schools and training providers are quoted by annual teacher seat fee plus implementation training. PayPal redirect, Alipay and WeChat QR checkout are supported.',
    heroHighlights: ['Monthly billing', 'Teacher and student plans', 'PayPal / Alipay / WeChat Pay'],
    planSectionLabel: 'Monthly plans',
    planSectionTitle: 'Two teacher tiers, one student tier, one fast decision surface.',
    comparisonTitle: 'Consistent visual language, less decision friction',
    comparisonBody:
      'The page keeps the current product atmosphere with layered glass panels, brand highlights, and structured typography. Language switching stays available, while theme switching is intentionally removed from the billing flow.',
    plans: [
      {
        id: 'teacher-lite',
        planCode: 'teacher-lite-monthly',
        name: 'Teacher Lite',
        audience: 'For certified teachers, solo planning, and small classes',
        price: '¥99',
        billingPeriod: '/mo',
        description: 'Standard non-customized plan: planning, scripts, tutoring, and review. Custom and implementation support are not included.',
        badge: 'Self-serve for certified teachers',
        features: ['Multi-agent lesson planning and scripts', 'Learner insight cards and recap guidance', 'Standard media and video workflow'],
        cta: 'Choose Teacher Lite',
        helper: 'Monthly renewal without custom services. Choose Teacher Pro if you need custom support.',
      },
      {
        id: 'teacher',
        planCode: 'teacher-monthly',
        name: 'Teacher Pro',
        audience: 'For teams needing custom support and procurement records',
        price: '¥199',
        billingPeriod: '/mo',
        description: 'Everything in Lite, plus custom support, classroom coordination, and reusable teaching assets.',
        badge: 'Custom support included',
        features: ['Everything in Teacher Lite', 'Custom scenarios and script adjustments', 'Classroom coordination, review, and lesson assets'],
        cta: 'Choose Teacher Pro',
        helper: 'Monthly renewal keeps pilots and team rollouts flexible.',
      },
      {
        id: 'student',
        planCode: 'student-monthly',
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
    studentMinorNote: 'The student plan is for individual learners. Minors should use it with guardian consent and supervision, and should not share sensitive personal information in chat.',
    paymentSectionLabel: 'Payment methods',
    paymentSectionTitle: 'Select the monthly plan first, then use the payment rail that fits best.',
    paymentSectionBody:
      'PayPal uses a redirect checkout. Alipay and WeChat Pay generate scannable QR checkout when merchant credentials and a public callback URL are configured; otherwise the page returns an explicit setup blocker.',
    paymentMethods: [
      {
        id: 'alipay',
        label: 'Alipay',
        mark: 'A',
        note: 'Fast for domestic procurement and QR payment from web.',
        detail: 'Generates an Alipay QR code; entitlements activate automatically once the callback confirms. Returns an explicit setup blocker if AppID, private key, or callback URL are missing.',
      },
      {
        id: 'wechat',
        label: 'WeChat Pay',
        mark: 'W',
        note: 'Designed for mobile-first QR subscription and renewal moments.',
        detail: 'Generates a native WeChat Pay QR code; entitlements activate automatically once the callback confirms. Returns an explicit setup blocker if merchant credentials, serial, private key, or callback URL are missing.',
      },
      {
        id: 'paypal',
        label: 'PayPal',
        mark: 'PP',
        note: 'Best for international cards, cross-region procurement, and finance teams.',
        detail: 'Live redirect checkout for global users or teams that need clean finance records.',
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
    invoice: {
      label: 'Request an e-invoice (China digital invoice)',
      hint: 'Attach a paid order and request a digital e-invoice. It will be emailed to you once issued.',
      orderLabel: 'Order',
      noPaidOrder: 'No paid order to invoice yet — subscribe once and come back.',
      titleTypeLabel: 'Title type',
      personalTitle: 'Personal',
      companyTitle: 'Company / institution',
      buyerTitleLabel: 'Buyer title',
      taxIdLabel: 'Tax ID (unified social credit code)',
      emailLabel: 'Delivery email',
      remarkLabel: 'Remark',
      optional: 'optional',
      submit: 'Submit invoice request',
      submitting: 'Submitting...',
      success: 'Invoice request recorded. We will email it once issued.',
      failed: 'The invoice request failed. Try again later or contact support.',
    },
    schoolPlan: {
      name: 'Schools and teams',
      audience: 'For schools, curriculum groups, training providers, and procurement',
      price: 'Annual seat fee + training fee',
      badge: 'Institutional',
      features: ['Annual per-teacher-seat billing with an admin console', 'Implementation and training quoted separately', 'Contract, procurement, and bank transfer support', 'China digital e-invoicing and finance records'],
      cta: 'Email for a quote',
      note: 'Include the school name, number of teacher seats, expected start date, and training needs. We will reply with the annual seat fee, implementation/training quote, and a contract sample.',
      mailSubject: 'MyMAIC school and training provider seat quote',
      mailBody: 'School / institution:\nNumber of teacher seats:\nExpected start date:\nImplementation and training needs:\nOther requirements:',
    },
    customPlan: {
      label: 'Additional services',
      title: 'Custom projects / template submissions',
      body: 'Need subject-specific customization, private templates, or want your classroom template listed in the template marketplace? Email us the scenario and delivery scope for a project quote.',
      features: ['Custom projects: subject scenarios, scripts, and private assets', 'Template submissions: publish classroom templates and earn per adoption', 'Video rendering is usage-based via existing credit packs, no separate video currency'],
      cta: 'Email about custom work / templates',
      mailSubject: 'MyMAIC custom project / template submission inquiry',
      mailBody: 'Request type (custom project / template submission):\nSubject and scenario:\nTemplate or delivery scope:\nExpected timeline:\nContact details:',
    },
    videoBilling: {
      title: 'Usage-based video rendering',
      body: 'Video rendering uses the same credit packs as classroom generation: ¥19.9 / 1 lesson, ¥79 / 12 lessons, ¥199 / 20 lessons. Credits are consumed per use; there is no separate video currency.',
    },
  },
  'es-ES': {
    navLabel: 'Planes',
    heroKicker: 'Docente Ligero, Docente Pro y mensualidad de estudiante',
    heroTitle: 'Convierte la operacion docente y el progreso del alumno en rutas claras de suscripcion mensual.',
    heroSubtitle:
      'Docente Ligero cuesta ¥99/mes sin personalizacion; Docente Pro ¥199/mes con soporte a medida; Estudiante ¥49/mes. Las clases sueltas y los paquetes de creditos se compran bajo demanda. Escuelas y centros se presupuestan con cuota anual por puesto docente mas formacion. PayPal por redireccion y QR de Alipay / WeChat Pay.',
    heroHighlights: ['Pago mensual', 'Planes separados por rol', 'PayPal / Alipay / WeChat Pay'],
    planSectionLabel: 'Planes mensuales',
    planSectionTitle: 'Dos planes docentes, uno de estudiante, una decision mas clara.',
    comparisonTitle: 'Lenguaje visual consistente, menos friccion',
    comparisonBody:
      'La pagina conserva el ambiente actual del producto con paneles en capas, acentos de marca y tipografia jerarquica. El cambio de idioma sigue disponible y el cambio de tema se elimina dentro del flujo de pago.',
    plans: [
      {
        id: 'teacher-lite',
        planCode: 'teacher-lite-monthly',
        name: 'Docente Ligero',
        audience: 'Para docentes certificados, preparacion individual y clases pequenas',
        price: '¥99',
        billingPeriod: '/mes',
        description: 'Plan estandar sin personalizacion: preparacion, guiones, tutoria y revision. No incluye soporte a medida ni implantacion.',
        badge: 'Autoservicio para docentes certificados',
        features: ['Planificacion y guiones con multiagentes', 'Tarjetas de insight del alumno y recap', 'Flujo estandar de materiales y video'],
        cta: 'Elegir Docente Ligero',
        helper: 'Renovacion mensual sin servicios a medida. Elige Docente Pro si necesitas soporte personalizado.',
      },
      {
        id: 'teacher',
        planCode: 'teacher-monthly',
        name: 'Docente Pro',
        audience: 'Para equipos que necesitan soporte a medida y trazabilidad de compra',
        price: '¥199',
        billingPeriod: '/mes',
        description: 'Incluye todo lo del plan Ligero mas soporte personalizado, coordinacion de clase y materiales reutilizables.',
        badge: 'Soporte a medida incluido',
        features: ['Todo lo de Docente Ligero', 'Escenarios y guiones personalizados', 'Coordinacion, revision y materiales de clase'],
        cta: 'Elegir Docente Pro',
        helper: 'La renovacion mensual facilita pilotos y despliegues progresivos.',
      },
      {
        id: 'student',
        planCode: 'student-monthly',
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
    studentMinorNote: 'El plan de estudiante es para aprendizaje individual. Los menores deben usarlo con consentimiento y supervision de un tutor, y no compartir informacion personal sensible en el chat.',
    paymentSectionLabel: 'Metodos de pago',
    paymentSectionTitle: 'Primero elige el plan mensual y luego el canal de pago mas comodo.',
    paymentSectionBody:
      'PayPal usa checkout con redireccion. Alipay y WeChat Pay generan QR escaneable cuando existen credenciales de comercio y una URL publica de callback; si falta algo, la interfaz muestra el bloqueo exacto.',
    paymentMethods: [
      {
        id: 'alipay',
        label: 'Alipay',
        mark: 'A',
        note: 'Rapido para compras nacionales y QR desde web.',
        detail: 'Genera QR de Alipay; los permisos se activan automaticamente cuando el callback confirma. Muestra el bloqueo exacto si faltan AppID, clave privada o URL de callback.',
      },
      {
        id: 'wechat',
        label: 'WeChat Pay',
        mark: 'W',
        note: 'Pensado para renovaciones y suscripciones por QR desde movil.',
        detail: 'Genera QR nativo de WeChat Pay; los permisos se activan automaticamente cuando el callback confirma. Muestra el bloqueo exacto si faltan credenciales, serial, clave privada o callback.',
      },
      {
        id: 'paypal',
        label: 'PayPal',
        mark: 'PP',
        note: 'Ideal para tarjetas internacionales, compras entre regiones y equipos financieros.',
        detail: 'Checkout redirigido listo para usuarios globales o procesos con trazabilidad contable.',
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
    invoice: {
      label: 'Solicitar factura electronica (China)',
      hint: 'Vincula un pedido pagado y solicita la factura electronica digital. Se enviara a tu correo al emitirse.',
      orderLabel: 'Pedido',
      noPaidOrder: 'Todavia no hay un pedido pagado para facturar — suscribete una vez y vuelve.',
      titleTypeLabel: 'Tipo de titulo',
      personalTitle: 'Personal',
      companyTitle: 'Empresa / institucion',
      buyerTitleLabel: 'Titulo del comprador',
      taxIdLabel: 'NIF (codigo unico de credito social)',
      emailLabel: 'Correo de entrega',
      remarkLabel: 'Nota',
      optional: 'opcional',
      submit: 'Enviar solicitud',
      submitting: 'Enviando...',
      success: 'Solicitud registrada. Te la enviaremos por correo al emitirse.',
      failed: 'La solicitud fallo. Intentalo de nuevo o contacta soporte.',
    },
    schoolPlan: {
      name: 'Escuelas y equipos',
      audience: 'Para escuelas, coordinaciones academicas, centros de formacion y compras institucionales',
      price: 'Cuota anual por puesto + formacion',
      badge: 'Institucional',
      features: ['Cuota anual por puesto docente y consola de administracion', 'Implementacion y formacion presupuestadas aparte', 'Contrato, proceso de compra y transferencia bancaria', 'Factura electronica digital y trazabilidad'],
      cta: 'Pedir presupuesto por correo',
      note: 'Indica el nombre de la institucion, el numero de puestos docentes, la fecha de inicio y las necesidades de formacion; responderemos con la cuota anual, el presupuesto de implantacion y un modelo de contrato.',
      mailSubject: 'MyMAIC - presupuesto de puestos para escuelas y centros de formacion',
      mailBody: 'Institucion:\nNumero de puestos docentes:\nFecha prevista de inicio:\nNecesidades de implantacion y formacion:\nOtros requisitos:',
    },
    customPlan: {
      label: 'Servicios adicionales',
      title: 'Proyectos a medida / envio de plantillas',
      body: 'Necesitas personalizacion por materia, plantillas privadas o publicar tu plantilla de aula en el mercado de plantillas? Escribenos el escenario y el alcance para presupuestar el proyecto.',
      features: ['Proyectos a medida: escenarios, guiones y materiales privados', 'Envio de plantillas: publica plantillas de aula y recibe ingresos segun adopcion', 'Render de video por uso con los paquetes de creditos existentes, sin moneda propia'],
      cta: 'Consultar proyecto / plantilla por correo',
      mailSubject: 'MyMAIC - consulta de proyecto a medida / plantilla',
      mailBody: 'Tipo de solicitud (proyecto / plantilla):\nMateria y escenario:\nPlantilla o alcance de entrega:\nPlazo previsto:\nDatos de contacto:',
    },
    videoBilling: {
      title: 'Render de video por uso',
      body: 'El render de video usa los mismos paquetes de creditos que la generacion de aulas: ¥19.9 / 1 clase, ¥79 / 12 clases, ¥199 / 20 clases. Se consumen creditos segun uso, sin una moneda de video separada.',
    },
  },
};

export function getPricingContent(language: UiLanguage): PricingContent {
  return PRICING_CONTENT[language] ?? PRICING_CONTENT['en-US'];
}