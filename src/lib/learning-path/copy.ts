/**
 * Learning Path — UI copy (Phase 1)
 *
 * Centralised, trilingual copy for the guided-learning workspace and the
 * dashboard roadmap.
 *
 * Why one module: the repo's dominant pattern is inline `Record<Lang, {...}>`
 * literals scattered per page, and `platform-nav.tsx` plus `guide-rails.ts`
 * already duplicate their own copy. Following that pattern here would mean the
 * roadmap, the practice runner and the ledger each carried their own translations
 * of the same six statuses, which is precisely how a trilingual product ends up
 * saying "needs review" in one place and "should review" in another.
 *
 * All strings are complete for all three languages. `assertCopyComplete()` is
 * covered by a unit test, so a missing translation fails the build rather than
 * shipping a blank label.
 */

import type { UiLanguage } from '@/lib/i18n';

export type GuidedLearningCopy = {
  // Panel
  panelTitle: string;
  panelBody: string;
  loading: string;
  emptyTitle: string;
  emptyBody: string;
  emptyAction: string;
  loadError: string;
  retry: string;

  // Subject + roadmap
  roadmapLabel: string;
  subjectLabel: string;
  depthLabel: string;
  /** (nodeCount, chainDepth) -> display string. A function because both vary. */
  depthValue: (nodes: number, steps: number) => string;
  degradedBadge: string;
  degradedBody: string;
  orderDegraded: string;
  prerequisites: string;
  objectiveLabel: string;
  blockedBy: string;
  unlockedBadge: string;
  completedCount: string;
  masteryLabel: string;

  // Practice
  startPractice: string;
  starting: string;
  nextTierLabel: string;
  tierCeilingNote: string;
  tierLockedNote: string;
  practiceKindLabel: string;
  exitPractice: string;
  submitAnswers: string;
  submitting: string;
  questionProgress: string;
  unansweredWarning: string;

  // Result
  verdictLabel: string;
  masteryDeltaLabel: string;
  nextStepLabel: string;
  noteLabel: string;
  retryTier: string;
  openPractice: string;
  fallbackNotice: string;

  // Evidence
  evidenceTitle: string;
  evidenceBody: string;
  evidenceClaimLabel: string;
  evidenceClaimPlaceholder: string;
  evidenceBodyLabel: string;
  evidenceBodyPlaceholder: string;
  evidenceSubmit: string;
  evidenceVerifying: string;
  evidenceVerified: string;
  evidenceTooEarly: string;
  evidenceNote: string;

  // Ledger
  ledgerLabel: string;
  ledgerEmpty: string;
  occurrenceLabel: string;
  resolveAction: string;
  reopenAction: string;
  resolvedBadge: string;
  followUpLabel: string;
  answerLabel: string;
  problemLabel: string;
  pitfallsLabel: string;
  openClassroom: string;
};

const EN: GuidedLearningCopy = {
  panelTitle: 'Learning path',
  panelBody:
    'Work through your curriculum in prerequisite order. Each node unlocks once the ones it depends on are secure.',
  loading: 'Loading your learning path…',
  emptyTitle: 'No learning path yet',
  emptyBody:
    'Open a classroom you generated, or create a subject, and a prerequisite path will be derived from it automatically.',
  emptyAction: 'Create a classroom',
  loadError: 'Could not load your learning path.',
  retry: 'Try again',

  roadmapLabel: 'Roadmap',
  subjectLabel: 'Subject',
  depthLabel: 'Longest prerequisite chain',
  depthValue: (n: number, m: number) => `${n} node${n === 1 ? '' : 's'}, ${m} step${m === 1 ? '' : 's'}`,
  degradedBadge: 'Simplified order',
  degradedBody:
    'This path was ordered by classroom sequence rather than a designed prerequisite map, because the generated curriculum did not produce one.',
  orderDegraded:
    'The prerequisite map contains a cycle, so it could not be ordered. Nodes are shown in stored order instead.',
  prerequisites: 'Depends on',
  objectiveLabel: 'You should be able to',
  blockedBy: 'Locked by',
  unlockedBadge: 'Available now',
  completedCount: 'completed',
  masteryLabel: 'Mastery',

  startPractice: 'Practise',
  starting: 'Preparing…',
  nextTierLabel: 'Next tier',
  tierCeilingNote: 'This node kind does not go beyond this tier.',
  tierLockedNote: 'Pass the tier below first.',
  practiceKindLabel: 'Question style',
  exitPractice: 'Leave practice',
  submitAnswers: 'Submit answers',
  submitting: 'Grading…',
  questionProgress: 'Question',
  unansweredWarning: 'Unanswered items count as missed.',

  verdictLabel: 'Result',
  masteryDeltaLabel: 'Mastery change',
  nextStepLabel: 'Next step',
  noteLabel: 'What to fix',
  retryTier: 'Practise again',
  openPractice: 'Continue practising',
  fallbackNotice:
    'The question generator was unavailable, so these questions are simpler than intended.',

  evidenceTitle: 'Submit evidence',
  evidenceBody:
    'Paste what you actually produced — the output, not a description of it. Claims without output are not accepted as evidence.',
  evidenceClaimLabel: 'What you did',
  evidenceClaimPlaceholder: 'Describe what you ran or built, and what you expected to happen.',
  evidenceBodyLabel: 'Evidence',
  evidenceBodyPlaceholder: 'Paste the console output, the code, the numbers, the result.',
  evidenceSubmit: 'Verify evidence',
  evidenceVerifying: 'Checking…',
  evidenceVerified: 'Evidence verified',
  evidenceTooEarly: 'Evidence can be submitted from L3 onwards.',
  evidenceNote: 'What the checker looked at',

  ledgerLabel: 'Misconceptions',
  ledgerEmpty: 'Nothing recorded yet. Missed practice will show up here.',
  occurrenceLabel: 'seen',
  resolveAction: 'Mark resolved',
  reopenAction: 'Reopen',
  resolvedBadge: 'Resolved',
  followUpLabel: 'Next step',
  answerLabel: 'Correction',
  problemLabel: 'Driving problem',
  pitfallsLabel: 'Common mistakes',
  openClassroom: 'Open source classroom',
};

