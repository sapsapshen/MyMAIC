'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';
import { SubscribeFooter } from '@/components/subscribe-footer';
import {
  deriveExploreHealingStatus,
  EXPLORE_FINGERPRINT_STORAGE_KEY,
  type ConflictTag,
  type ExploreRecommendationKey,
  type StoredExploreFingerprint,
} from '@/lib/explore-fingerprint';
import { loadGenerationSession, loadRecentClassrooms } from '@/lib/storage';
import { useThemeStore, type ThemeId } from '@/lib/store/theme';
import type { DemoClassroom } from '@/lib/types';

interface ConflictOption {
  id: string;
  label: string;
  prediction: string;
  collision: string;
  blindspot: ConflictTag;
  challengePrompt: string;
}

interface ConflictScenario {
  id: string;
  topic: string;
  hook: string;
  context: string;
  options: ConflictOption[];
  collisionCards: Array<{ title: string; body: string }>;
}

const TAG_LABELS: Record<UiLanguage, Record<ConflictTag, string>> = {
  'zh-CN': {
    'model-overtrust': '模型过度信任',
    'single-path-bias': '单一路径偏见',
    'speed-bias': '速度优先偏见',
    'engagement-illusion': '参与感幻觉',
  },
  'en-US': {
    'model-overtrust': 'Model Overtrust',
    'single-path-bias': 'Single-path Bias',
    'speed-bias': 'Speed Bias',
    'engagement-illusion': 'Engagement Illusion',
  },
  'es-ES': {
    'model-overtrust': 'Confianza Excesiva en el Modelo',
    'single-path-bias': 'Sesgo de Ruta Unica',
    'speed-bias': 'Sesgo de Velocidad',
    'engagement-illusion': 'Ilusion de Participacion',
  },
};

const COPY: Record<UiLanguage, {
  eyebrow: string;
  title: string;
  subtitle: string;
  labLabel: string;
  scenarioRail: string;
  stepPredict: string;
  stepCollision: string;
  stepRoute: string;
  choosePrediction: string;
  noPrediction: string;
  collisionLabel: string;
  blindspotLabel: string;
  blindspotEmpty: string;
  mentorPromptLabel: string;
  mentorPromptPlaceholder: string;
  launchClassroom: string;
  launchPbl: string;
  launchMentor: string;
  continueClassroom: string;
  createClassroom: string;
  recentCount: string;
  scenarioCount: string;
  answeredCount: string;
  challengeInputLabel: string;
  challengeInputHint: string;
  healingTitle: string;
  nextStepLabel: string;
  selectedTopicLabel: string;
  derivationTitle: string;
  derivationHint: string;
  derivationLocked: string;
  derivationPredict: string;
  derivationCollision: string;
  derivationRoute: string;
  derivationLockedHint: string;
  derivationPredictHint: string;
  derivationCollisionHint: string;
  derivationRouteHint: string;
  linkedResultLabel: string;
}> = {
  'zh-CN': {
    eyebrow: 'MyMAIC Explore Lab',
    title: '认知冲突实验场',
    subtitle: '先让判断撞上证据，再决定去课堂、PBL 或 Mentor Pal。',
    labLabel: '实验主台',
    scenarioRail: '冲突议题',
    stepPredict: '步骤 1 · 选判断',
    stepCollision: '步骤 2 · 看碰撞',
    stepRoute: '步骤 3 · 选去向',
    choosePrediction: '选择判断',
    noPrediction: '先选一个判断，生成盲区指纹。',
    collisionLabel: '证据碰撞',
    blindspotLabel: '盲区指纹',
    blindspotEmpty: '暂未形成盲区画像',
    mentorPromptLabel: '给 Mentor Pal 的提示',
    mentorPromptPlaceholder: '完成判断后生成',
    launchClassroom: '去课堂验证',
    launchPbl: '去 PBL',
    launchMentor: '问 Mentor Pal',
    continueClassroom: '继续当前课堂',
    createClassroom: '返回创建课堂',
    recentCount: '最近课堂',
    scenarioCount: '冲突议题',
    answeredCount: '已做判断',
    challengeInputLabel: '你的反例',
    challengeInputHint: '写一句最可能推翻当前结论的话。',
    healingTitle: '盲区修正状态',
    nextStepLabel: '下一步建议',
    selectedTopicLabel: '已选议题',
    derivationTitle: '推演过程',
    derivationHint: '点击左侧议题后，系统会依次展开判断、碰撞与去向。',
    derivationLocked: '锁定议题',
    derivationPredict: '展开判断',
    derivationCollision: '触发碰撞',
    derivationRoute: '生成去向',
    derivationLockedHint: '先固定当前议题的核心冲突与上下文。',
    derivationPredictHint: '把议题拆成不同判断。',
    derivationCollisionHint: '让判断与证据正面相撞。',
    derivationRouteHint: '沉淀盲区、提示词和下一步去向。',
    linkedResultLabel: '由该议题推演',
  },
  'en-US': {
    eyebrow: 'MyMAIC Explore Lab',
    title: 'Cognitive Conflict Lab',
    subtitle: 'Let predictions clash with evidence, then choose Classroom, PBL, or Mentor Pal.',
    labLabel: 'Lab stage',
    scenarioRail: 'Conflict scenarios',
    stepPredict: 'Step 1 · Pick a prediction',
    stepCollision: 'Step 2 · See the collision',
    stepRoute: 'Step 3 · Pick the route',
    choosePrediction: 'Choose one prediction',
    noPrediction: 'Pick an option first to generate the blindspot fingerprint.',
    collisionLabel: 'Evidence collision',
    blindspotLabel: 'Blindspot fingerprint',
    blindspotEmpty: 'No fingerprint yet',
    mentorPromptLabel: 'Prompt for Mentor Pal',
    mentorPromptPlaceholder: 'Generated after selection',
    launchClassroom: 'Go to classroom',
    launchPbl: 'Open PBL',
    launchMentor: 'Ask Mentor Pal',
    continueClassroom: 'Continue classroom',
    createClassroom: 'Create classroom',
    recentCount: 'Recent classrooms',
    scenarioCount: 'Scenarios',
    answeredCount: 'Predictions made',
    challengeInputLabel: 'Your counterpoint',
    challengeInputHint: 'Write one sentence that could overturn the current conclusion.',
    healingTitle: 'Blindspot healing',
    nextStepLabel: 'Recommended next step',
    selectedTopicLabel: 'Selected topic',
    derivationTitle: 'Derivation flow',
    derivationHint: 'Click a topic to expand predictions, collisions, and routed outcomes.',
    derivationLocked: 'Lock topic',
    derivationPredict: 'Expand predictions',
    derivationCollision: 'Trigger collision',
    derivationRoute: 'Generate routes',
    derivationLockedHint: 'Freeze the core conflict and context of this topic first.',
    derivationPredictHint: 'Break the topic into alternative judgments.',
    derivationCollisionHint: 'Make each judgment collide with evidence.',
    derivationRouteHint: 'Persist blindspots, prompts, and the next route.',
    linkedResultLabel: 'Derived from this topic',
  },
  'es-ES': {
    eyebrow: 'MyMAIC Explore Lab',
    title: 'Laboratorio de Conflicto Cognitivo',
    subtitle: 'Haz chocar predicciones con evidencia y luego elige Aula, PBL o Mentor Pal.',
    labLabel: 'Escenario del laboratorio',
    scenarioRail: 'Escenarios de conflicto',
    stepPredict: 'Paso 1 · Elige una prediccion',
    stepCollision: 'Paso 2 · Mira la colision',
    stepRoute: 'Paso 3 · Elige la ruta',
    choosePrediction: 'Elige una prediccion',
    noPrediction: 'Primero elige una opcion para generar la huella de sesgos.',
    collisionLabel: 'Colision con evidencia',
    blindspotLabel: 'Huella de sesgos',
    blindspotEmpty: 'Aun sin huella',
    mentorPromptLabel: 'Prompt para Mentor Pal',
    mentorPromptPlaceholder: 'Se genera al elegir',
    launchClassroom: 'Ir al aula',
    launchPbl: 'Abrir PBL',
    launchMentor: 'Preguntar a Mentor Pal',
    continueClassroom: 'Continuar aula',
    createClassroom: 'Crear aula',
    recentCount: 'Aulas recientes',
    scenarioCount: 'Escenarios',
    answeredCount: 'Predicciones hechas',
    challengeInputLabel: 'Tu contraidea',
    challengeInputHint: 'Escribe una frase que podria refutar la conclusion actual.',
    healingTitle: 'Correccion del sesgo',
    nextStepLabel: 'Siguiente paso recomendado',
    selectedTopicLabel: 'Tema seleccionado',
    derivationTitle: 'Flujo de derivacion',
    derivationHint: 'Al pulsar un tema, el sistema despliega predicciones, colisiones y rutas.',
    derivationLocked: 'Fijar tema',
    derivationPredict: 'Abrir predicciones',
    derivationCollision: 'Activar colision',
    derivationRoute: 'Generar rutas',
    derivationLockedHint: 'Primero fija el conflicto y el contexto central del tema.',
    derivationPredictHint: 'Divide el tema en juicios alternativos.',
    derivationCollisionHint: 'Haz que cada juicio choque con la evidencia.',
    derivationRouteHint: 'Guarda sesgos, prompts y la siguiente ruta.',
    linkedResultLabel: 'Derivado de este tema',
  },
};

