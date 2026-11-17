'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { CircleDot, Info, LockKeyhole, RotateCw } from 'lucide-react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import type { StudentRoomView } from '@/modules/assessment';
import styles from './room.module.css';

type UiLanguage = 'zh-CN' | 'en-US' | 'es-ES';

type Copy = {
  joinTitle: string;
  joinHint: string;
  joinPlaceholder: string;
  joinCta: string;
  loading: string;
  notFound: string;
  networkFailed: string;
  closedBanner: string;
  policy: Record<StudentRoomView['aiPolicy'], string>;
  artifactLabel: string;
  limitLabel: string;
  rubricLabel: string;
  draftLabel: string;
  declaredLabel: string;
  toolsLabel: string;
  notesLabel: string;
  submit: string;
  submitting: string;
  submitted: string;
  revisionPrefix: string;
  timingNote: string;
  participantPrefix: string;
  changeParticipant: string;
};

const COPY: Record<UiLanguage, Copy> = {
  'zh-CN': {
    joinTitle: '输入你的名字或学号即可开始',
    joinHint: '这里不采集摄像头、人脸或任何课堂行为数据，只记录你提交的答题过程。',
    joinPlaceholder: '名字或学号',
    joinCta: '进入作答',
    loading: '正在取卷…',
    notFound: '房间码不对，或这份测评还没发布。',
    networkFailed: '网络有问题，请重试。',
    closedBanner: '这份测评已收卷，只能查看，不能继续提交。',
    policy: { forbidden: '本步禁止使用 AI', disclose: '允许使用 AI，但要如实声明', allowed_cite: '允许使用 AI，并贴上你的提示' },
    artifactLabel: '要交的东西',
    limitLabel: '限时',
    rubricLabel: '评分要点',
    draftLabel: '你的作答',
    declaredLabel: '我用过 AI',
    toolsLabel: '用了哪些工具',
    notesLabel: '你让 AI 做了什么、你怎么验证',
    submit: '提交这一步',
    submitting: '提交中…',
    submitted: '已提交',
    revisionPrefix: '第',
    timingNote: '计时从你第一次提交这一步开始。',
    participantPrefix: '作答身份',
    changeParticipant: '换一个身份',
  },
  'en-US': {
    joinTitle: 'Enter your name or student ID to start',
    joinHint: 'No camera, no face, no classroom behaviour tracking — only the work you submit.',
    joinPlaceholder: 'Name or ID',
    joinCta: 'Start answering',
    loading: 'Loading the paper…',
    notFound: 'Wrong room code, or this assessment is not published yet.',
    networkFailed: 'Network problem, please retry.',
    closedBanner: 'Submissions are closed; the paper is read-only.',
    policy: { forbidden: 'AI not allowed here', disclose: 'AI allowed, declare it', allowed_cite: 'AI allowed, cite your prompts' },
    artifactLabel: 'What to submit',
    limitLabel: 'Time limit',
    rubricLabel: 'What is graded',
    draftLabel: 'Your answer',
    declaredLabel: 'I used AI',
    toolsLabel: 'Which tools',
    notesLabel: 'What you asked it to do, and how you checked',
    submit: 'Submit this step',
    submitting: 'Submitting…',
    submitted: 'Submitted',
    revisionPrefix: 'Revision',
    timingNote: 'Timing starts when you first submit this step.',
    participantPrefix: 'Answering as',
    changeParticipant: 'Change',
  },
  'es-ES': {
    joinTitle: 'Escribe tu nombre o código de estudiante',
    joinHint: 'Sin cámara, sin rostro, sin rastreo de conducta: solo lo que entregas.',
    joinPlaceholder: 'Nombre o código',
    joinCta: 'Empezar',
    loading: 'Cargando la prueba…',
    notFound: 'Código incorrecto, o la prueba aún no está publicada.',
    networkFailed: 'Hubo un problema de red, reintenta.',
    closedBanner: 'Entregas cerradas: solo lectura.',
    policy: { forbidden: 'IA no permitida aquí', disclose: 'IA permitida, decláralo', allowed_cite: 'IA permitida, cita tus prompts' },
    artifactLabel: 'Qué entregar',
    limitLabel: 'Tiempo límite',
    rubricLabel: 'Qué se evalúa',
    draftLabel: 'Tu respuesta',
    declaredLabel: 'Usé IA',
    toolsLabel: 'Qué herramientas',
    notesLabel: 'Qué le pediste y cómo lo verificaste',
    submit: 'Enviar este paso',
    submitting: 'Enviando…',
    submitted: 'Enviado',
    revisionPrefix: 'Versión',
    timingNote: 'El tiempo cuenta desde el primer envío de este paso.',
    participantPrefix: 'Respondiendo como',
    changeParticipant: 'Cambiar',
  },
};