const ZH: GuidedLearningCopy = {
  panelTitle: '学习路径',
  panelBody: '按前置依赖顺序推进课程。依赖节点掌握后，当前节点才会解锁。',
  loading: '正在加载学习路径…',
  emptyTitle: '还没有学习路径',
  emptyBody:
    '打开一个已生成的课堂，或新建一门学科，系统会自动从课堂内容推导出前置路径。',
  emptyAction: '去创建课堂',
  loadError: '学习路径加载失败。',
  retry: '重试',

  roadmapLabel: '路线图',
  subjectLabel: '学科',
  depthLabel: '最长前置链',
  depthValue: (n: number, m: number) => `${n} 个节点，${m} 步`,
  degradedBadge: '顺序已简化',
  degradedBody: '由于未能生成可用的前置关系，这条路径按课堂顺序排列，而不是设计好的依赖图。',
  orderDegraded: '前置关系中存在环，无法排序。此处按存储顺序展示节点。',
  prerequisites: '依赖于',
  objectiveLabel: '你应该能够',
  blockedBy: '未解锁原因',
  unlockedBadge: '现在可学',
  completedCount: '已完成',
  masteryLabel: '掌握度',

  startPractice: '开始练习',
  starting: '准备中…',
  nextTierLabel: '下一层',
  tierCeilingNote: '此类节点不会超过该层级。',
  tierLockedNote: '请先通过下一层。',
  practiceKindLabel: '题型',
  exitPractice: '退出练习',
  submitAnswers: '提交答案',
  submitting: '评分中…',
  questionProgress: '第',
  unansweredWarning: '未作答的题目按未通过计算。',

  verdictLabel: '结果',
  masteryDeltaLabel: '掌握度变化',
  nextStepLabel: '下一步',
  noteLabel: '需要订正',
  retryTier: '再练一次',
  openPractice: '继续练习',
  fallbackNotice: '出题服务暂时不可用，这组题目比预期简单。',

  evidenceTitle: '提交证据',
  evidenceBody: '粘贴你实际产出的内容——真实输出，而不是对它的描述。只有描述无法作为证据。',
  evidenceClaimLabel: '你做了什么',
  evidenceClaimPlaceholder: '说明你运行或构建了什么，以及预期结果是什么。',
  evidenceBodyLabel: '证据',
  evidenceBodyPlaceholder: '粘贴控制台输出、代码、数值或结果。',
  evidenceSubmit: '核验证据',
  evidenceVerifying: '核验中…',
  evidenceVerified: '证据已核验',
  evidenceTooEarly: 'L3 起才能提交证据。',
  evidenceNote: '核验关注点',

  ledgerLabel: '易错点',
  ledgerEmpty: '暂无记录。练习中答错的点会出现在这里。',
  occurrenceLabel: '出现',
  resolveAction: '标记已订正',
  reopenAction: '重新打开',
  resolvedBadge: '已订正',
  followUpLabel: '下一步',
  answerLabel: '正确理解',
  problemLabel: '驱动问题',
  pitfallsLabel: '常见误区',
  openClassroom: '打开来源课堂',
};