const SCENARIOS: Record<UiLanguage, ConflictScenario[]> = {
  'zh-CN': [
    {
      id: 'agent-density',
      topic: '代理数量与学习效果',
      hook: 'AI 角色越多，学习效果一定越好吗？',
      context: '多代理同时高频发言时，课堂更热闹，但迁移效果未必更稳。',
      options: [
        {
          id: 'a1',
          label: '更多代理一定更好',
          prediction: '高互动 = 高学习增益。',
          collision: '多数学习者在高频切换下出现注意力碎片化，关键概念复述准确率下降。',
          blindspot: 'engagement-illusion',
          challengePrompt: '请你用同一知识点设计一版双代理课堂和一版四代理课堂，对比学习迁移差异与原因。',
        },
        {
          id: 'a2',
          label: '代理越少越稳妥',
          prediction: '减少角色就能提升理解深度。',
          collision: '角色过少会降低提问触发率，学习者常停留在被动接收。',
          blindspot: 'single-path-bias',
          challengePrompt: '请给我一个“最小有效代理组合”，同时保证理解深度和提问活跃度。',
        },
        {
          id: 'a3',
          label: '关键是切换节奏',
          prediction: '代理数量不是核心，切换规则才是核心。',
          collision: '当切换规则清晰时，代理数量带来的负面影响显著下降。',
          blindspot: 'model-overtrust',
          challengePrompt: '请基于当前课堂生成一套“代理切换协议”，并附上适用条件和失败信号。',
        },
      ],
      collisionCards: [
        { title: '证据 1', body: '多代理并发提高“说话次数”，但不等价于“理解深度”。' },
        { title: '证据 2', body: '学习者复述质量与节奏控制相关性，通常高于与代理数量的相关性。' },
        { title: '证据 3', body: '当问题链路有层级时，适度多代理可提升迁移与追问质量。' },
      ],
    },
    {
      id: 'support-mode',
      topic: '支持模式与学习速度',
      hook: '支持模式会不会拖慢学习进度？',
      context: '支持模式会让节奏变慢，但不一定带来负收益。',
      options: [
        {
          id: 'b1',
          label: '会拖慢，所以应少用',
          prediction: '速度下降就等于效率下降。',
          collision: '短时速度下降常换来更高的错误恢复能力和更稳定的任务完成率。',
          blindspot: 'speed-bias',
          challengePrompt: '请比较支持模式与标准模式在“首次完成率”和“返工率”上的差异，并给出启停条件。',
        },
        {
          id: 'b2',
          label: '应该全程开启',
          prediction: '越稳越好，应该默认全开。',
          collision: '长期固定单节奏会压低挑战梯度，后期迁移表现可能受限。',
          blindspot: 'single-path-bias',
          challengePrompt: '请给我一个分阶段支持策略：何时慢、何时快、何时切回标准模式。',
        },
        {
          id: 'b3',
          label: '按任务类型动态切换',
          prediction: '难点任务开支持，巩固任务回标准。',
          collision: '动态切换策略在复杂任务下通常取得更均衡的效率和掌握度。',
          blindspot: 'model-overtrust',
          challengePrompt: '请根据本课堂的场景难度，自动给出支持模式动态切换时间表。',
        },
      ],
      collisionCards: [
        { title: '证据 1', body: '“慢一点”常常减少后续返工总时长。' },
        { title: '证据 2', body: '支持模式的价值不在“更快”，而在“更稳地到达”。' },
        { title: '证据 3', body: '分段切换比全程单一模式更接近真实教学节奏。' },
      ],
    },
    {
      id: 'quiz-timing',
      topic: '速测时机',
      hook: '速测应该放在讲解之后，还是讲解之前？',
      context: '先测暴露误解，后测检查掌握；顺序会改变结果。',
      options: [
        {
          id: 'c1',
          label: '必须先讲后测',
          prediction: '不先讲清楚就测，不公平。',
          collision: '先测后讲能显著暴露先验误解，提升后续讲解针对性。',
          blindspot: 'single-path-bias',
          challengePrompt: '请给我一套“先测后讲”的微型流程，确保学生不会因焦虑而放弃。',
        },
        {
          id: 'c2',
          label: '必须先测后讲',
          prediction: '先暴露问题才有价值。',
          collision: '对于陌生概念，直接先测可能导致无效猜测，噪声过高。',
          blindspot: 'model-overtrust',
          challengePrompt: '请判断当前主题是否适合先测后讲，并给出可量化标准。',
        },
        {
          id: 'c3',
          label: '按概念熟悉度切换',
          prediction: '熟悉概念先测，陌生概念先讲。',
          collision: '基于熟悉度的分流通常能同时提升诊断精度与学习体验。',
          blindspot: 'engagement-illusion',
          challengePrompt: '请为本课堂列出适合先测后讲与先讲后测的概念清单。',
        },
      ],
      collisionCards: [
        { title: '证据 1', body: '“先测后讲”更像显微镜，优先暴露误区。' },
        { title: '证据 2', body: '“先讲后测”更像验收环节，适合检查掌握。' },
        { title: '证据 3', body: '混合流程比单一路径更适合跨水平学习者。' },
      ],
    },
  ],
  'en-US': [
    {
      id: 'agent-density',
      topic: 'Agent Density',
      hook: 'Do more AI roles always improve learning?',
      context: 'More agent activity can raise interaction while transfer quality still drops.',
      options: [
        { id: 'a1', label: 'More is always better', prediction: 'More interaction equals better outcomes.', collision: 'Attention often fragments under frequent role switching.', blindspot: 'engagement-illusion', challengePrompt: 'Design a 2-agent vs 4-agent version and compare transfer outcomes.' },
        { id: 'a2', label: 'Fewer is always safer', prediction: 'Reducing roles guarantees depth.', collision: 'Too few roles can suppress question triggering.', blindspot: 'single-path-bias', challengePrompt: 'Propose a minimum viable agent mix with depth and active questioning.' },
        { id: 'a3', label: 'Switching cadence matters most', prediction: 'Cadence beats raw role count.', collision: 'Clear switching rules reduce downsides of higher agent count.', blindspot: 'model-overtrust', challengePrompt: 'Generate an agent-switch protocol with failure signals.' },
      ],
      collisionCards: [
        { title: 'Evidence 1', body: 'Speaking frequency is not equal to conceptual depth.' },
        { title: 'Evidence 2', body: 'Reconstruction quality correlates more with pacing than role count.' },
        { title: 'Evidence 3', body: 'Layered questioning can make multi-agent setups productive.' },
      ],
    },
    {
      id: 'support-mode',
      topic: 'Support Mode',
      hook: 'Does support mode always slow learning down?',
      context: 'Support mode slows the pace, but speed is only one metric.',
      options: [
        { id: 'b1', label: 'Mostly yes, use less', prediction: 'Lower speed means lower efficiency.', collision: 'Lower short-term speed can improve completion stability and recovery.', blindspot: 'speed-bias', challengePrompt: 'Compare first-pass completion and rework rates between modes.' },
        { id: 'b2', label: 'Always keep it on', prediction: 'Maximum stability always wins.', collision: 'Single cadence all the way can flatten challenge progression.', blindspot: 'single-path-bias', challengePrompt: 'Build a staged policy for when to slow down and when to return to standard mode.' },
        { id: 'b3', label: 'Switch by task type', prediction: 'Hard tasks support-on, reinforcement tasks standard.', collision: 'Dynamic switching often balances mastery and efficiency better.', blindspot: 'model-overtrust', challengePrompt: 'Generate a mode-switch timeline for current scenes.' },
      ],
      collisionCards: [
        { title: 'Evidence 1', body: 'Slower pacing can reduce downstream rework.' },
        { title: 'Evidence 2', body: 'Support mode optimizes stability, not raw speed.' },
        { title: 'Evidence 3', body: 'Segmented mode strategies map better to real teaching flow.' },
      ],
    },
    {
      id: 'quiz-timing',
      topic: 'Quiz Timing',
      hook: 'Should quick checks happen before or after explanation?',
      context: 'Pre-check reveals misconceptions; post-check validates mastery.',
      options: [
        { id: 'c1', label: 'Always after explanation', prediction: 'Testing first is unfair.', collision: 'Pre-check often surfaces misconceptions earlier and sharpens teaching focus.', blindspot: 'single-path-bias', challengePrompt: 'Design a low-anxiety pre-check flow for this topic.' },
        { id: 'c2', label: 'Always before explanation', prediction: 'Diagnosis must come first.', collision: 'For unfamiliar topics, pre-check can produce noisy guesses.', blindspot: 'model-overtrust', challengePrompt: 'Define when pre-check-first is valid for this classroom.' },
        { id: 'c3', label: 'Switch by familiarity', prediction: 'Use pre-check for familiar concepts and post-check for new ones.', collision: 'Familiarity-based routing usually improves both diagnostic precision and learning experience.', blindspot: 'engagement-illusion', challengePrompt: 'Split current concepts into pre-check-first vs post-check-first groups.' },
      ],
      collisionCards: [
        { title: 'Evidence 1', body: 'Pre-check acts like a misconception scanner.' },
        { title: 'Evidence 2', body: 'Post-check acts like a mastery checkpoint.' },
        { title: 'Evidence 3', body: 'Mixed sequencing works better for mixed-level learners.' },
      ],
    },
  ],
  'es-ES': [
    {
      id: 'agent-density',
      topic: 'Densidad de Agentes',
      hook: 'Mas roles de IA siempre mejoran el aprendizaje?',
      context: 'Mas interaccion no siempre significa mejor transferencia.',
      options: [
        { id: 'a1', label: 'Si, siempre', prediction: 'Mas interaccion = mejor resultado.', collision: 'La atencion suele fragmentarse con cambios frecuentes.', blindspot: 'engagement-illusion', challengePrompt: 'Compara una clase con 2 agentes y otra con 4 agentes.' },
        { id: 'a2', label: 'No, menos es mejor', prediction: 'Menos roles garantizan profundidad.', collision: 'Muy pocos roles reducen la activacion de preguntas.', blindspot: 'single-path-bias', challengePrompt: 'Propone una combinacion minima de agentes con profundidad y preguntas activas.' },
        { id: 'a3', label: 'Depende del ritmo', prediction: 'El ritmo de cambio importa mas que el numero.', collision: 'Reglas claras de cambio reducen efectos negativos.', blindspot: 'model-overtrust', challengePrompt: 'Genera un protocolo de cambio de agentes con senales de fallo.' },
      ],
      collisionCards: [
        { title: 'Evidencia 1', body: 'Hablar mas no significa comprender mejor.' },
        { title: 'Evidencia 2', body: 'La reconstruccion mejora mas con buen ritmo que con mas roles.' },
        { title: 'Evidencia 3', body: 'Las preguntas por capas hacen util un modelo multiagente.' },
      ],
    },
    {
      id: 'support-mode',
      topic: 'Modo de Apoyo',
      hook: 'El modo de apoyo siempre ralentiza?',
      context: 'Reduce estimulos y ordena pasos, pero la velocidad no lo es todo.',
      options: [
        { id: 'b1', label: 'Si, usar poco', prediction: 'Menos velocidad = menos eficiencia.', collision: 'Puede mejorar estabilidad y reducir retrabajo.', blindspot: 'speed-bias', challengePrompt: 'Compara finalizacion inicial y retrabajo entre modos.' },
        { id: 'b2', label: 'Siempre encendido', prediction: 'Maxima estabilidad siempre gana.', collision: 'Un solo ritmo puede limitar el progreso por niveles.', blindspot: 'single-path-bias', challengePrompt: 'Crea una politica por fases para alternar entre modos.' },
        { id: 'b3', label: 'Cambiar por tarea', prediction: 'Dificil con apoyo, refuerzo en estandar.', collision: 'La conmutacion dinamica suele equilibrar dominio y eficiencia.', blindspot: 'model-overtrust', challengePrompt: 'Genera un horario de cambio de modo para esta clase.' },
      ],
      collisionCards: [
        { title: 'Evidencia 1', body: 'Ir mas lento puede ahorrar tiempo total despues.' },
        { title: 'Evidencia 2', body: 'El valor del apoyo es la estabilidad, no la velocidad bruta.' },
        { title: 'Evidencia 3', body: 'Las estrategias por tramos encajan mejor con la clase real.' },
      ],
    },
    {
      id: 'quiz-timing',
      topic: 'Momento del Quiz',
      hook: 'Quiz rapido antes o despues de explicar?',
      context: 'Antes revela errores; despues valida dominio.',
      options: [
        { id: 'c1', label: 'Siempre despues', prediction: 'Evaluar antes es injusto.', collision: 'Evaluar antes puede revelar errores clave desde el inicio.', blindspot: 'single-path-bias', challengePrompt: 'Disena un flujo de evaluacion previa con baja ansiedad.' },
        { id: 'c2', label: 'Siempre antes', prediction: 'Diagnosticar primero siempre.', collision: 'En temas nuevos puede generar ruido por adivinacion.', blindspot: 'model-overtrust', challengePrompt: 'Define cuando conviene empezar con evaluacion previa.' },
        { id: 'c3', label: 'Segun familiaridad', prediction: 'Antes en conceptos conocidos, despues en conceptos nuevos.', collision: 'Esta ruta suele mejorar precision y experiencia.', blindspot: 'engagement-illusion', challengePrompt: 'Clasifica conceptos actuales en pre-quiz y post-quiz.' },
      ],
      collisionCards: [
        { title: 'Evidencia 1', body: 'El pre-quiz detecta malentendidos temprano.' },
        { title: 'Evidencia 2', body: 'El post-quiz valida consolidacion.' },
        { title: 'Evidencia 3', body: 'La secuencia mixta funciona mejor con grupos heterogeneos.' },
      ],
    },
  ],
};

