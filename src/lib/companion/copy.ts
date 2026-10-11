/**
 * 学习伴侣 · 界面文案（zh-CN / en-US / es-ES）
 *
 * 与 learning-path/copy.ts 同风格：语言 → 一组字符串，组件里取一份。
 */

import type { UiLanguage } from '@/lib/i18n';
import type { CompanionNudgeKind } from './types';

export interface CompanionCopy {
  name: string;
  tagline: string;
  expand: string;
  collapse: string;
  mute: string;
  unmute: string;
  loading: string;
  offline: string;
  anonymous: string;
  /** 气泡里的"点我展开日志"提示——气泡本身就是展开按钮，所以要写出来。 */
  bubbleExpandHint: string;
  /** 仅关闭当前这条提示（不是永久静音，下次有新提示还会出现）。 */
  dismissNudge: string;
  /** 导学视图标题（原先是组件里硬编码的三元表达式）。 */
  guideTitle: string;

  engagement: Record<'focused' | 'idle' | 'away' | 'returning' | 'offline', string>;
  statusTitle: string;
  statusSubject: string;
  statusNode: string;
  statusWeakest: string;
  statusStreak: string;
  statusMomentum: string;
  statusSession: string;
  dueReview: string;
  none: string;

  actionPractice: string;
  actionReview: string;
  actionRest: string;
  actionExplore: string;
  askNudge: string;
  openGuide: string;

  logTitle: string;
  logRefresh: string;
  logEmpty: string;
  logLive: string;
  logDisconnected: string;

  evolutionTitle: string;
  evolutionVersion: string;
  evolutionBest: string;
  evolutionRounds: string;

  evolutionPhase: Record<'observe' | 'evaluate' | 'accept' | 'rollback' | 'inject', string>;

  /**
   * 运行日志里 nudge 的语言中性标签。只有当那条提示的生成语言与当前页面语言
   * 不同时才用它——否则日志会把另一语言的整句话原样显示出来。
   */
  nudgeKinds: Record<CompanionNudgeKind, string>;

  sourceLabel: Record<string, string>;
}

const ZH: CompanionCopy = {
  name: '学习伴侣',
  tagline: '一直在看着你的学习节奏',
  expand: '展开学习伴侣',
  collapse: '收起',
  mute: '静音提示',
  unmute: '开启提示',
  loading: '正在读取学习状态…',
  offline: '当前离线',
  anonymous: '登录后我才能记住你的学习状态',
  bubbleExpandHint: '点击展开实时日志',
  dismissNudge: '关闭这条提示',
  guideTitle: '导学',

  engagement: {
    focused: '专注中',
    idle: '稍作停顿',
    away: '暂时离开',
    returning: '欢迎回来',
    offline: '离线',
  },
  statusTitle: '当前状态',
  statusSubject: '在学',
  statusNode: '当前节点',
  statusWeakest: '最薄弱',
  statusStreak: '连续练习',
  statusMomentum: '学习势能',
  statusSession: '本次时长',
  dueReview: '待复习错题',
  none: '暂无',

  actionPractice: '继续练习',
  actionReview: '复习错题',
  actionRest: '休息一下',
  actionExplore: '去看看',
  askNudge: '给我点建议',
  openGuide: '打开导学',

  logTitle: '运行日志',
  logRefresh: '刷新',
  logEmpty: '还没有日志',
  logLive: '实时',
  logDisconnected: '已断开，正在重连',

  evolutionTitle: '自进化（PenguinHarness）',
  evolutionVersion: '版本',
  evolutionBest: '最佳分',
  evolutionRounds: '评估轮次',

  evolutionPhase: {
    observe: '观察',
    evaluate: '评估',
    accept: '采纳',
    rollback: '回滚',
    inject: '注入',
  },

  nudgeKinds: {
    rest: '休息提醒',
    returning: '回归致意',
    review: '错题复习',
    practice: '薄弱点练习',
    continue: '继续路线',
    invite: '邀请继续学习',
  },

  sourceLabel: {
    heartbeat: '心跳',
    presence: '访问',
    signal: '信号',
    nudge: '提示',
    evolution: '进化',
    runtime: '运行时',
  },
};

