/**
 * 隐私政策 / 服务协议三语文案。页面渲染在 components/legal-page.tsx。
 *
 * 条款必须与实现一致：
 *   * 订阅是**单月订单**，到期不自动扣款，需要用户回来手动续；
 *   * 支付全部由 PayPal / 支付宝 / 微信支付三家持牌机构完成，本站不留存卡号；
 *   * 输出内容为 AI 生成，平台显式标识并要求教师审核后使用。
 */

import { SUPPORT_EMAIL } from '@/lib/site';

export interface LegalSection {
  heading: string;
  body: string[];
}

export interface LegalDoc {
  kicker: string;
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
  contact: string;
}

const CONTACT_ZH = `本页未尽事宜，请联系 ${SUPPORT_EMAIL}。`;

const PRIVACY_ZH: LegalDoc = {
  kicker: 'Legal',
  title: '隐私政策',
  updated: '最近更新：2026 年 11 月',
  intro:
    'MyMAIC 是面向教师的 AI 课堂生成平台。本页说明我们收集哪些信息、如何使用，以及你的数据边界。我们只收集让账号与订阅运转所必需的数据，不出售任何用户数据。',
  sections: [
    {
      heading: '我们收集的信息',
      body: [
        '账号信息：注册邮箱与显示名，用于登录与账单归属。',
        '会话凭据：登录后写入的会话 Cookie（mymaic_session），用于保持登录状态；关闭浏览器后凭据仍有效，可随时退出登录使其失效。',
        '课堂内容：你输入的备课需求、生成的课程与教学素材，仅用于向你本人提供生成与回放功能。',
        '支付订单：订单号、金额、支付渠道与支付状态。支付过程由 PayPal、支付宝、微信支付三家持牌机构完成，我们**不收集、不存储任何银行卡号**。',
        '运行日志：系统级的技术日志（错误、性能），不包含你的课堂正文内容。',
      ],
    },
    {
      heading: '我们如何使用信息',
      body: [
        '提供并维护账号、订阅与已购买功能的访问权限；',
        '处理支付结果核对、权益开通与开票申请；',
        '排查故障、保障服务安全（例如拦截异常请求）。',
      ],
    },
    {
      heading: '我们不做什么',
      body: [
        '不出售、不出租、不与数据经纪商共享你的任何个人信息；',
        '不将你的课堂内容用于训练对外提供的模型；',
        '不向第三方广告网络投放跟踪器。',
      ],
    },
    {
      heading: '第三方服务',
      body: [
        '支付：PayPal（跨境卡）、支付宝、微信支付。这些机构按其自身隐私政策处理支付数据；',
        '模型推理：课堂文本生成调用大模型服务接口，传输内容仅为完成你请求的生成任务。',
      ],
    },
    {
      heading: '数据留存与删除',
      body: [
        '账号与课堂数据在你使用期间持续保存；',
        '你可以申请注销账号并删除全部课堂与订单关联数据，我们会受理并在合理期限内完成；',
        '法定需要留存的财务记录（订单、发票申请）按法定期限保留。',
      ],
    },
    {
      heading: '未成年人',
      body: [
        '本平台面向教师与教育机构，注册与付费主体应为成年人。学生账号应由教师或监护人创建与监督。',
      ],
    },
  ],
  contact: CONTACT_ZH,
};