const ES: GuidedLearningCopy = {
  panelTitle: 'Ruta de aprendizaje',
  panelBody:
    'Avanza por tu currículo en orden de prerrequisitos. Cada nodo se desbloquea cuando los que dependen de él están consolidados.',
  loading: 'Cargando tu ruta de aprendizaje…',
  emptyTitle: 'Aún no hay ruta de aprendizaje',
  emptyBody:
    'Abre un aula que hayas generado o crea una materia; la ruta de prerrequisitos se derivará automáticamente.',
  emptyAction: 'Crear un aula',
  loadError: 'No se pudo cargar tu ruta de aprendizaje.',
  retry: 'Reintentar',

  roadmapLabel: 'Hoja de ruta',
  subjectLabel: 'Materia',
  depthLabel: 'Cadena de prerrequisitos más larga',
  depthValue: (n: number, m: number) => `${n} nodo${n === 1 ? '' : 's'}, ${m} paso${m === 1 ? '' : 's'}`,
  degradedBadge: 'Orden simplificado',
  degradedBody:
    'Esta ruta se ordenó por la secuencia del aula en lugar de un mapa de prerrequisitos diseñado, porque el currículo generado no produjo uno.',
  orderDegraded:
    'El mapa de prerrequisitos contiene un ciclo, así que no se pudo ordenar. Los nodos se muestran en el orden almacenado.',
  prerequisites: 'Depende de',
  objectiveLabel: 'Deberías poder',
  blockedBy: 'Bloqueado por',
  unlockedBadge: 'Disponible ahora',
  completedCount: 'completados',
  masteryLabel: 'Dominio',

  startPractice: 'Practicar',
  starting: 'Preparando…',
  nextTierLabel: 'Siguiente nivel',
  tierCeilingNote: 'Este tipo de nodo no supera este nivel.',
  tierLockedNote: 'Supera primero el nivel anterior.',
  practiceKindLabel: 'Tipo de pregunta',
  exitPractice: 'Salir de la práctica',
  submitAnswers: 'Enviar respuestas',
  submitting: 'Corrigiendo…',
  questionProgress: 'Pregunta',
  unansweredWarning: 'Las preguntas sin responder cuentan como falladas.',

  verdictLabel: 'Resultado',
  masteryDeltaLabel: 'Cambio de dominio',
  nextStepLabel: 'Siguiente paso',
  noteLabel: 'Qué corregir',
  retryTier: 'Practicar de nuevo',
  openPractice: 'Seguir practicando',
  fallbackNotice:
    'El generador de preguntas no estaba disponible, así que estas preguntas son más simples de lo previsto.',

  evidenceTitle: 'Enviar evidencia',
  evidenceBody:
    'Pega lo que realmente produjiste: la salida, no una descripción. Las afirmaciones sin salida no cuentan como evidencia.',
  evidenceClaimLabel: 'Qué hiciste',
  evidenceClaimPlaceholder: 'Describe qué ejecutaste o construiste y qué esperabas.',
  evidenceBodyLabel: 'Evidencia',
  evidenceBodyPlaceholder: 'Pega la salida de consola, el código, los números, el resultado.',
  evidenceSubmit: 'Verificar evidencia',
  evidenceVerifying: 'Comprobando…',
  evidenceVerified: 'Evidencia verificada',
  evidenceTooEarly: 'La evidencia se puede enviar desde L3.',
  evidenceNote: 'Qué revisó el verificador',

  ledgerLabel: ' misconceptos',
  ledgerEmpty: 'Aún no hay nada registrado. Los fallos aparecerán aquí.',
  occurrenceLabel: 'veces',
  resolveAction: 'Marcar como resuelto',
  reopenAction: 'Reabrir',
  resolvedBadge: 'Resuelto',
  followUpLabel: 'Siguiente paso',
  answerLabel: 'Corrección',
  problemLabel: 'Problema conductor',
  pitfallsLabel: 'Errores comunes',
  openClassroom: 'Abrir aula de origen',
};

const TABLES: Record<UiLanguage, GuidedLearningCopy> = {
  'zh-CN': ZH,
  'en-US': EN,
  'es-ES': ES,
};

export function guidedLearningCopy(language: UiLanguage): GuidedLearningCopy {
  return TABLES[language] ?? EN;
}

/** Keys whose value is a plain string. `depthValue` is a function and is skipped. */
const STRING_KEYS = (Object.keys(EN) as Array<keyof GuidedLearningCopy>).filter(
  (key) => typeof EN[key] === 'string',
);

/**
 * Verify every language defines every string key.
 *
 * `depthValue` is excluded by the `typeof` filter above because it is a function.
 */
export function assertCopyComplete(): string[] {
  const problems: string[] = [];

  for (const language of ['zh-CN', 'en-US', 'es-ES'] as const) {
    const table = TABLES[language] as unknown as Record<string, unknown>;

    for (const key of STRING_KEYS) {
      const value = table[key];
      if (typeof value !== 'string' || value.trim().length === 0) {
        problems.push(`${language}.${key} is missing`);
      }
    }

    if (typeof table.depthValue !== 'function') {
      problems.push(`${language}.depthValue is missing`);
    }
  }

  return problems;
}