const EN: CompanionCopy = {
  name: 'Study Companion',
  tagline: 'Always watching your learning rhythm',
  expand: 'Open study companion',
  collapse: 'Collapse',
  mute: 'Mute nudges',
  unmute: 'Enable nudges',
  loading: 'Reading your learning state…',
  offline: 'Offline',
  anonymous: 'Sign in so I can remember your learning state',
  bubbleExpandHint: 'Tap to open the live log',
  dismissNudge: 'Dismiss this nudge',
  guideTitle: 'Guided learning',

  engagement: {
    focused: 'Focused',
    idle: 'Idle',
    away: 'Away',
    returning: 'Welcome back',
    offline: 'Offline',
  },
  statusTitle: 'Current state',
  statusSubject: 'Studying',
  statusNode: 'Current node',
  statusWeakest: 'Weakest',
  statusStreak: 'Streak',
  statusMomentum: 'Momentum',
  statusSession: 'This session',
  dueReview: 'Misconceptions to review',
  none: 'None',

  actionPractice: 'Keep practising',
  actionReview: 'Review mistakes',
  actionRest: 'Take a break',
  actionExplore: 'Go take a look',
  askNudge: 'Give me a suggestion',
  openGuide: 'Open guided learning',

  logTitle: 'Runtime log',
  logRefresh: 'Refresh',
  logEmpty: 'No log entries yet',
  logLive: 'Live',
  logDisconnected: 'Disconnected, reconnecting',

  evolutionTitle: 'Self-evolution (PenguinHarness)',
  evolutionVersion: 'Version',
  evolutionBest: 'Best score',
  evolutionRounds: 'Rounds',

  evolutionPhase: {
    observe: 'Observe',
    evaluate: 'Evaluate',
    accept: 'Accept',
    rollback: 'Rollback',
    inject: 'Inject',
  },

  nudgeKinds: {
    rest: 'Break reminder',
    returning: 'Welcome back',
    review: 'Mistake review',
    practice: 'Weakest-node practice',
    continue: 'Continue roadmap',
    invite: 'Invitation to continue',
  },

  sourceLabel: {
    heartbeat: 'heartbeat',
    presence: 'presence',
    signal: 'signal',
    nudge: 'nudge',
    evolution: 'evolution',
    runtime: 'runtime',
  },
};

const ES: CompanionCopy = {
  name: 'Companero de estudio',
  tagline: 'Vigilando siempre tu ritmo de estudio',
  expand: 'Abrir companero de estudio',
  collapse: 'Contraer',
  mute: 'Silenciar avisos',
  unmute: 'Activar avisos',
  loading: 'Leyendo tu estado de aprendizaje…',
  offline: 'Sin conexion',
  anonymous: 'Inicia sesion para que recuerde tu estado',
  bubbleExpandHint: 'Toca para abrir el registro en vivo',
  dismissNudge: 'Descartar este aviso',
  guideTitle: 'Aprendizaje guiado',

  engagement: {
    focused: 'Concentrado',
    idle: 'En pausa',
    away: 'Ausente',
    returning: 'Bienvenido',
    offline: 'Sin conexion',
  },
  statusTitle: 'Estado actual',
  statusSubject: 'Estudiando',
  statusNode: 'Nodo actual',
  statusWeakest: 'Mas debil',
  statusStreak: 'Racha',
  statusMomentum: 'Impulso',
  statusSession: 'Esta sesion',
  dueReview: 'Errores por repasar',
  none: 'Ninguno',

  actionPractice: 'Seguir practicando',
  actionReview: 'Repasar errores',
  actionRest: 'Descansar',
  actionExplore: 'Echar un vistazo',
  askNudge: 'Dame una sugerencia',
  openGuide: 'Abrir aprendizaje guiado',

  logTitle: 'Registro en tiempo real',
  logRefresh: 'Actualizar',
  logEmpty: 'Sin registros todavia',
  logLive: 'En vivo',
  logDisconnected: 'Desconectado, reconectando',

  evolutionTitle: 'Autoevolucion (PenguinHarness)',
  evolutionVersion: 'Version',
  evolutionBest: 'Mejor puntaje',
  evolutionRounds: 'Rondas',

  evolutionPhase: {
    observe: 'Observar',
    evaluate: 'Evaluar',
    accept: 'Aceptar',
    rollback: 'Revertir',
    inject: 'Inyectar',
  },

  nudgeKinds: {
    rest: 'Recordatorio de descanso',
    returning: 'Bienvenida',
    review: 'Repaso de errores',
    practice: 'Practica del punto debil',
    continue: 'Continuar la ruta',
    invite: 'Invitacion a continuar',
  },

  sourceLabel: {
    heartbeat: 'latido',
    presence: 'presencia',
    signal: 'senal',
    nudge: 'aviso',
    evolution: 'evolucion',
    runtime: 'runtime',
  },
};

const TABLE: Record<UiLanguage, CompanionCopy> = {
  'zh-CN': ZH,
  'en-US': EN,
  'es-ES': ES,
};

export function companionCopy(language: UiLanguage): CompanionCopy {
  return TABLE[language] ?? ZH;
}