const TERMS_ZH: LegalDoc = {
  kicker: 'Legal',
  title: '服务协议',
  updated: '最近更新：2026 年 11 月',
  intro:
    '使用 MyMAIC 即表示你同意本协议。请特别注意「AI 生成内容」与「订阅与计费」两节：它们界定了输出内容的使用边界与扣款方式。',
  sections: [
    {
      heading: '服务内容',
      body: [
        'MyMAIC 提供多智能体备课、课堂场景生成、讲义与视频导出、学习陪伴等 AI 辅助教学功能，按你所订阅的方案提供。',
      ],
    },
    {
      heading: 'AI 生成内容',
      body: [
        '本平台产出的讲义、课件、语音与视频均为**人工智能生成内容**。导出文件与页面均带有显式标识。',
        '生成内容可能存在事实错误、遗漏或偏差。面向学生使用前，**教师应当审核并修改全部内容**；平台不对未经审核直接使用造成的后果承担责任。',
        '生成内容供你的教学场景使用，不得用于制造虚假信息或违反法律法规的用途。',
      ],
    },
    {
      heading: '订阅与计费',
      body: [
        '各方案按**自然月**计费：支付成功即时开通，有效期至当期期末；到期后**不会自动扣款**，需要你回来手动续订。',
        '支持支付宝、微信支付（扫码）与 PayPal（跳转）。价格以下单页展示为准。',
        '权益由支付回调自动开通；若支付已完成但权益未生效，可在定价页点击「刷新账号权限」，仍异常时联系支持处理。',
      ],
    },
    {
      heading: '退款',
      body: [
        '数字内容订阅一经开通即完成交付，原则上不支持无理由退款；',
        '重复扣款、未开通成功或明显技术故障导致的订单，联系支持核实后原路退款。',
      ],
    },
    {
      heading: '知识产权',
      body: [
        '你输入的备课需求与资料的知识产权归你或原作者；',
        '你生成的课堂内容授权你在自己的教学活动中自由使用；',
        'MyMAIC 平台本身的代码、界面与商标归平台所有。',
      ],
    },
    {
      heading: '账号与终止',
      body: [
        '你需要对账号下的活动负责，不得共享账号给机构外部人员批量使用；',
        '违反本协议（包括滥用生成能力、攻击平台）可能导致账号终止，未到期权益不退还。',
      ],
    },
    {
      heading: '条款变更',
      body: [
        '重大变更会在站内公告并更新本页日期；继续使用即视为接受更新后的条款。',
      ],
    },
  ],
  contact: CONTACT_ZH,
};

const CONTACT_EN = `For anything not covered here, contact ${SUPPORT_EMAIL}.`;

const PRIVACY_EN: LegalDoc = {
  kicker: 'Legal',
  title: 'Privacy Policy',
  updated: 'Last updated: November 2026',
  intro:
    'MyMAIC is an AI classroom generation platform for teachers. This page explains what we collect, how we use it, and where the boundaries are. We only collect what is necessary to run accounts and subscriptions, and we never sell user data.',
  sections: [
    {
      heading: 'What we collect',
      body: [
        'Account data: your email and display name, used for sign-in and billing attribution.',
        'Session credential: the mymaic_session cookie that keeps you signed in; signing out invalidates it.',
        'Classroom content: the lesson requirements you enter and the generated materials, used only to serve generation and playback to you.',
        'Payment orders: order id, amount, provider, and status. Payments are processed by PayPal, Alipay, and WeChat Pay; we never collect or store card numbers.',
        'Operational logs: technical logs (errors, performance) that do not include your classroom content.',
      ],
    },
    {
      heading: 'How we use it',
      body: [
        'Provide and maintain accounts, subscriptions, and access to purchased features;',
        'Reconcile payments, activate entitlements, and handle invoice requests;',
        'Debug failures and keep the service secure.',
      ],
    },
    {
      heading: 'What we do not do',
      body: [
        'We do not sell, rent, or share your personal information with data brokers;',
        'We do not train externally offered models on your classroom content;',
        'We do not run third-party ad trackers.',
      ],
    },
    {
      heading: 'Third parties',
      body: [
        'Payments: PayPal, Alipay, WeChat Pay — each processes payment data under its own privacy policy;',
        'Model inference: classroom text generation calls LLM APIs; transmitted content is limited to completing your requested generation.',
      ],
    },
    {
      heading: 'Retention and deletion',
      body: [
        'Account and classroom data persist while you use the service;',
        'You may request account deletion and removal of all classroom and order-linked data;',
        'Financial records (orders, invoice requests) are retained for the statutory period.',
      ],
    },
    {
      heading: 'Minors',
      body: [
        'The platform is built for teachers and institutions; registration and payment are for adults. Student accounts should be created and supervised by teachers or guardians.',
      ],
    },
  ],
  contact: CONTACT_EN,
};