const EXPLORE_THEME_BACKGROUNDS: Record<ThemeId | 'dark' | 'classic', {
  page: string;
  glowLeft: string;
  glowRight: string;
  panel: string;
  panelMuted: string;
  card: string;
  cardStrong: string;
  input: string;
  line: string;
  text: string;
  textMuted: string;
  choiceZone: string;
  choiceZoneStrong: string;
  choiceBorder: string;
  choiceActive: string;
  choiceActiveBorder: string;
  choiceActiveText: string;
}> = {
  vivid: {
    page: 'linear-gradient(135deg, #fff7e8 0%, #ffe8ad 46%, #dcfce7 100%)',
    glowLeft: 'rgba(255, 138, 61, 0.30)',
    glowRight: 'rgba(45, 212, 191, 0.22)',
    panel: 'rgba(255, 253, 247, 0.92)',
    panelMuted: 'rgba(255, 246, 218, 0.92)',
    card: 'rgba(255, 250, 240, 0.94)',
    cardStrong: 'rgba(255, 239, 186, 0.9)',
    input: 'rgba(255, 253, 247, 0.96)',
    line: 'rgba(180, 83, 9, 0.2)',
    text: '#2f1e10',
    textMuted: '#5f3b1e',
    choiceZone: 'rgba(250, 204, 21, 0.18)',
    choiceZoneStrong: 'rgba(249, 115, 22, 0.18)',
    choiceBorder: 'rgba(249, 115, 22, 0.42)',
    choiceActive: 'linear-gradient(135deg, #ff8a3d 0%, #facc15 100%)',
    choiceActiveBorder: '#f97316',
    choiceActiveText: '#3b1b05',
  },
  dark: {
    page: 'linear-gradient(180deg, #07111f 0%, #0b1526 48%, #0f172a 100%)',
    glowLeft: 'rgba(59, 130, 246, 0.2)',
    glowRight: 'rgba(6, 182, 212, 0.14)',
    panel: 'rgba(12, 23, 40, 0.94)',
    panelMuted: 'rgba(18, 32, 54, 0.94)',
    card: 'rgba(14, 27, 46, 0.96)',
    cardStrong: 'rgba(20, 36, 60, 0.98)',
    input: 'rgba(9, 19, 34, 0.98)',
    line: 'rgba(148, 163, 184, 0.22)',
    text: 'rgba(248, 250, 252, 0.98)',
    textMuted: 'rgba(226, 232, 240, 0.9)',
    choiceZone: 'rgba(255, 170, 92, 0.1)',
    choiceZoneStrong: 'rgba(255, 170, 92, 0.16)',
    choiceBorder: 'rgba(255, 149, 58, 0.44)',
    choiceActive: 'linear-gradient(135deg, #ffb15b 0%, #ff8a1f 100%)',
    choiceActiveBorder: '#ff8a1f',
    choiceActiveText: '#2f1603',
  },
  classic: {
    page: 'linear-gradient(180deg, #f3e6c8 0%, #ead7af 48%, #e1cca1 100%)',
    glowLeft: 'rgba(126, 83, 32, 0.18)',
    glowRight: 'rgba(77, 106, 89, 0.14)',
    panel: 'rgba(251, 242, 220, 0.96)',
    panelMuted: 'rgba(239, 225, 195, 0.98)',
    card: 'rgba(247, 235, 207, 0.96)',
    cardStrong: 'rgba(229, 210, 172, 0.98)',
    input: 'rgba(255, 248, 231, 0.98)',
    line: 'rgba(82, 56, 32, 0.20)',
    text: '#332719',
    textMuted: '#6f5d43',
    choiceZone: 'rgba(126, 83, 32, 0.10)',
    choiceZoneStrong: 'rgba(126, 83, 32, 0.16)',
    choiceBorder: 'rgba(82, 56, 32, 0.34)',
    choiceActive: 'linear-gradient(135deg, #7e5320 0%, #a17635 100%)',
    choiceActiveBorder: '#7e5320',
    choiceActiveText: '#fbf2dc',
  },
  'high-contrast': {
    page: '#ffffff',
    glowLeft: 'transparent',
    glowRight: 'transparent',
    panel: '#ffffff',
    panelMuted: '#ffffff',
    card: '#ffffff',
    cardStrong: '#ffffff',
    input: '#ffffff',
    line: '#000000',
    text: '#000000',
    textMuted: '#000000',
    choiceZone: '#ffffff',
    choiceZoneStrong: '#ffffff',
    choiceBorder: '#000000',
    choiceActive: '#000000',
    choiceActiveBorder: '#000000',
    choiceActiveText: '#ffffff',
  },
};

