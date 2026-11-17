'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CircleDot, Info, KeyRound, Link2, Mic, RotateCw, Sparkles } from 'lucide-react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import type {
  AssessmentEvidenceReport,
  AssessmentKind,
  AssessmentPlan,
} from '@/modules/assessment';
import styles from './assessment.module.css';

type Copy = {
  eyebrow: string;
  title: string;
  subtitle: string;
  kindLabel: string;
  kinds: Record<AssessmentKind, string>;
  kindHints: Record<AssessmentKind, string>;
  topicLabel: string;
  topicPlaceholder: string;
  outlineLabel: string;
  outlinePlaceholder: string;
  durationLabel: string;
  aiPolicyLabel: string;
  aiPolicies: Record<AssessmentPlan['aiPolicy'], string>;
  generate: string;
  generating: string;
  myList: string;
  emptyList: string;
  publish: string;
  close: string;
  studentLink: string;
  evidence: string;
  hideEvidence: string;
  roomCode: string;
  status: Record<AssessmentPlan['status'], string>;
  warningsTitle: string;
  aggregateTitle: string;
  participants: string;
  completion: string;
  declarationRate: string;
  medianMinutes: string;
  revisions: string;
  chain: string;
  chainOk: string;
  chainBroken: string;
  participantColumn: string;
  stepsColumn: string;
  minutesColumn: string;
  oralTitle: string;
  oralVerdicts: Record<'independent' | 'assisted' | 'unable' | 'absent', string>;
  oralNote: string;
  oralItemLabel: string;
  oralVerdictLabel: string;
  oralSave: string;
  oralSaved: string;
  loadFailed: string;
  generateFailed: string;
  noKeyNotice: string;
};