const TERMS_EN: LegalDoc = {
  kicker: 'Legal',
  title: 'Terms of Service',
  updated: 'Last updated: November 2026',
  intro:
    'By using MyMAIC you agree to these terms. Pay particular attention to "AI-generated content" and "Subscription and billing": they define the boundaries of output usage and how charges work.',
  sections: [
    {
      heading: 'The service',
      body: [
        'MyMAIC provides multi-agent lesson preparation, classroom scene generation, handout and video export, and learning companion features, according to your subscribed plan.',
      ],
    },
    {
      heading: 'AI-generated content',
      body: [
        'Handouts, slides, voice, and videos produced here are **AI-generated content** and carry explicit labels in exports and on pages.',
        'Generated content may contain factual errors or omissions. **Teachers must review and edit all content before classroom use**; the platform is not liable for consequences of unreviewed use.',
        'Generated content is for your teaching scenarios; it must not be used to create disinformation or unlawful material.',
      ],
    },
    {
      heading: 'Subscription and billing',
      body: [
        'Plans are billed per calendar month: access opens on successful payment and runs to the end of the period. There is **no automatic renewal charge**; you return to renew manually.',
        'Supported rails: Alipay and WeChat Pay (QR) and PayPal (redirect). Prices are as shown at checkout.',
        'Entitlements are activated automatically by payment callbacks; if a paid order has not activated, use "Refresh account access" on the pricing page or contact support.',
      ],
    },
    {
      heading: 'Refunds',
      body: [
        'Digital subscriptions are delivered on activation; no-questions-asked refunds are not offered;',
        'Duplicate charges, failed activations, or clear technical faults will be refunded to the original method after verification.',
      ],
    },
    {
      heading: 'Intellectual property',
      body: [
        'You keep rights to the lesson requirements and materials you enter;',
        'Generated classroom content is licensed to you for your own teaching activities;',
        'The MyMAIC platform code, interface, and trademarks remain the property of the platform.',
      ],
    },
    {
      heading: 'Accounts and termination',
      body: [
        'You are responsible for activity under your account; sharing an account for bulk use outside your institution is not allowed;',
        'Violations (including abuse of generation or attacks on the platform) may lead to termination without refund of the remaining period.',
      ],
    },
    {
      heading: 'Changes',
      body: [
        'Material changes will be announced in-product with an updated date on this page; continued use constitutes acceptance.',
      ],
    },
  ],
  contact: CONTACT_EN,
};

const CONTACT_ES = `Para cualquier tema no cubierto aqui, contacta con ${SUPPORT_EMAIL}.`;

const PRIVACY_ES: LegalDoc = {
  kicker: 'Legal',
  title: 'Politica de privacidad',
  updated: 'Ultima actualizacion: noviembre de 2026',
  intro:
    'MyMAIC es una plataforma de generacion de clases con IA para docentes. Esta pagina explica que recopilamos, como lo usamos y donde estan los limites. Solo recopilamos lo necesario para cuentas y suscripciones, y nunca vendemos datos.',
  sections: [
    {
      heading: 'Que recopilamos',
      body: [
        'Datos de cuenta: correo y nombre visible, para inicio de sesion y facturacion.',
        'Credencial de sesion: la cookie mymaic_session; al cerrar sesion queda invalidada.',
        'Contenido de aula: los requisitos que introduces y los materiales generados, usados solo para servirte generacion y reproduccion.',
        'Pagos: id de orden, importe, canal y estado. Los pagos los procesan PayPal, Alipay y WeChat Pay; nunca almacenamos numeros de tarjeta.',
        'Registros tecnicos: errores y rendimiento, sin contenido de tus clases.',
      ],
    },
    {
      heading: 'Como lo usamos',
      body: [
        'Mantener cuentas, suscripciones y acceso a las funciones compradas;',
        'Conciliar pagos, activar permisos y gestionar solicitudes de factura;',
        'Depurar fallos y mantener la seguridad del servicio.',
      ],
    },
    {
      heading: 'Lo que no hacemos',
      body: [
        'No vendemos ni compartimos tus datos con intermediarios;',
        'No entrenamos modelos externos con el contenido de tus clases;',
        'No usamos rastreadores publicitarios de terceros.',
      ],
    },
    {
      heading: 'Terceros',
      body: [
        'Pagos: PayPal, Alipay y WeChat Pay, cada uno bajo su propia politica;',
        'Inferencia: la generacion de texto llama a APIs de LLM solo para completar tu solicitud.',
      ],
    },
    {
      heading: 'Conservacion y eliminacion',
      body: [
        'Los datos de cuenta y aula persisten mientras uses el servicio;',
        'Puedes solicitar la eliminacion de la cuenta y de los datos vinculados;',
        'Los registros financieros se conservan segun el plazo legal.',
      ],
    },
    {
      heading: 'Menores',
      body: [
        'La plataforma esta dirigida a docentes e instituciones; el registro y el pago son para adultos. Las cuentas de estudiantes deben crearlas y supervisarlas docentes o tutores.',
      ],
    },
  ],
  contact: CONTACT_ES,
};