const PARTICIPANT_STORAGE_KEY = 'mymaic-assessment-participant';

function minutes(value: number) {
  return `${value} min`;
}

export default function AssessmentRoomPage() {
  const params = useParams<{ roomCode: string }>();
  const roomCode = String(params?.roomCode ?? '').toUpperCase();
  const { isReady, language } = useUiPreferences();
  const copy = COPY[(language as UiLanguage) in COPY ? (language as UiLanguage) : 'zh-CN'];

  const [participant, setParticipant] = useState('');
  const [draftParticipant, setDraftParticipant] = useState('');
  const [room, setRoom] = useState<StudentRoomView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [usedAi, setUsedAi] = useState<Record<number, boolean>>({});
  const [tools, setTools] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busyStep, setBusyStep] = useState<number | null>(null);
  const [savedStep, setSavedStep] = useState<number | null>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem(PARTICIPANT_STORAGE_KEY);
    if (stored) {
      setParticipant(stored);
    }
  }, []);

  const fetchRoom = useCallback(
    async (name: string) => {
      if (!roomCode || !name) {
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/assessment/room/${roomCode}?participant=${encodeURIComponent(name)}`,
          { cache: 'no-store' },
        );
        if (response.status === 404) {
          setError(copy.notFound);
          setRoom(null);
          return;
        }
        if (!response.ok) {
          setError(copy.networkFailed);
          return;
        }
        const payload = (await response.json()) as { room?: StudentRoomView };
        if (payload.room) {
          setRoom(payload.room);
          // 已提交的步骤把最新一稿填回输入框，学生可以在同一处继续修订。
          const restored: Record<number, string> = {};
          for (const step of payload.room.mySteps) {
            restored[step.stepIndex] = step.content;
          }
          setAnswers((current) => ({ ...restored, ...current }));
        }
      } catch {
        setError(copy.networkFailed);
      } finally {
        setLoading(false);
      }
    },
    [copy.networkFailed, copy.notFound, roomCode],
  );

  useEffect(() => {
    if (participant) {
      void fetchRoom(participant);
    }
  }, [fetchRoom, participant]);

  const submittedByStep = useMemo(() => {
    const map = new Map<number, number>();
    for (const step of room?.mySteps ?? []) {
      map.set(step.stepIndex, step.revisionNo);
    }
    return map;
  }, [room]);

  function join() {
    const name = draftParticipant.trim().slice(0, 80);
    if (!name) {
      return;
    }
    window.localStorage.setItem(PARTICIPANT_STORAGE_KEY, name);
    setParticipant(name);
  }

  async function submit(stepIndex: number) {
    if (!room) {
      return;
    }

    setBusyStep(stepIndex);
    setSavedStep(null);
    try {
      const response = await fetch(`/api/assessment/room/${room.roomCode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomCode: room.roomCode,
          participantRef: participant,
          stepIndex,
          content: answers[stepIndex] ?? '',
          aiDeclaration: {
            used: Boolean(usedAi[stepIndex]),
            tools: usedAi[stepIndex] ? (tools[stepIndex] ?? '').split(/[,，、]/).map((value) => value.trim()).filter(Boolean).slice(0, 12) : [],
            notes: usedAi[stepIndex] ? (notes[stepIndex] ?? '') : '',
          },
        }),
      });
      if (!response.ok) {
        setError(copy.networkFailed);
        return;
      }
      setSavedStep(stepIndex);
      await fetchRoom(participant);
    } catch {
      setError(copy.networkFailed);
    } finally {
      setBusyStep(null);
    }
  }

  if (!isReady) {
    return <main className={styles.pwRoot} aria-busy="true" aria-hidden="true" />;
  }

  if (!participant) {
    return (
      <main className={styles.pwRoot}>
        <section className={styles.pwJoin}>
          <h1 className={styles.pwTitle}>{copy.joinTitle}</h1>
          <p className={styles.pwHint}>{copy.joinHint}</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              join();
            }}
            className={styles.pwJoinForm}
          >
            <label className="plat-sr-only" htmlFor="room-participant">
              {copy.joinPlaceholder}
            </label>
            <input
              id="room-participant"
              className={styles.pwBox}
              value={draftParticipant}
              maxLength={80}
              placeholder={copy.joinPlaceholder}
              onChange={(event) => setDraftParticipant(event.target.value)}
              autoComplete="off"
            />
            <button type="submit" className={styles.pwGo} disabled={draftParticipant.trim().length === 0}>
              {copy.joinCta}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className={styles.pwRoot}>
      {loading && !room ? (
        <p className={styles.pwState}>
          <RotateCw className={styles.pwTurn} aria-hidden /> {copy.loading}
        </p>
      ) : null}

      {error ? (
        <p className={styles.pwProblem} role="alert">
          <Info aria-hidden /> {error}
        </p>
      ) : null}

      {room ? (
        <>
          <header className={styles.pwHead}>
            <div>
              <h1 className={styles.pwTitle}>{room.title}</h1>
              <p className={styles.pwMeta}>
                {room.subject ? `${room.subject} · ` : ''}
                {room.durationMinutes} min · {room.items.length} steps
              </p>
            </div>
            <p className={styles.pwIdentity}>
              <span>
                {copy.participantPrefix}: <strong>{participant}</strong>
              </span>
              <button
                type="button"
                className={styles.pwSwap}
                onClick={() => {
                  window.localStorage.removeItem(PARTICIPANT_STORAGE_KEY);
                  setParticipant('');
                  setRoom(null);
                }}
              >
                {copy.changeParticipant}
              </button>
            </p>
          </header>

          {room.status === 'closed' ? (
            <p className={styles.pwBanner}>
              <LockKeyhole aria-hidden /> {copy.closedBanner}
            </p>
          ) : null}

          <ol className={styles.pwLadder}>
            {room.items.map((item) => {
              const revision = submittedByStep.get(item.index);
              const closed = room.status === 'closed';
              return (
                <li key={item.id} className={styles.pwRung}>
                  <h2 className={styles.pwRungTitle}>
                    {item.index + 1}. {item.prompt}
                  </h2>
                  <p className={styles.pwPolicy}>{copy.policy[item.aiPolicy]}</p>
                  <dl className={styles.pwRungMeta}>
                    <div>
                      <dt>{item.expectedArtifact || '—'}</dt>
                      <dd>{copy.artifactLabel}</dd>
                    </div>
                    <div>
                      <dt>{minutes(item.timeLimitMinutes)}</dt>
                      <dd>{copy.limitLabel}</dd>
                    </div>
                    <div>
                      <dt>{item.rubric.join(' / ') || '—'}</dt>
                      <dd>{copy.rubricLabel}</dd>
                    </div>
                  </dl>

                  <label className={styles.pwLabel} htmlFor={`answer-${item.index}`}>
                    {copy.draftLabel}
                  </label>
                  <textarea
                    id={`answer-${item.index}`}
                    className={styles.pwWide}
                    rows={5}
                    value={answers[item.index] ?? ''}
                    maxLength={40000}
                    disabled={closed}
                    onChange={(event) =>
                      setAnswers((current) => ({ ...current, [item.index]: event.target.value }))
                    }
                  />

                  <div className={styles.pwDeclare}>
                    <label className={styles.pwTick}>
                      <input
                        type="checkbox"
                        name={`ai-used-${item.index}`}
                        checked={Boolean(usedAi[item.index])}
                        disabled={closed}
                        onChange={(event) => setUsedAi((current) => ({ ...current, [item.index]: event.target.checked }))}
                      />
                      {copy.declaredLabel}
                    </label>
                    {usedAi[item.index] ? (
                      <>
                        <label className="plat-sr-only" htmlFor={`ai-tools-${item.index}`}>
                          {copy.toolsLabel}
                        </label>
                        <input
                          id={`ai-tools-${item.index}`}
                          name={`ai-tools-${item.index}`}
                          className={styles.pwBox}
                          value={tools[item.index] ?? ''}
                          maxLength={200}
                          disabled={closed}
                          placeholder={copy.toolsLabel}
                          onChange={(event) => setTools((current) => ({ ...current, [item.index]: event.target.value }))}
                        />
                        <label className="plat-sr-only" htmlFor={`ai-notes-${item.index}`}>
                          {copy.notesLabel}
                        </label>
                        <input
                          id={`ai-notes-${item.index}`}
                          name={`ai-notes-${item.index}`}
                          className={styles.pwBox}
                          value={notes[item.index] ?? ''}
                          maxLength={2000}
                          disabled={closed}
                          placeholder={copy.notesLabel}
                          onChange={(event) => setNotes((current) => ({ ...current, [item.index]: event.target.value }))}
                        />
                      </>
                    ) : null}
                  </div>

                  <div className={styles.pwRungFoot}>
                    <button
                      type="button"
                      className={styles.pwGo}
                      disabled={closed || busyStep === item.index || (answers[item.index] ?? '').trim().length === 0}
                      onClick={() => submit(item.index)}
                    >
                      {busyStep === item.index ? copy.submitting : copy.submit}
                    </button>
                    {revision ? (
                      <span className={styles.pwVersion}>
                        <CircleDot aria-hidden /> {copy.submitted} · {copy.revisionPrefix} {revision}
                      </span>
                    ) : null}
                    {savedStep === item.index ? (
                      <span className="plat-sr-only" role="status">
                        {copy.submitted}
                      </span>
                    ) : null}
                  </div>
                  <p className={styles.pwHint}>{copy.timingNote}</p>
                </li>
              );
            })}
          </ol>
        </>
      ) : null}
    </main>
  );
}