const COPY: Record<'zh-CN' | 'en-US' | 'es-ES', Copy> = {
  'zh-CN': {
    eyebrow: 'AI 抗性测评',
    title: '把考核搬回课堂：过程可见，AI 无法代劳',
    subtitle:
      '课后作业已经无法证明学生真的会了。这里生成随堂过程题、分步草稿链与口头追问清单，并把每一步的时间、修订与 AI 使用声明存成可交付的证据链。',
    kindLabel: '测评形态',
    kinds: { in_class_process: '随堂过程题', draft_chain: '分步草稿链', oral_probe: '口头追问清单' },
    kindHints: {
      in_class_process: '限时、无资料、现场复现推理，AI 插不上手。',
      draft_chain: '要求提交草稿、提示词记录与自我否决的理由。',
      oral_probe: '教师现场追问，逐题记录独立/辅助/不会/缺勤。',
    },
    topicLabel: '主题或知识点',
    topicPlaceholder: '例：极限与连续 / 牛顿第二定律 / 分数的意义',
    outlineLabel: '课程大纲（可选，越具体出越准）',
    outlinePlaceholder: '粘贴章节目标、例题或教材段落',
    durationLabel: '课堂可用时长（分钟）',
    aiPolicyLabel: 'AI 使用政策',
    aiPolicies: { forbidden: '本卷禁止使用 AI', disclose: '允许使用但必须声明', allowed_cite: '允许使用并需引用提示' },
    generate: '生成测评',
    generating: '正在出题…',
    myList: '我的测评',
    emptyList: '还没有测评。先生成一份，再发布给学生。',
    publish: '发布并生成房间码',
    close: '收卷',
    studentLink: '学生入口',
    evidence: '查看过程证据',
    hideEvidence: '收起证据',
    roomCode: '房间码',
    status: { draft: '草稿', published: '已发布', closed: '已收卷' },
    warningsTitle: '生成提示',
    aggregateTitle: '整体结论',
    participants: '参与人数',
    completion: '步骤完成率',
    declarationRate: 'AI 使用声明率',
    medianMinutes: '中位有效作答时长',
    revisions: '修订次数',
    chain: '证据链',
    chainOk: '完整',
    chainBroken: '已断裂',
    participantColumn: '学生',
    stepsColumn: '已交步骤',
    minutesColumn: '有效分钟',
    oralTitle: '口头追问记录',
    oralVerdicts: { independent: '独立答出', assisted: '需提示', unable: '答不出', absent: '缺勤' },
    oralNote: '现场观察备注',
    oralItemLabel: '追问的题目',
    oralVerdictLabel: '现场结论',
    oralSave: '记录追问',
    oralSaved: '已记录',
    loadFailed: '加载失败，请刷新页面重试。',
    generateFailed: '生成失败，请检查填写内容后重试。',
    noKeyNotice: '未配置模型 Key 时使用确定性模板出题，题目仍可直接在课堂上跑。',
  },
  'en-US': {
    eyebrow: 'AI-resistant assessment',
    title: 'Move the grade back into the classroom',
    subtitle:
      'Take-home work no longer proves understanding. Generate timed in-class reasoning, draft chains and oral probes, then keep every timestamp, revision and AI declaration as deliverable evidence.',
    kindLabel: 'Format',
    kinds: { in_class_process: 'In-class process items', draft_chain: 'Draft chain', oral_probe: 'Oral probe list' },
    kindHints: {
      in_class_process: 'Timed, closed-notes, reproduce the reasoning live.',
      draft_chain: 'Collect drafts, prompt logs and what the student rejected.',
      oral_probe: 'Teacher records independent / assisted / unable / absent per item.',
    },
    topicLabel: 'Topic or concept',
    topicPlaceholder: 'e.g. limits and continuity / Newton’s second law',
    outlineLabel: 'Outline (optional, more detail = better items)',
    outlinePlaceholder: 'Paste chapter goals, worked examples or textbook passages',
    durationLabel: 'Class budget (minutes)',
    aiPolicyLabel: 'AI policy',
    aiPolicies: { forbidden: 'AI not allowed', disclose: 'AI allowed with declaration', allowed_cite: 'AI allowed, prompts cited' },
    generate: 'Generate assessment',
    generating: 'Writing items…',
    myList: 'My assessments',
    emptyList: 'Nothing yet. Generate one, then publish it to students.',
    publish: 'Publish and get a room code',
    close: 'Close submissions',
    studentLink: 'Student entry',
    evidence: 'View process evidence',
    hideEvidence: 'Hide evidence',
    roomCode: 'Room code',
    status: { draft: 'Draft', published: 'Published', closed: 'Closed' },
    warningsTitle: 'Generation notes',
    aggregateTitle: 'Aggregate',
    participants: 'Participants',
    completion: 'Step completion',
    declarationRate: 'AI declaration rate',
    medianMinutes: 'Median active minutes',
    revisions: 'Revisions',
    chain: 'Evidence chain',
    chainOk: 'intact',
    chainBroken: 'broken',
    participantColumn: 'Student',
    stepsColumn: 'Steps',
    minutesColumn: 'Active min',
    oralTitle: 'Oral probe record',
    oralVerdicts: { independent: 'Independent', assisted: 'Prompted', unable: 'Unable', absent: 'Absent' },
    oralNote: 'What you saw live',
    oralItemLabel: 'Prompt',
    oralVerdictLabel: 'Verdict',
    oralSave: 'Save probe',
    oralSaved: 'Saved',
    loadFailed: 'Could not load. Refresh and try again.',
    generateFailed: 'Could not generate. Check the fields and retry.',
    noKeyNotice: 'Without a model key the deterministic template is used — items are still classroom-ready.',
  },
  'es-ES': {
    eyebrow: 'Evaluación resistente a la IA',
    title: 'Devuelve la nota al aula',
    subtitle:
      'El trabajo para casa ya no demuestra comprensión. Genera ítems en clase, cadenas de borradores y defensas orales, y conserva cada marca de tiempo como evidencia entregable.',
    kindLabel: 'Formato',
    kinds: { in_class_process: 'Ítems de proceso en clase', draft_chain: 'Cadena de borradores', oral_probe: 'Sonda oral' },
    kindHints: {
      in_class_process: 'Con tiempo límite, sin apuntes, reproduciendo el razonamiento.',
      draft_chain: 'Reclama borradores, registro de prompts y lo que se descartó.',
      oral_probe: 'El docente registra independiente / asistido / no puede / ausente.',
    },
    topicLabel: 'Tema o concepto',
    topicPlaceholder: 'ej. límites y continuidad / segunda ley de Newton',
    outlineLabel: 'Programa (opcional, mejora los ítems)',
    outlinePlaceholder: 'Pega objetivos de capítulo o ejemplos resueltos',
    durationLabel: 'Tiempo de clase (minutos)',
    aiPolicyLabel: 'Política de IA',
    aiPolicies: { forbidden: 'IA no permitida', disclose: 'IA permitida con declaración', allowed_cite: 'IA permitida citando prompts' },
    generate: 'Generar evaluación',
    generating: 'Redactando ítems…',
    myList: 'Mis evaluaciones',
    emptyList: 'Aún no hay nada. Genera una y publícala.',
    publish: 'Publicar y obtener código',
    close: 'Cerrar entregas',
    studentLink: 'Acceso estudiante',
    evidence: 'Ver evidencia de proceso',
    hideEvidence: 'Ocultar evidencia',
    roomCode: 'Código de sala',
    status: { draft: 'Borrador', published: 'Publicada', closed: 'Cerrada' },
    warningsTitle: 'Avisos de generación',
    aggregateTitle: 'Resumen',
    participants: 'Participantes',
    completion: 'Pasos completados',
    declarationRate: 'Declaración de IA',
    medianMinutes: 'Minutos activos (mediana)',
    revisions: 'Revisiones',
    chain: 'Cadena de evidencia',
    chainOk: 'intacta',
    chainBroken: 'rotta',
    participantColumn: 'Estudiante',
    stepsColumn: 'Pasos',
    minutesColumn: 'Min. activos',
    oralTitle: 'Registro de sonda oral',
    oralVerdicts: { independent: 'Independiente', assisted: 'Con ayuda', unable: 'No puede', absent: 'Ausente' },
    oralNote: 'Qué observaste en vivo',
    oralItemLabel: 'Pregunta',
    oralVerdictLabel: 'Resultado',
    oralSave: 'Guardar sonda',
    oralSaved: 'Guardado',
    loadFailed: 'No se pudo cargar. Recarga la página.',
    generateFailed: 'No se pudo generar. Revisa los campos.',
    noKeyNotice: 'Sin clave de modelo se usa la plantilla determinista: sigue siendo usable en clase.',
  },
};