const TERMS_ES: LegalDoc = {
  kicker: 'Legal',
  title: 'Terminos del servicio',
  updated: 'Ultima actualizacion: noviembre de 2026',
  intro:
    'Al usar MyMAIC aceptas estos terminos. Presta atencion especial a "Contenido generado por IA" y "Suscripcion y facturacion".',
  sections: [
    {
      heading: 'El servicio',
      body: [
        'MyMAIC ofrece preparacion multiagente, generacion de escenas de aula, exportacion de materiales y video, y acompanamiento de aprendizaje, segun tu plan.',
      ],
    },
    {
      heading: 'Contenido generado por IA',
      body: [
        'Los materiales, diapositivas, voz y videos son **contenido generado por IA** y llevan etiquetas explicitas.',
        'Puede contener errores u omisiones. **El docente debe revisar todo el contenido antes de usarlo en clase**; la plataforma no se responsabiliza del uso sin revision.',
        'El contenido generado es para tus escenarios docentes y no debe usarse para desinformacion o fines ilegales.',
      ],
    },
    {
      heading: 'Suscripcion y facturacion',
      body: [
        'Los planes se facturan por mes natural: el acceso se abre al pagar y corre hasta el fin del periodo. **No hay renovacion automatica**; la renovacion es manual.',
        'Canales: Alipay y WeChat Pay (QR) y PayPal (redireccion). Los precios son los mostrados al pagar.',
        'Los permisos se activan automaticamente via callbacks; si no se activan, usa "Actualizar permisos" en la pagina de precios o contacta soporte.',
      ],
    },
    {
      heading: 'Reembolsos',
      body: [
        'Las suscripciones digitales se entregan al activarse; no se ofrecen reembolsos sin mas;',
        'Cobros duplicados, activaciones fallidas o fallos tecnicos evidentes se reembolsan tras verificacion.',
      ],
    },
    {
      heading: 'Propiedad intelectual',
      body: [
        'Conservas los derechos sobre los requisitos y materiales que introduces;',
        'El contenido generado se te licencia para tu actividad docente;',
        'El codigo, la interfaz y las marcas de MyMAIC siguen siendo de la plataforma.',
      ],
    },
    {
      heading: 'Cuentas y terminacion',
      body: [
        'Eres responsable de la actividad de tu cuenta; no se permite el uso masivo compartido fuera de tu institucion;',
        'Las violaciones pueden llevar a la terminacion sin reembolso del periodo restante.',
      ],
    },
    {
      heading: 'Cambios',
      body: [
        'Los cambios importantes se anuncian en el producto y se actualiza la fecha de esta pagina; el uso continuado implica aceptacion.',
      ],
    },
  ],
  contact: CONTACT_ES,
};

export const LEGAL_DOCS: Record<'privacy' | 'terms', Record<string, LegalDoc>> = {
  privacy: { 'zh-CN': PRIVACY_ZH, 'en-US': PRIVACY_EN, 'es-ES': PRIVACY_ES },
  terms: { 'zh-CN': TERMS_ZH, 'en-US': TERMS_EN, 'es-ES': TERMS_ES },
};