export default function ExplorePage() {
  const { themeId } = useThemeStore();
  const { isReady, language } = useUiPreferences();
  const resolvedLanguage: UiLanguage = isReady ? language : 'zh-CN';
  const copy = COPY[resolvedLanguage];
  const scenarios = SCENARIOS[resolvedLanguage];
  const tagLabels = TAG_LABELS[resolvedLanguage];

  const [recentClassrooms, setRecentClassrooms] = useState<DemoClassroom[]>([]);
  const [activeClassroomId, setActiveClassroomId] = useState<string | null>(null);
  const [activeScenarioId, setActiveScenarioId] = useState(scenarios[0]?.id ?? null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [counterHypothesis, setCounterHypothesis] = useState('');
  const [classroomStatus, setClassroomStatus] = useState<StoredExploreFingerprint['classroomStatus'] | null>(null);
  const [healingStatus, setHealingStatus] = useState<StoredExploreFingerprint['healingStatus'] | null>(null);
  const [derivationStepIndex, setDerivationStepIndex] = useState(3);
  const [isDerivationAnimating, setIsDerivationAnimating] = useState(false);
  const derivationTimersRef = useRef<number[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const session = loadGenerationSession();
    const recents = loadRecentClassrooms();

    const stored = window.localStorage.getItem(EXPLORE_FINGERPRINT_STORAGE_KEY);
    let storedState: Partial<StoredExploreFingerprint> | null = null;

    if (stored) {
      try {
        storedState = JSON.parse(stored) as Partial<StoredExploreFingerprint>;
      } catch {
        window.localStorage.removeItem(EXPLORE_FINGERPRINT_STORAGE_KEY);
      }
    }

    queueMicrotask(() => {
      setRecentClassrooms(recents);
      setActiveClassroomId(session?.classroomId ?? recents[0]?.id ?? null);

      if (!storedState) return;

      if (storedState.selectedOptions && typeof storedState.selectedOptions === 'object') {
        setSelectedOptions(storedState.selectedOptions as Record<string, string>);
      }
      if (typeof storedState.counterHypothesis === 'string') {
        setCounterHypothesis(storedState.counterHypothesis);
      }
      if (typeof storedState.scenarioId === 'string') {
        setActiveScenarioId(storedState.scenarioId);
      }
      if (storedState.classroomStatus) {
        setClassroomStatus(storedState.classroomStatus);
      }
      if (storedState.healingStatus) {
        setHealingStatus(storedState.healingStatus);
      } else if (storedState.classroomStatus) {
        setHealingStatus(deriveExploreHealingStatus(storedState.classroomStatus));
      }
    });
  }, []);

  useEffect(() => {
    if (!activeScenarioId && scenarios.length > 0) {
      queueMicrotask(() => setActiveScenarioId(scenarios[0].id));
    }
  }, [activeScenarioId, scenarios]);

  useEffect(() => () => {
    derivationTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    derivationTimersRef.current = [];
  }, []);

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.background;
    const prevBodyBg = document.body.style.background;
    const mainContent = document.getElementById('main-content');
    const prevMainContentBg = mainContent?.style.background ?? '';
    const vividMode = themeId === 'vivid';
    const classicMode = (themeId as string) === 'classic';
    const highContrastMode = themeId === 'high-contrast';
    const shellBg = vividMode ? '#fff7e8' : classicMode ? '#efe1c3' : highContrastMode ? '#000000' : '#1a1a1e';
    const bodyBg = vividMode
      ? 'linear-gradient(135deg, #fff7e8 0%, #ffe8ad 48%, #dcfce7 100%)'
      : classicMode
        ? 'radial-gradient(ellipse at 8% 0%, rgba(126, 83, 32, 0.12) 0%, transparent 45%), '
          + 'radial-gradient(ellipse at 92% 100%, rgba(77, 106, 89, 0.10) 0%, transparent 38%), '
          + 'linear-gradient(180deg, #f3e6c8 0%, #e8d4aa 100%)'
        : highContrastMode
          ? '#000000'
        : 'radial-gradient(ellipse at 8% 0%, rgba(201, 162, 39, 0.06) 0%, transparent 45%), '
        + 'radial-gradient(ellipse at 92% 100%, rgba(212, 175, 55, 0.04) 0%, transparent 38%), '
        + '#1a1a1e';
    document.documentElement.style.background = shellBg;
    document.body.style.background = bodyBg;
    if (mainContent) {
      mainContent.style.background = bodyBg;
    }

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

    // Delay: GlobalRouteGuide is Suspense-wrapped and may mount later
    const timer = window.setTimeout(() => {
      const rg = document.querySelector('.global-route-guide-shell') as HTMLElement | null;
      if (rg) applyRgDark(rg);
    }, 500);

    return () => {
      document.documentElement.style.background = prevHtmlBg;
      document.body.style.background = prevBodyBg;
      if (mainContent) {
        mainContent.style.background = prevMainContentBg;
      }
      window.clearTimeout(timer);
      const rg = document.querySelector('.global-route-guide-shell') as HTMLElement | null;
      if (rg) clearRgDark(rg);
    };
  }, [themeId]);

  const activeScenario = useMemo(
    () => scenarios.find((item) => item.id === activeScenarioId) ?? scenarios[0] ?? null,
    [activeScenarioId, scenarios],
  );

  const selectedOption = useMemo(() => {
    if (!activeScenario) return null;
    const optionId = selectedOptions[activeScenario.id];
    return activeScenario.options.find((option) => option.id === optionId) ?? null;
  }, [activeScenario, selectedOptions]);

  const answeredCount = Object.keys(selectedOptions).length;

  const blindspotStats = useMemo(() => {
    const counts: Record<ConflictTag, number> = {
      'model-overtrust': 0,
      'single-path-bias': 0,
      'speed-bias': 0,
      'engagement-illusion': 0,
    };

    for (const scenario of scenarios) {
      const optionId = selectedOptions[scenario.id];
      const option = scenario.options.find((item) => item.id === optionId);
      if (option) {
        counts[option.blindspot] += 1;
      }
    }

    return counts;
  }, [scenarios, selectedOptions]);

  const sortedBlindspots = useMemo(() => (
    Object.entries(blindspotStats)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => ({ tag: tag as ConflictTag, count }))
  ), [blindspotStats]);

  const mentorPrompt = selectedOption
    ? `${selectedOption.challengePrompt}${counterHypothesis.trim() ? `\n\n${copy.challengeInputLabel}: ${counterHypothesis.trim()}` : ''}`
    : copy.mentorPromptPlaceholder;
  const mentorPromptForQuery = selectedOption ? mentorPrompt : '';
  const classroomStatusCopy = resolvedLanguage === 'en-US'
    ? {
        title: 'Classroom loop status',
        entered: 'Entered classroom',
        engaged: 'Actively engaging',
        validated: 'Bias validated in class',
        questions: 'Questions',
        signals: 'Signals',
        scene: 'Current scene',
      }
    : resolvedLanguage === 'es-ES'
      ? {
          title: 'Estado del bucle en aula',
          entered: 'Aula iniciada',
          engaged: 'Participacion activa',
          validated: 'Sesgo validado en clase',
          questions: 'Preguntas',
          signals: 'Senales',
          scene: 'Escena actual',
        }
      : {
          title: '课堂验证状态',
          entered: '已进入课堂',
          engaged: '正在参与验证',
          validated: '已完成课堂验证',
          questions: '提问数',
          signals: '支持信号',
          scene: '当前场景',
        };
  const healingCopy = resolvedLanguage === 'en-US'
    ? {
        pending: 'Not tested yet',
        progress: 'Collecting counter-evidence',
        corrected: 'Likely corrected',
        followup: 'Needs more support',
        recommendation: {
          'enter-classroom': 'Enter classroom and validate this bias.',
          'ask-for-evidence': 'Ask Mentor Pal for a sharper evidence check.',
          'consolidate-with-mentor': 'Turn the corrected understanding into a reusable rule.',
          'slow-down-and-support': 'Return with support mode and split the challenge.',
        } satisfies Record<ExploreRecommendationKey, string>,
      }
    : resolvedLanguage === 'es-ES'
      ? {
          pending: 'Aun sin validar',
          progress: 'Recopilando contraevidencia',
          corrected: 'Parece corregido',
          followup: 'Necesita mas apoyo',
          recommendation: {
            'enter-classroom': 'Entra al aula y valida este sesgo.',
            'ask-for-evidence': 'Pide a Mentor Pal una verificacion mas clara.',
            'consolidate-with-mentor': 'Convierte la correccion en una regla reutilizable.',
            'slow-down-and-support': 'Vuelve con apoyo y divide el reto.',
          } satisfies Record<ExploreRecommendationKey, string>,
        }
      : {
          pending: '尚未验证',
          progress: '正在收集反证',
          corrected: '大概率已修正',
          followup: '仍需更多支持',
          recommendation: {
            'enter-classroom': '进课堂验证这条偏差。',
            'ask-for-evidence': '让 Mentor Pal 补一轮证据对照。',
            'consolidate-with-mentor': '把修正结论整理成可复用规则。',
            'slow-down-and-support': '切回支持模式，把挑战拆小。',
          } satisfies Record<ExploreRecommendationKey, string>,
        };
  const derivationSteps = useMemo(() => {
    if (!activeScenario) return [];
    return [
      {
        label: copy.derivationLocked,
        detail: activeScenario.context,
        hint: copy.derivationLockedHint,
      },
      {
        label: copy.derivationPredict,
        detail: selectedOption?.prediction || copy.choosePrediction,
        hint: copy.derivationPredictHint,
      },
      {
        label: copy.derivationCollision,
        detail: selectedOption?.collision || activeScenario.collisionCards[0]?.body || copy.noPrediction,
        hint: copy.derivationCollisionHint,
      },
      {
        label: copy.derivationRoute,
        detail: healingStatus
          ? healingCopy.recommendation[healingStatus.recommendationKey]
          : copy.launchMentor,
        hint: copy.derivationRouteHint,
      },
    ];
  }, [
    activeScenario,
    copy.derivationCollision,
    copy.derivationCollisionHint,
    copy.derivationLocked,
    copy.derivationLockedHint,
    copy.choosePrediction,
    copy.derivationPredict,
    copy.derivationPredictHint,
    copy.derivationRoute,
    copy.derivationRouteHint,
    copy.launchMentor,
    copy.noPrediction,
    healingCopy.recommendation,
    healingStatus,
    selectedOption,
  ]);
  const visibleDerivationCardIndex = isDerivationAnimating ? derivationStepIndex - 1 : 2;
  const derivationProgressPercent = derivationSteps.length > 0
    ? Math.round((((isDerivationAnimating ? Math.max(derivationStepIndex, 0) : derivationSteps.length - 1) + 1) / derivationSteps.length) * 100)
    : 0;
  const activeBlindspotLabel = selectedOption ? tagLabels[selectedOption.blindspot] : copy.blindspotEmpty;
  const activeHealingLabel = healingStatus
    ? (healingStatus.verdict === 'corrected'
      ? healingCopy.corrected
      : healingStatus.verdict === 'progress'
        ? healingCopy.progress
        : healingStatus.verdict === 'followup'
          ? healingCopy.followup
          : healingCopy.pending)
    : healingCopy.pending;
  const classroomParams = new URLSearchParams();
  if (activeScenario?.id) classroomParams.set('scenario', activeScenario.id);
  classroomParams.set('source', 'explore');
  const classroomHref = activeClassroomId ? `/classroom/${activeClassroomId}?${classroomParams.toString()}` : '/';
  const pblParams = new URLSearchParams(classroomParams.toString());
  pblParams.set('panel', 'pbl');
  const pblHref = activeClassroomId ? `/classroom/${activeClassroomId}?${pblParams.toString()}` : '/';
  const mentorParams = new URLSearchParams();
  if (activeScenario?.id) mentorParams.set('scenario', activeScenario.id);
  if (activeClassroomId) mentorParams.set('linkedClassroomId', activeClassroomId);
  if (mentorPromptForQuery) mentorParams.set('prompt', mentorPromptForQuery);
  mentorParams.set('source', 'explore');
  const mentorHref = `/mentor?${mentorParams.toString()}`;

  const pageBackground = EXPLORE_THEME_BACKGROUNDS[themeId];
  const explorePageStyle = {
    '--explore-page-bg': pageBackground.page,
    '--explore-page-glow-left': pageBackground.glowLeft,
    '--explore-page-glow-right': pageBackground.glowRight,
    '--explore-panel-bg': pageBackground.panel,
    '--explore-panel-muted-bg': pageBackground.panelMuted,
    '--explore-card-bg': pageBackground.card,
    '--explore-card-strong-bg': pageBackground.cardStrong,
    '--explore-input-bg': pageBackground.input,
    '--explore-line-color': pageBackground.line,
    '--explore-text-color': pageBackground.text,
    '--explore-text-muted': pageBackground.textMuted,
    '--explore-choice-zone-bg': pageBackground.choiceZone,
    '--explore-choice-zone-strong-bg': pageBackground.choiceZoneStrong,
    '--explore-choice-border': pageBackground.choiceBorder,
    '--explore-choice-active-bg': pageBackground.choiceActive,
    '--explore-choice-active-border': pageBackground.choiceActiveBorder,
    '--explore-choice-active-text': pageBackground.choiceActiveText,
  } as CSSProperties;
  const highContrastMode = themeId === 'high-contrast';
  const highContrastHeroTitleStyle: CSSProperties | undefined = highContrastMode
    ? { color: '#000000', WebkitTextFillColor: '#000000' }
    : undefined;
  const highContrastWhiteTextStyle: CSSProperties | undefined = highContrastMode
    ? { color: '#000000', WebkitTextFillColor: '#000000' }
    : undefined;
  const highContrastMutedTextStyle: CSSProperties | undefined = highContrastMode
    ? { color: '#000000', WebkitTextFillColor: '#000000' }
    : undefined;
  const highContrastEyebrowStyle: CSSProperties | undefined = highContrastMode
    ? { color: '#000000', WebkitTextFillColor: '#000000' }
    : undefined;
  const highContrastActiveTextStyle: CSSProperties | undefined = highContrastMode
    ? { color: '#000000', WebkitTextFillColor: '#000000' }
    : undefined;

  useEffect(() => {
    if (typeof window === 'undefined' || !activeScenario) return;
    let existingStatus: StoredExploreFingerprint['classroomStatus'] | undefined;
    let existingHealingStatus: StoredExploreFingerprint['healingStatus'] | undefined;
    const existingRaw = window.localStorage.getItem(EXPLORE_FINGERPRINT_STORAGE_KEY);
    if (existingRaw) {
      try {
        const parsed = JSON.parse(existingRaw) as Partial<StoredExploreFingerprint>;
        existingStatus = parsed.classroomStatus;
        existingHealingStatus = parsed.healingStatus;
      } catch {
        window.localStorage.removeItem(EXPLORE_FINGERPRINT_STORAGE_KEY);
      }
    }
    const nextHealingStatus = deriveExploreHealingStatus(existingStatus ?? null);
    const payload: StoredExploreFingerprint = {
      scenarioId: activeScenario.id,
      scenarioTopic: activeScenario.topic,
      selectedOptions,
      counterHypothesis,
      mentorPrompt: mentorPromptForQuery,
      blindspots: sortedBlindspots.map((item) => item.tag),
      linkedClassroomId: activeClassroomId,
      classroomStatus: existingStatus,
      healingStatus: existingStatus ? nextHealingStatus : existingHealingStatus ?? nextHealingStatus,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(EXPLORE_FINGERPRINT_STORAGE_KEY, JSON.stringify(payload));
    queueMicrotask(() => {
      setClassroomStatus(existingStatus ?? null);
      setHealingStatus(payload.healingStatus ?? null);
    });
  }, [activeClassroomId, activeScenario, counterHypothesis, mentorPromptForQuery, selectedOptions, sortedBlindspots]);

  const handleScenarioSelect = (scenarioId: string) => {
    derivationTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    derivationTimersRef.current = [];
    setActiveScenarioId(scenarioId);
    setIsDerivationAnimating(true);
    setDerivationStepIndex(0);

    [1, 2, 3].forEach((step, index) => {
      const timer = window.setTimeout(() => {
        setDerivationStepIndex(step);
      }, 320 + index * 300);
      derivationTimersRef.current.push(timer);
    });

    const finishTimer = window.setTimeout(() => {
      setDerivationStepIndex(3);
      setIsDerivationAnimating(false);
    }, 1320);
    derivationTimersRef.current.push(finishTimer);
  };

  return (
    <div className="explore-page ss-page" style={explorePageStyle}>
      <div className="explore-shell">
        <header className="explore-hero ss-hero" style={{ padding: '48px 0 36px' }}>
          <div className="ss-container" style={{ display: 'grid', gap: 24 }}>
          <div className="explore-hero__copy">
            <span className="ss-kicker" style={highContrastEyebrowStyle}>{copy.eyebrow}</span>
            <h1 className="ss-title" style={highContrastHeroTitleStyle}>{copy.title}</h1>
            <p className="ss-lead" style={highContrastMutedTextStyle}>{copy.subtitle}</p>
          </div>
          <div className="explore-hero__actions ss-actions" data-guide-focus="explore-workbench">
            <Link href={classroomHref} className="ss-btn ss-btn--primary explore-btn explore-btn--primary">
              {activeClassroomId ? copy.continueClassroom : copy.createClassroom}
            </Link>
            <Link href="/mentor" className="ss-btn ss-btn--quiet explore-btn">
              {copy.launchMentor}
            </Link>
          </div>
          <div className="explore-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
            <article className="ss-card explore-metric"><span>{copy.scenarioCount}</span><strong>{scenarios.length}</strong></article>
            <article className="ss-card explore-metric"><span>{copy.answeredCount}</span><strong>{answeredCount}</strong></article>
            <article className="ss-card explore-metric"><span>{copy.recentCount}</span><strong>{recentClassrooms.length}</strong></article>
          </div>
          </div>
        </header>

        {activeScenario ? (
          <>
            <section className="selection-stage">
              <div className="selection-stage__head">
                <div>
                  <span className="eyebrow" style={highContrastEyebrowStyle}>{copy.scenarioRail}</span>
                  <h2 style={highContrastWhiteTextStyle}>{activeScenario.hook}</h2>
                  <p style={highContrastMutedTextStyle}>{activeScenario.context}</p>
                </div>
                <div className="selection-stage__summary">
                  <span className="selection-pill">{copy.selectedTopicLabel} · {activeScenario.topic}</span>
                  <span className="selection-pill">{copy.choosePrediction} · {selectedOption?.label ?? copy.noPrediction}</span>
                </div>
              </div>

              <div className="scenario-rail scenario-rail--top">
                {scenarios.map((scenario, index) => (
                  <button
                    key={scenario.id}
                    type="button"
                    className={`scenario-chip${scenario.id === activeScenario?.id ? ' scenario-chip--active' : ''}${scenario.id === activeScenario?.id && isDerivationAnimating ? ' scenario-chip--animating' : ''}`}
                    onClick={() => handleScenarioSelect(scenario.id)}
                  >
                    <span className="scenario-chip__index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="scenario-chip__body">
                      <strong>{scenario.topic}</strong>
                      <small style={scenario.id === activeScenario?.id ? highContrastActiveTextStyle : undefined}>{scenario.hook}</small>
                    </span>
                  </button>
                ))}
              </div>

              <div className={`selection-derivation${isDerivationAnimating ? ' selection-derivation--animating' : ''}`}>
                <div className="selection-derivation__meta">
                  <span className="eyebrow">{copy.derivationTitle}</span>
                  <span>{derivationProgressPercent}%</span>
                </div>
                <div className="selection-derivation__track">
                  <span style={{ width: `${derivationProgressPercent}%` }} />
                </div>
                <div className="selection-derivation__steps">
                  {derivationSteps.map((step, index) => {
                    const isActive = derivationStepIndex === index;
                    const isComplete = derivationStepIndex > index || (!isDerivationAnimating && derivationStepIndex === 3);
                    return (
                      <span
                        key={step.label}
                        className={`selection-step${isActive ? ' selection-step--active' : ''}${isComplete ? ' selection-step--complete' : ''}`}
                      >
                        {step.label}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="prediction-list prediction-list--choices">
                {activeScenario.options.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`prediction-option${selectedOption?.id === option.id ? ' prediction-option--active' : ''}`}
                    onClick={() => setSelectedOptions((current) => ({ ...current, [activeScenario.id]: option.id }))}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.prediction}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="result-stage">
              <div className="result-stage__head">
                <div>
                  <span className="eyebrow" style={highContrastEyebrowStyle}>{copy.labLabel}</span>
                  <h2 style={highContrastWhiteTextStyle}>{copy.stepCollision}</h2>
                </div>
                <div className="result-stage__chips">
                  <span className="result-chip">{activeBlindspotLabel}</span>
                  <span className="result-chip">{activeHealingLabel}</span>
                </div>
              </div>

              <div className="lab-grid lab-grid--results">
                <section className={`lab-card lab-card--collision${visibleDerivationCardIndex < 1 ? ' lab-card--pending' : ''}${visibleDerivationCardIndex === 1 ? ' lab-card--current' : ''}${visibleDerivationCardIndex > 1 ? ' lab-card--linked' : ''}`}>
                    <div className="lab-card__trace">{copy.linkedResultLabel} · {activeScenario.topic}</div>
                    <h3 style={highContrastWhiteTextStyle}>{copy.stepCollision}</h3>
                    <p style={highContrastMutedTextStyle}>{copy.collisionLabel}</p>
                    <div className="collision-stack">
                      {activeScenario.collisionCards.map((card) => (
                        <article key={card.title} className="collision-card">
                          <strong>{card.title}</strong>
                          <p>{card.body}</p>
                        </article>
                      ))}
                    </div>
                    <div className="collision-result">
                      <strong>{selectedOption ? selectedOption.collision : copy.noPrediction}</strong>
                    </div>
                  </section>

                <section className={`lab-card lab-card--route${visibleDerivationCardIndex < 2 ? ' lab-card--pending' : ''}${visibleDerivationCardIndex === 2 ? ' lab-card--current' : ''}${visibleDerivationCardIndex > 2 ? ' lab-card--linked' : ''}`}>
                    <div className="lab-card__trace">{copy.linkedResultLabel} · {activeScenario.topic}</div>
                    <h3 style={highContrastWhiteTextStyle}>{copy.stepRoute}</h3>
                    <p style={highContrastMutedTextStyle}>{copy.blindspotLabel}</p>
                    <div className="blindspot-list">
                      {sortedBlindspots.length === 0 ? (
                        <span className="blindspot-empty">{copy.blindspotEmpty}</span>
                      ) : sortedBlindspots.map((item) => (
                        <span key={item.tag} className="blindspot-chip">{tagLabels[item.tag]} · {item.count}</span>
                      ))}
                    </div>

                    <div className="route-input-block">
                      <label className="mentor-input-label" htmlFor="counter-hypothesis">{copy.challengeInputLabel}</label>
                      <textarea
                        id="counter-hypothesis"
                        className="mentor-input"
                        value={counterHypothesis}
                        onChange={(event) => setCounterHypothesis(event.target.value)}
                        placeholder={copy.challengeInputHint}
                        rows={3}
                      />
                    </div>

                    <div className="mentor-prompt-box">
                      <span>{copy.mentorPromptLabel}</span>
                      <p>{mentorPrompt}</p>
                    </div>

                    {classroomStatus ? (
                      <div className="mentor-prompt-box">
                        <span>{classroomStatusCopy.title}</span>
                        <p>
                          {(classroomStatus.stage === 'validated'
                            ? classroomStatusCopy.validated
                            : classroomStatus.stage === 'engaged'
                              ? classroomStatusCopy.engaged
                              : classroomStatusCopy.entered)}
                          {' · '}
                          {classroomStatusCopy.scene}: {classroomStatus.sceneTitle || '-'}
                          {' · '}
                          {classroomStatusCopy.questions}: {classroomStatus.questionCount}
                          {' · '}
                          {classroomStatusCopy.signals}: {classroomStatus.supportSignalCount}
                        </p>
                      </div>
                    ) : null}

                    {healingStatus ? (
                      <div className="mentor-prompt-box">
                        <span>{copy.healingTitle}</span>
                        <p>
                          {healingStatus.verdict === 'corrected'
                            ? healingCopy.corrected
                            : healingStatus.verdict === 'progress'
                              ? healingCopy.progress
                              : healingStatus.verdict === 'followup'
                                ? healingCopy.followup
                                : healingCopy.pending}
                          {' · '}
                          {copy.nextStepLabel}: {healingCopy.recommendation[healingStatus.recommendationKey]}
                        </p>
                      </div>
                    ) : null}

                    <div className="route-actions">
                      <Link href={classroomHref} className="explore-btn explore-btn--primary">{copy.launchClassroom}</Link>
                      <Link href={pblHref} className="explore-btn">{copy.launchPbl}</Link>
                      <Link href={mentorHref} className="explore-btn">{copy.launchMentor}</Link>
                    </div>
                </section>
              </div>
            </section>
          </>
        ) : null}
      </div>

      <style jsx>{`
        .explore-page {
          min-height: 100dvh;
          width: 100%;
          padding: 0 0 48px;
          color: var(--explore-text-color);
          background: var(--explore-page-bg);
        }

        .explore-page h1,
        .explore-page h2,
        .explore-page h3,
        .explore-page strong,
        .explore-page label,
        .explore-page button,
        .explore-page textarea {
          color: var(--explore-text-color);
        }

        .explore-shell {
          width: var(--chrome-shell-width, min(1540px, calc(100vw - 40px)));
          margin: var(--page-panel-gap, var(--chrome-stack-gap, clamp(8px, 1vw, 12px))) auto 0;
          display: grid;
          gap: 22px;
        }

        .explore-hero,
        .explore-panel {
          border: 0;
          border-radius: 26px;
          background: transparent;
          box-shadow: none;
        }

        .explore-hero {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 16px;
          padding: 24px;
          align-items: end;
        }

        .explore-hero__copy {
          display: grid;
          gap: 10px;
        }

        .explore-hero__copy h1,
        .lab-topic h2,
        .collision-result strong,
        .mentor-prompt-box p {
          margin: 0;
        }

        .explore-hero__copy h1 {
          font-size: clamp(2rem, 4vw, 3.2rem);
          letter-spacing: -0.04em;
        }

        .explore-hero__copy p,
        .lab-topic p,
        .prediction-option span,
        .collision-card p,
        .blindspot-empty,
        .mentor-input::placeholder {
          color: var(--explore-text-muted);
          margin: 0;
        }

        .explore-hero__actions {
          display: flex;
          gap: 12px;
          flex-wrap: wrap;
          justify-content: end;
        }

        .explore-metrics {
          grid-column: 1 / -1;
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }

        .explore-metric {
          display: grid;
          gap: 4px;
          padding: 12px 14px;
          border-radius: 14px;
          border: 0;
          background: var(--explore-panel-muted-bg);
          color: var(--explore-text-color);
        }

        .explore-metric strong {
          font-size: 1.5rem;
          line-height: 1;
        }

        .scenario-rail,
        .lab-grid,
        .prediction-list,
        .collision-stack,
        .route-actions {
          display: grid;
          gap: 12px;
        }

        .selection-stage,
        .result-stage {
          display: grid;
          gap: 14px;
          background: transparent;
          box-shadow: none;
        }

        .selection-stage {
          padding: 20px;
          border-radius: 28px;
          border: 0;
          background: transparent;
          box-shadow: none;
        }

        .selection-stage__head,
        .result-stage__head {
          display: flex;
          align-items: end;
          justify-content: space-between;
          gap: 16px;
        }

        .selection-stage__head h2,
        .result-stage__head h2 {
          margin: 4px 0 0;
          color: var(--explore-choice-active-border);
        }

        .selection-stage__head p {
          margin: 8px 0 0;
          color: var(--explore-text-muted);
        }

        .selection-stage__summary,
        .result-stage__chips {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          justify-content: end;
        }

        .selection-pill,
        .result-chip {
          display: inline-flex;
          align-items: center;
          min-height: 34px;
          padding: 0 14px;
          border-radius: 999px;
          border: 1px solid var(--explore-choice-border);
          background: color-mix(in srgb, var(--explore-card-bg) 84%, var(--explore-choice-zone-strong-bg) 16%);
          color: var(--explore-text-color);
          font-size: 0.88rem;
          font-weight: 700;
        }

        .scenario-rail--top,
        .prediction-list--choices {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .selection-derivation {
          display: grid;
          gap: 10px;
          padding: 14px 16px;
          border-radius: 18px;
          border: 1px solid color-mix(in srgb, var(--explore-choice-border) 78%, transparent);
          background: color-mix(in srgb, var(--explore-card-bg) 78%, var(--explore-choice-zone-strong-bg) 22%);
        }

        .selection-derivation__meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          color: var(--explore-text-muted);
          font-weight: 700;
        }

        .selection-derivation__track {
          height: 8px;
          border-radius: 999px;
          background: color-mix(in srgb, var(--explore-choice-active-border) 22%, transparent);
          overflow: hidden;
        }

        .selection-derivation__track span {
          display: block;
          height: 100%;
          border-radius: inherit;
          background: var(--explore-choice-active-bg);
          box-shadow: 0 0 16px color-mix(in srgb, var(--explore-choice-active-border) 34%, transparent);
        }

        .selection-derivation__steps {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .selection-step {
          display: inline-flex;
          align-items: center;
          min-height: 28px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px dashed var(--explore-choice-border);
          color: var(--explore-text-muted);
          font-size: 0.8rem;
          font-weight: 700;
          background: color-mix(in srgb, var(--explore-card-bg) 86%, var(--explore-choice-zone-bg) 14%);
        }

        .selection-step--complete,
        .selection-step--active {
          border-style: solid;
          border-color: var(--explore-choice-active-border);
          color: var(--explore-choice-active-text);
          background: var(--explore-choice-active-bg);
        }

        .scenario-chip {
          width: 100%;
          display: flex;
          gap: 10px;
          padding: 12px;
          border-radius: 14px;
          border: 1px solid var(--explore-choice-border);
          background: color-mix(in srgb, var(--explore-card-bg) 82%, var(--explore-choice-zone-strong-bg) 18%);
          text-align: left;
          cursor: pointer;
          color: var(--explore-text-color);
          transition: transform 220ms ease, border-color 220ms ease, background 220ms ease, box-shadow 220ms ease;
        }

        .scenario-chip--active {
          border: 2px solid var(--explore-choice-active-border);
          background: var(--explore-choice-active-bg);
          color: var(--explore-choice-active-text);
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--explore-choice-active-border) 12%, transparent), 0 2px 8px rgba(0, 0, 0, 0.06);
          transform: translateY(-2px);
        }

        .scenario-chip--active .scenario-chip__body small,
        .scenario-chip--active .scenario-chip__index {
          color: var(--explore-choice-active-border);
          border-color: color-mix(in srgb, var(--explore-choice-active-border) 30%, transparent);
          background: color-mix(in srgb, var(--explore-choice-active-border) 10%, transparent);
        }

        .scenario-chip--animating {
          animation: scenario-chip-pulse 1.2s ease;
        }

        .scenario-chip__index {
          width: 30px;
          height: 30px;
          border-radius: 999px;
          border: 1px solid var(--explore-line-color);
          color: var(--explore-text-muted);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex: 0 0 auto;
        }

        .scenario-chip__body {
          min-width: 0;
          display: grid;
          gap: 4px;
        }

        .scenario-chip__body small,
        .lab-card > p,
        .mentor-prompt-box span {
          color: var(--explore-text-muted);
        }

        .lab-card__trace {
          display: inline-flex;
          align-items: center;
          min-height: 28px;
          width: fit-content;
          max-width: 100%;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid color-mix(in srgb, var(--brand) 22%, var(--line) 78%);
          background: color-mix(in srgb, var(--surface) 86%, var(--brand-soft) 14%);
          color: #8b7355;
          font-size: 12px;
          font-weight: 700;
        }

        .lab-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
          align-items: start;
        }

        .lab-grid--results {
          grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
          align-items: stretch;
          --result-block-height: 132px;
        }

        .lab-card {
          display: grid;
          gap: 10px;
          padding: 14px;
          border-radius: 16px;
          border: 0;
          background: var(--explore-card-bg);
          min-height: 100%;
          color: var(--explore-text-color);
          transition: transform 320ms ease, opacity 320ms ease, border-color 320ms ease, box-shadow 320ms ease, background 320ms ease;
        }

        .lab-grid--results > .lab-card {
          min-height: 0;
          align-content: start;
        }

        .lab-grid--results > .lab-card > h3,
        .lab-grid--results > .lab-card > p {
          min-height: 1.55em;
        }

        .lab-card--collision .collision-stack {
          grid-template-rows: repeat(3, minmax(var(--result-block-height), 1fr));
        }

        .lab-card--collision .collision-card,
        .lab-card--collision .collision-result,
        .lab-card--route .blindspot-list,
        .lab-card--route .route-input-block,
        .lab-card--route .mentor-prompt-box {
          box-sizing: border-box;
          min-height: var(--result-block-height);
        }

        .lab-card--route > :is(.blindspot-list, .route-input-block, .mentor-prompt-box) {
          margin-bottom: 2px;
        }

        .lab-card--route > .mentor-prompt-box {
          margin-bottom: 0;
        }

        .lab-card--pending {
          opacity: 0.38;
          transform: translateY(18px) scale(0.985);
        }

        .lab-card--current {
          opacity: 1;
          transform: translateY(0) scale(1);
          border-color: color-mix(in srgb, var(--brand) 44%, var(--line) 56%);
          box-shadow: 0 20px 44px rgba(37, 99, 235, 0.14);
          background: color-mix(in srgb, var(--surface) 88%, var(--brand-soft) 12%);
        }

        .lab-card--current h3,
        .lab-card--current .prediction-option strong,
        .lab-card--current .collision-card strong,
        .lab-card--current .mentor-input-label,
        .lab-card--current .blindspot-chip,
        .lab-card--current p,
        .lab-card--current span,
        .lab-card--current label,
        .lab-card--current a {
          color: var(--explore-choice-active-border) !important;
        }

        .lab-card--current .lab-card__trace {
          color: var(--explore-text-muted) !important;
        }

        .lab-card--linked {
          opacity: 1;
          border-color: color-mix(in srgb, var(--brand) 26%, var(--line) 74%);
          background: var(--explore-card-strong-bg);
        }

        .lab-card h3,
        .prediction-option strong,
        .collision-card strong,
        .mentor-input-label,
        .blindspot-chip {
          margin: 0;
          color: var(--explore-text-color);
        }

        .lab-card__trace {
          margin-bottom: 2px;
        }

        .prediction-option {
          display: grid;
          gap: 4px;
          text-align: left;
          padding: 14px;
          border-radius: 16px;
          border: 1px solid var(--explore-choice-border);
          background: color-mix(in srgb, var(--explore-card-bg) 82%, var(--explore-choice-zone-strong-bg) 18%);
          cursor: pointer;
          color: var(--explore-text-color);
          box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.04);
        }

        .prediction-option--active {
          border-color: var(--explore-choice-active-border);
          background: var(--explore-choice-active-bg);
          color: var(--explore-choice-active-text);
          box-shadow: 0 18px 34px color-mix(in srgb, var(--explore-choice-active-border) 22%, transparent);
        }

        .prediction-option--active span,
        .prediction-option--active strong {
          color: var(--explore-choice-active-text);
        }

        .collision-card,
        .collision-result,
        .mentor-prompt-box {
          padding: 10px 12px;
          border-radius: 12px;
          border: 1px solid var(--explore-line-color);
          background: var(--explore-card-strong-bg);
          display: grid;
          gap: 6px;
          color: var(--explore-text-color);
        }

        .blindspot-list {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .lab-card--route .blindspot-list,
        .route-input-block {
          align-items: center;
          padding: 10px 12px;
          border: 1px solid var(--explore-line-color);
          border-radius: 12px;
          background: var(--explore-card-strong-bg);
        }

        .blindspot-chip {
          display: inline-flex;
          align-items: center;
          min-height: 32px;
          padding: 0 10px;
          border-radius: 999px;
          border: 1px solid var(--explore-line-color);
          background: var(--explore-card-strong-bg);
          color: var(--explore-text-color);
        }

        .mentor-input-label {
          font-size: 0.85rem;
          color: var(--explore-text-color);
        }

        .route-input-block {
          display: grid;
          grid-template-rows: auto minmax(0, 1fr);
          gap: 8px;
          height: var(--result-block-height);
        }

        .mentor-input {
          width: 100%;
          min-height: 0 !important;
          height: 100%;
          box-sizing: border-box;
          resize: none;
          border-radius: 12px;
          border: 1px solid var(--explore-line-color);
          background: var(--explore-input-bg);
          color: var(--explore-text-color);
          padding: 10px 12px;
          font: inherit;
        }

        .explore-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 42px;
          padding: 0 16px;
          border-radius: 999px;
          border: 1px solid var(--explore-line-color);
          color: var(--explore-text-color);
          text-decoration: none;
          background: transparent;
          cursor: pointer;
        }

        .lab-card--current :global(.explore-btn),
        .lab-card--current :global([class*="explore-btn"]) {
          color: var(--explore-choice-active-border) !important;
          border-color: var(--explore-choice-border) !important;
        }

        .explore-btn--primary {
          color: var(--brand-contrast);
          border-color: var(--brand);
          background: var(--brand);
        }

        :global(html[data-theme="high-contrast"]) .explore-hero__copy h1,
        :global(html[data-theme="high-contrast"]) .selection-stage__head h2,
        :global(html[data-theme="high-contrast"]) .result-stage__head h2,
        :global(html[data-theme="high-contrast"]) .lab-card h3 {
          color: #000000 !important;
          -webkit-text-fill-color: #000000 !important;
        }

        :global(html[data-theme="high-contrast"]) .explore-hero__copy h1 {
          text-shadow: none !important;
        }

        :global(html[data-theme="high-contrast"]) .explore-hero__copy p,
        :global(html[data-theme="high-contrast"]) .selection-stage__head p,
        :global(html[data-theme="high-contrast"]) .scenario-chip__body small,
        :global(html[data-theme="high-contrast"]) .lab-card > p,
        :global(html[data-theme="high-contrast"]) .mentor-prompt-box span {
          color: #000000 !important;
          -webkit-text-fill-color: #000000 !important;
        }

        :global(html[data-theme="high-contrast"]) .scenario-chip__body,
        :global(html[data-theme="high-contrast"]) .scenario-chip__body strong,
        :global(html[data-theme="high-contrast"]) .scenario-chip__body small {
          background: transparent !important;
          background-image: none !important;
          border: 0 !important;
          box-shadow: none !important;
          outline: none !important;
        }

        :global(html[data-theme="high-contrast"]) .scenario-chip:not(.scenario-chip--active) .scenario-chip__body strong,
        :global(html[data-theme="high-contrast"]) .scenario-chip:not(.scenario-chip--active) .scenario-chip__body small {
          color: #000000 !important;
          -webkit-text-fill-color: #000000 !important;
        }

        :global(html[data-theme="high-contrast"]) .scenario-chip.scenario-chip--active .scenario-chip__body strong,
        :global(html[data-theme="high-contrast"]) .scenario-chip.scenario-chip--active .scenario-chip__body small {
          color: #ffffff !important;
          -webkit-text-fill-color: #ffffff !important;
        }

        :global(html[data-theme="high-contrast"] .plat-nav__search-input) {
          color: #000000 !important;
          -webkit-text-fill-color: #000000 !important;
        }

        :global(html[data-theme="high-contrast"] .plat-nav__search-input::placeholder) {
          color: #000000 !important;
          -webkit-text-fill-color: #000000 !important;
        }

        :global(html[data-theme="high-contrast"]),
        :global(html[data-theme="high-contrast"] body),
        :global(html[data-theme="high-contrast"] #main-content),
        :global(html[data-theme="high-contrast"] .global-route-guide-shell + #main-content),
        :global(html[data-theme="high-contrast"] .global-route-guide-shell + #main-content > .explore-page),
        :global(html[data-theme="high-contrast"] .explore-page),
        :global(html[data-theme="high-contrast"] .explore-page .explore-shell),
        :global(html[data-theme="high-contrast"] .explore-page .selection-stage),
        :global(html[data-theme="high-contrast"] .explore-page .result-stage) {
          background: #ffffff !important;
          background-image: none !important;
        }

        @media (max-width: 1180px) {
          .lab-grid,
          .explore-hero,
          .scenario-rail--top,
          .prediction-list--choices,
          .lab-grid--results {
            grid-template-columns: 1fr;
          }

          .explore-hero__actions {
            justify-content: start;
          }

          .selection-stage__head,
          .result-stage__head {
            flex-direction: column;
            align-items: stretch;
          }

          .selection-stage__summary,
          .result-stage__chips {
            justify-content: start;
          }
        }

        @media (max-width: 760px) {
          .explore-page {
            padding: 0 0 30px;
          }

          .explore-metrics {
            grid-template-columns: 1fr;
          }

          .explore-hero,
          .selection-stage,
          .result-stage {
            gap: 14px;
          }

          .selection-stage__summary,
          .result-stage__chips,
          .selection-derivation__steps {
            gap: 6px;
          }
        }

        @keyframes scenario-chip-pulse {
          0% {
            transform: translateY(-2px) scale(1);
          }
          40% {
            transform: translateY(-4px) scale(1.015);
          }
          100% {
            transform: translateY(-2px) scale(1);
          }
        }
      `}</style>
      <SubscribeFooter locale={resolvedLanguage} />
    </div>
  );
}