const KINDS: AssessmentKind[] = ['in_class_process', 'draft_chain', 'oral_probe'];
const POLICIES: AssessmentPlan['aiPolicy'][] = ['forbidden', 'disclose', 'allowed_cite'];
const VERDICTS: Array<'independent' | 'assisted' | 'unable' | 'absent'> = [
  'independent',
  'assisted',
  'unable',
  'absent',
];

function probeItemLabel(items: Array<{ id: string; index: number }>, itemId: string) {
  const item = items.find((value) => value.id === itemId);
  return item ? `${item.index + 1}.` : itemId;
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

async function readError(response: Response) {
  const payload = (await response.json().catch(() => null)) as { error?: string; code?: string } | null;
  return payload?.code ?? String(response.status);
}

export default function AssessmentConsolePage() {
  const { isReady, language } = useUiPreferences();
  const copy = COPY[language] ?? COPY['zh-CN'];

  const [plans, setPlans] = useState<AssessmentPlan[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [kind, setKind] = useState<AssessmentKind>('in_class_process');
  const [topic, setTopic] = useState('');
  const [outline, setOutline] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [aiPolicy, setAiPolicy] = useState<AssessmentPlan['aiPolicy']>('disclose');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [openEvidenceId, setOpenEvidenceId] = useState<string | null>(null);
  const [reports, setReports] = useState<Record<string, AssessmentEvidenceReport>>({});
  const [reportLoading, setReportLoading] = useState(false);

  const [probeParticipant, setProbeParticipant] = useState('');
  const [probeItemId, setProbeItemId] = useState('');
  const [probeVerdict, setProbeVerdict] = useState<(typeof VERDICTS)[number]>('independent');
  const [probeNote, setProbeNote] = useState('');
  const [probeSaved, setProbeSaved] = useState(false);

  const loadPlans = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const response = await fetch('/api/assessment/plans', { cache: 'no-store' });
      if (!response.ok) {
        setListError(await readError(response));
        return;
      }
      const payload = (await response.json()) as { plans?: AssessmentPlan[] };
      setPlans(payload.plans ?? []);
    } catch {
      setListError('NETWORK');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const sortedPlans = useMemo(
    () => [...plans].sort((a, b) => b.updatedAt - a.updatedAt),
    [plans],
  );

  async function handleGenerate() {
    setCreating(true);
    setCreateError(null);
    try {
      const response = await fetch('/api/assessment/plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          topic,
          outline: outline.trim() ? outline : undefined,
          durationMinutes,
          aiPolicy,
          language,
        }),
      });
      if (!response.ok) {
        setCreateError(await readError(response));
        return;
      }
      const payload = (await response.json()) as { plan?: AssessmentPlan };
      if (payload.plan) {
        setPlans((current) => [payload.plan as AssessmentPlan, ...current]);
      }
      setTopic('');
      setOutline('');
    } catch {
      setCreateError('NETWORK');
    } finally {
      setCreating(false);
    }
  }

  async function handleAction(planId: string, action: 'publish' | 'close') {
    setBusyPlanId(planId);
    try {
      const response = await fetch(`/api/assessment/plans/${planId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!response.ok) {
        setListError(await readError(response));
        return;
      }
      const payload = (await response.json()) as { plan?: AssessmentPlan };
      if (payload.plan) {
        setPlans((current) => current.map((item) => (item.id === payload.plan?.id ? payload.plan as AssessmentPlan : item)));
      }
    } finally {
      setBusyPlanId(null);
    }
  }

  async function toggleEvidence(planId: string) {
    if (openEvidenceId === planId) {
      setOpenEvidenceId(null);
      return;
    }

    setOpenEvidenceId(planId);
    setProbeSaved(false);
    if (reports[planId]) {
      applyProbeDefaults(planId, reports[planId]);
      return;
    }

    setReportLoading(true);
    try {
      const response = await fetch(`/api/assessment/plans/${planId}/evidence`, { cache: 'no-store' });
      if (!response.ok) {
        setListError(await readError(response));
        return;
      }
      const payload = (await response.json()) as { report?: AssessmentEvidenceReport };
      if (payload.report) {
        setReports((current) => ({ ...current, [planId]: payload.report as AssessmentEvidenceReport }));
        applyProbeDefaults(planId, payload.report);
      }
    } finally {
      setReportLoading(false);
    }
  }

  async function handleProbe(planId: string) {
    const target = planById(planId);
    if (!probeParticipant || !target || target.items.length === 0) {
      return;
    }

    const itemId = target.items.some((item) => item.id === probeItemId)
      ? probeItemId
      : target.items[0].id;

    setBusyPlanId(planId);
    try {
      const response = await fetch(`/api/assessment/plans/${planId}/observations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantRef: probeParticipant,
          itemId,
          verdict: probeVerdict,
          note: probeNote,
        }),
      });
      if (!response.ok) {
        setListError(await readError(response));
        return;
      }

      // 重新取报告而不是本地拼字段：verdicts 由服务端读取，避免前端自造证据。
      const refreshed = await fetch(`/api/assessment/plans/${planId}/evidence`, { cache: 'no-store' });
      if (refreshed.ok) {
        const payload = (await refreshed.json()) as { report?: AssessmentEvidenceReport };
        if (payload.report) {
          setReports((current) => ({ ...current, [planId]: payload.report as AssessmentEvidenceReport }));
        }
      }
      setProbeSaved(true);
    } finally {
      setBusyPlanId(null);
    }
  }

  /** 追问表单默认落在第一个有记录的学生与第一道题上。 */
  function applyProbeDefaults(planId: string, report: AssessmentEvidenceReport) {
    const target = planById(planId);
    if (!target) {
      return;
    }
    setProbeParticipant(report.participants[0]?.participantRef ?? '');
    setProbeItemId(target.items[0]?.id ?? '');
  }

  function planById(id: string) {
    return plans.find((item) => item.id === id) ?? null;
  }

  if (!isReady) {
    return <main className={styles.asmRoot} aria-busy="true" aria-hidden="true" />;
  }

  return (
    <main className={styles.asmRoot}>
      <section className={styles.asmLead}>
        <p className={styles.asmKicker}>{copy.eyebrow}</p>
        <h1 className={styles.asmTitle}>{copy.title}</h1>
        <p className={styles.asmBlurb}>{copy.subtitle}</p>
      </section>

      <section className={styles.asmForm} aria-label={copy.generate}>
        <div className={styles.asmField}>
          <label className={styles.asmLabel} htmlFor="assessment-kind">
            {copy.kindLabel}
          </label>
          <div className={styles.asmChoices} id="assessment-kind">
            {KINDS.map((option) => (
              <button
                key={option}
                type="button"
                className={styles.asmChoice}
                data-state={kind === option ? 'on' : 'off'}
                onClick={() => {
                  setKind(option);
                  setAiPolicy(option === 'in_class_process' ? 'forbidden' : 'disclose');
                }}
              >
                <strong>{copy.kinds[option]}</strong>
                <span>{copy.kindHints[option]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.asmField}>
          <label className={styles.asmLabel} htmlFor="assessment-topic">
            {copy.topicLabel}
          </label>
          <input
            id="assessment-topic"
            className={styles.asmBox}
            value={topic}
            placeholder={copy.topicPlaceholder}
            onChange={(event) => setTopic(event.target.value)}
            maxLength={200}
          />
        </div>

        <div className={styles.asmField}>
          <label className={styles.asmLabel} htmlFor="assessment-outline">
            {copy.outlineLabel}
          </label>
          <textarea
            id="assessment-outline"
            className={styles.asmWide}
            value={outline}
            placeholder={copy.outlinePlaceholder}
            onChange={(event) => setOutline(event.target.value)}
            rows={4}
            maxLength={6000}
          />
        </div>

        <div className={styles.asmPair}>
          <div className={styles.asmField}>
            <label className={styles.asmLabel} htmlFor="assessment-duration">
              {copy.durationLabel}
            </label>
            <input
              id="assessment-duration"
              className={styles.asmBox}
              type="number"
              min={5}
              max={180}
              value={durationMinutes}
              onChange={(event) => setDurationMinutes(Number(event.target.value) || 20)}
            />
          </div>

          <div className={styles.asmField}>
            <label className={styles.asmLabel} htmlFor="assessment-policy">
              {copy.aiPolicyLabel}
            </label>
            <select
              id="assessment-policy"
              className={styles.asmPick}
              value={aiPolicy}
              onChange={(event) => setAiPolicy(event.target.value as AssessmentPlan['aiPolicy'])}
            >
              {POLICIES.map((policy) => (
                <option key={policy} value={policy}>
                  {copy.aiPolicies[policy]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button type="button" className={styles.asmGo} onClick={handleGenerate} disabled={creating || topic.trim().length < 2}>
          {creating ? <RotateCw className={styles.asmTurn} aria-hidden /> : <Sparkles aria-hidden />}
          {creating ? copy.generating : copy.generate}
        </button>

        {createError ? (
          <p className={styles.asmProblem} role="alert">
            <Info aria-hidden /> {copy.generateFailed}（{createError}）
          </p>
        ) : null}
      </section>

      <section className={styles.asmList} aria-label={copy.myList}>
        <h2 className={styles.asmHeading}>{copy.myList}</h2>
        {listError ? (
          <p className={styles.asmProblem} role="alert">
            {copy.loadFailed}（{listError}）
          </p>
        ) : null}
        {loadingList ? (
          <p className={styles.asmQuiet}>{copy.generating}</p>
        ) : null}
        {!loadingList && sortedPlans.length === 0 ? <p className={styles.asmQuiet}>{copy.emptyList}</p> : null}

        <ul className={styles.asmSheets}>
          {sortedPlans.map((plan) => {
            const report = reports[plan.id];
            const isOpen = openEvidenceId === plan.id;
            return (
              <li key={plan.id} className={styles.asmSheet}>
                <header className={styles.asmSheetHead}>
                  <div>
                    <h3 className={styles.asmSheetTitle}>{plan.title}</h3>
                    <p className={styles.asmSheetMeta}>
                      {copy.kinds[plan.kind]} · {plan.durationMinutes} min ·{' '}
                      {copy.status[plan.status]} · {plan.items.length} steps
                    </p>
                  </div>
                  <p className={styles.asmRoom}>
                    <KeyRound aria-hidden />
                    {copy.roomCode} <strong>{plan.roomCode}</strong>
                  </p>
                </header>

                {plan.warnings.length > 0 ? (
                  <p className={styles.asmNote}>
                    {copy.warningsTitle}: {plan.warnings.join(' / ')}
                    {plan.generatedBy === 'template' ? ` · ${copy.noKeyNotice}` : ''}
                  </p>
                ) : null}

                <div className={styles.asmRow}>
                  {plan.status === 'draft' ? (
                    <button
                      type="button"
                      className={styles.asmGoQuiet}
                      onClick={() => handleAction(plan.id, 'publish')}
                      disabled={busyPlanId === plan.id}
                    >
                      <CircleDot aria-hidden /> {copy.publish}
                    </button>
                  ) : null}
                  {plan.status === 'published' ? (
                    <button
                      type="button"
                      className={styles.asmGoQuiet}
                      onClick={() => handleAction(plan.id, 'close')}
                      disabled={busyPlanId === plan.id}
                    >
                      {copy.close}
                    </button>
                  ) : null}

                  {plan.status !== 'draft' ? (
                    <Link className={styles.asmLink} href={`/room/${plan.roomCode}`}>
                      <Link2 aria-hidden /> {copy.studentLink}
                      <ArrowRight aria-hidden />
                    </Link>
                  ) : null}

                  <button type="button" className={styles.asmLink} onClick={() => toggleEvidence(plan.id)}>
                    <Mic aria-hidden /> {isOpen ? copy.hideEvidence : copy.evidence}
                  </button>
                </div>

                {isOpen ? (
                  <div className={styles.asmEvidence}>
                    {reportLoading && !report ? <p className={styles.asmQuiet}>{copy.generating}</p> : null}
                    {report ? (
                      <>
                        <h4 className={styles.asmEvidenceTitle}>{copy.aggregateTitle}</h4>
                        <dl className={styles.asmFigures}>
                          <div>
                            <dt>{copy.participants}</dt>
                            <dd>{report.aggregate.participantCount}</dd>
                          </div>
                          <div>
                            <dt>{copy.completion}</dt>
                            <dd>{formatPercent(report.aggregate.completionRate)}</dd>
                          </div>
                          <div>
                            <dt>{copy.declarationRate}</dt>
                            <dd>{formatPercent(report.aggregate.declarationRate)}</dd>
                          </div>
                          <div>
                            <dt>{copy.medianMinutes}</dt>
                            <dd>{report.aggregate.medianActiveMinutes}</dd>
                          </div>
                          <div>
                            <dt>{copy.revisions}</dt>
                            <dd>{report.aggregate.revisionCount}</dd>
                          </div>
                          <div>
                            <dt>{copy.chain}</dt>
                            <dd data-broken={report.aggregate.chainIntegrity !== 'ok' ? 'true' : 'false'}>
                              {report.aggregate.chainIntegrity === 'ok'
                                ? copy.chainOk
                                : `${copy.chainBroken}: ${report.aggregate.brokenParticipants.join(', ')}`}
                            </dd>
                          </div>
                        </dl>

                        {report.participants.length > 0 ? (
                          <table className={styles.asmMatrix}>
                            <thead>
                              <tr>
                                <th scope="col">{copy.participantColumn}</th>
                                <th scope="col">{copy.stepsColumn}</th>
                                <th scope="col">{copy.minutesColumn}</th>
                                <th scope="col">{copy.revisions}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {report.participants.map((participant) => (
                                <tr key={participant.participantRef}>
                                  <th scope="row">{participant.participantRef}</th>
                                  <td>
                                    {participant.stepsSubmitted}/{participant.stepsExpected}
                                  </td>
                                  <td>{participant.activeMinutes}</td>
                                  <td>{participant.revisions}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : null}

                        <h4 className={styles.asmEvidenceTitle}>{copy.oralTitle}</h4>
                        <div className={styles.asmProbe}>
                          <label className="plat-sr-only" htmlFor={`probe-student-${plan.id}`}>
                            {copy.participantColumn}
                          </label>
                          <input
                            id={`probe-student-${plan.id}`}
                            name="probe-participant"
                            className={styles.asmBox}
                            value={probeParticipant}
                            list={`participants-${plan.id}`}
                            onChange={(event) => setProbeParticipant(event.target.value)}
                            placeholder={copy.participantColumn}
                          />
                          <datalist id={`participants-${plan.id}`}>
                            {report.participants.map((participant) => (
                              <option key={participant.participantRef} value={participant.participantRef} />
                            ))}
                          </datalist>
                          <label className="plat-sr-only" htmlFor={`probe-item-${plan.id}`}>
                            {copy.oralItemLabel}
                          </label>
                          <select
                            id={`probe-item-${plan.id}`}
                            name="probe-item"
                            className={styles.asmPick}
                            value={probeItemId}
                            onChange={(event) => setProbeItemId(event.target.value)}
                          >
                            {(planById(plan.id)?.items ?? []).map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.index + 1}. {item.prompt.slice(0, 40)}
                              </option>
                            ))}
                          </select>
                          <label className="plat-sr-only" htmlFor={`probe-verdict-${plan.id}`}>
                            {copy.oralVerdictLabel}
                          </label>
                          <select
                            id={`probe-verdict-${plan.id}`}
                            name="probe-verdict"
                            className={styles.asmPick}
                            value={probeVerdict}
                            onChange={(event) => setProbeVerdict(event.target.value as typeof probeVerdict)}
                          >
                            {VERDICTS.map((verdict) => (
                              <option key={verdict} value={verdict}>
                                {copy.oralVerdicts[verdict]}
                              </option>
                            ))}
                          </select>
                          <label className="plat-sr-only" htmlFor={`probe-note-${plan.id}`}>
                            {copy.oralNote}
                          </label>
                          <input
                            id={`probe-note-${plan.id}`}
                            name="probe-note"
                            className={styles.asmBox}
                            value={probeNote}
                            maxLength={2000}
                            onChange={(event) => setProbeNote(event.target.value)}
                            placeholder={copy.oralNote}
                          />
                          <button
                            type="button"
                            className={styles.asmGoQuiet}
                            onClick={() => handleProbe(plan.id)}
                            disabled={busyPlanId === plan.id || probeParticipant.trim().length === 0}
                          >
                            {probeSaved ? copy.oralSaved : copy.oralSave}
                          </button>
                        </div>

                        {report.participants.some((participant) => participant.verdicts.length > 0) ? (
                          <ul className={styles.asmVerdicts}>
                            {report.participants.flatMap((participant) =>
                              participant.verdicts.map((verdict) => (
                                <li key={`${participant.participantRef}-${verdict.itemId}`}>
                                  <strong>{participant.participantRef}</strong> ·{' '}
                                  {probeItemLabel(planById(plan.id)?.items ?? [], verdict.itemId)} · 
                                  {copy.oralVerdicts[verdict.verdict as keyof typeof copy.oralVerdicts] ?? verdict.verdict}
                                  {verdict.note ? ` — ${verdict.note}` : ''}
                                </li>
                              )),
                            )}
                          </ul>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
