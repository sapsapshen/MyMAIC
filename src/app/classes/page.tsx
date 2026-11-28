'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlatformNav } from '@/components/platform-nav';
import { SubscribeFooter } from '@/components/subscribe-footer';
import { useUiPreferences, type UiLanguage } from '@/lib/hooks/use-ui-preferences';

type UiLanguageKey = UiLanguage;

interface ClassAssignment {
  id: string;
  classroomId: string;
  title: string;
  createdAt: number;
}

interface ClassSummary {
  id: string;
  name: string;
  joinCode: string;
  role: 'teacher' | 'student';
  memberCount: number;
  assignments: ClassAssignment[];
}

interface ClassroomEntry {
  id: string;
  title: string;
  subject?: string;
}

const COPY: Record<UiLanguageKey, Record<string, string>> = {
  'zh-CN': {
    title: '班级与布置',
    intro: '建一个班级，把课堂布置给学生；学生用加入码进入，不需要额外账号系统。',
    createLabel: '新建班级',
    createPlaceholder: '例如：八年级物理 3 班',
    create: '创建',
    joinLabel: '加入班级',
    joinPlaceholder: '输入老师给的 6 位加入码',
    join: '加入',
    teaching: '我带的班级',
    enrolled: '我加入的班级',
    members: '人',
    code: '加入码',
    assignments: '已布置课堂',
    noAssignments: '还没有布置课堂。',
    assign: '布置课堂',
    pick: '选择你的一个课堂',
    assignCta: '布置',
    insights: '学情',
    insightsEmpty: '还没有成员答题数据。',
    attemptsShort: '答题',
    averageShort: '均分',
    open: '打开课堂',
    emptyTeaching: '还没有创建班级。',
    emptyEnrolled: '还没有加入班级。',
    loading: '加载中…',
    signIn: '请先登录后使用班级功能。',
    goAuth: '去登录',
    failed: '操作失败，请重试。',
    created: '班级已创建，把加入码发给学生。',
    joined: '已加入班级。',
    codeNotFound: '没有找到这个加入码，请和老师确认。',
    codeInvalid: '加入码应为 6 位字母或数字。',
  },
  'en-US': {
    title: 'Classes & assignments',
    intro: 'Create a class, assign a classroom, and let students join with a code — no extra roster system.',
    createLabel: 'Create a class',
    createPlaceholder: 'e.g. Grade 8 Physics, period 3',
    create: 'Create',
    joinLabel: 'Join a class',
    joinPlaceholder: 'Enter the 6-character code from your teacher',
    join: 'Join',
    teaching: 'Classes I teach',
    enrolled: 'Classes I joined',
    members: 'members',
    code: 'Join code',
    assignments: 'Assigned classrooms',
    noAssignments: 'No classroom assigned yet.',
    assign: 'Assign a classroom',
    pick: 'Pick one of your classrooms',
    assignCta: 'Assign',
    insights: 'Insights',
    insightsEmpty: 'No quiz data yet.',
    attemptsShort: 'attempts',
    averageShort: 'avg',
    open: 'Open classroom',
    emptyTeaching: 'No classes yet.',
    emptyEnrolled: 'You have not joined a class yet.',
    loading: 'Loading…',
    signIn: 'Sign in to use classes.',
    goAuth: 'Sign in',
    failed: 'That did not work. Please retry.',
    created: 'Class created. Share the join code.',
    joined: 'Joined the class.',
    codeNotFound: 'No class uses that code. Check with your teacher.',
    codeInvalid: 'A join code is 6 letters or digits.',
  },
  'es-ES': {
    title: 'Clases y tareas',
    intro: 'Crea una clase, asigna un aula y deja que el alumnado entre con un código, sin otro sistema de listas.',
    createLabel: 'Crear clase',
    createPlaceholder: 'p. ej. Fisica 8o, grupo 3',
    create: 'Crear',
    joinLabel: 'Unirse a una clase',
    joinPlaceholder: 'Escribe el código de 6 caracteres',
    join: 'Unirse',
    teaching: 'Clases que imparto',
    enrolled: 'Clases a las que asisto',
    members: 'personas',
    code: 'Código',
    assignments: 'Aulas asignadas',
    noAssignments: 'Todavia no hay aulas asignadas.',
    assign: 'Asignar un aula',
    pick: 'Elige una de tus aulas',
    assignCta: 'Asignar',
    insights: 'Progreso',
    insightsEmpty: 'Aún no hay datos de pruebas.',
    attemptsShort: 'intentos',
    averageShort: 'media',
    open: 'Abrir aula',
    emptyTeaching: 'Aun no hay clases.',
    emptyEnrolled: 'Aún no te has unido a ninguna clase.',
    loading: 'Cargando…',
    signIn: 'Inicia sesión para usar las clases.',
    goAuth: 'Iniciar sesión',
    failed: 'No funcionó. Inténtalo de nuevo.',
    created: 'Clase creada. Comparte el código.',
    joined: 'Te has unido a la clase.',
    codeNotFound: 'Ninguna clase usa ese código. Confirma con tu docente.',
    codeInvalid: 'El código tiene 6 letras o números.',
  },
};

export default function ClassesPage() {
  const router = useRouter();
  const { isReady, language } = useUiPreferences();
  const copy = COPY[isReady ? language : 'zh-CN'];
  const [teaching, setTeaching] = useState<ClassSummary[]>([]);
  const [enrolled, setEnrolled] = useState<ClassSummary[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomEntry[]>([]);
  const [name, setName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [anonymous, setAnonymous] = useState(false);
  const [message, setMessage] = useState('');
  const [pick, setPick] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const response = await fetch('/api/classes', { cache: 'no-store' });
    if (response.status === 401) {
      setAnonymous(true);
      setLoading(false);
      return;
    }
    if (!response.ok) {
      setLoading(false);
      return;
    }
    const payload = await response.json();
    setTeaching(payload.teaching ?? []);
    setEnrolled(payload.enrolled ?? []);
    setAnonymous(false);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    fetch('/api/classroom', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => setClassrooms(payload?.classrooms ?? []))
      .catch(() => undefined);
  }, []);

  const canCreate = useMemo(() => name.trim().length > 0, [name]);

  async function createClass() {
    const response = await fetch('/api/classes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) { setMessage(copy.failed); return; }
    setName('');
    setMessage(copy.created);
    await load();
  }

  async function joinClass() {
    const response = await fetch('/api/classes/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: joinCode }),
    });
    if (!response.ok) {
      setMessage(
        response.status === 404 ? copy.codeNotFound
          : response.status === 400 ? copy.codeInvalid
            : copy.failed,
      );
      return;
    }
    setJoinCode('');
    setMessage(copy.joined);
    await load();
  }

  async function assign(classId: string) {
    const classroomId = pick[classId];
    if (!classroomId) return;
    const response = await fetch(`/api/classes/${encodeURIComponent(classId)}/assignments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classroomId }),
    });
    if (!response.ok) { setMessage(copy.failed); return; }
    await load();
  }

  return (
    <div>
      <PlatformNav locale={language} />
      <main className="ss-container" style={{ padding: '32px 0 64px' }}>
        <h1 className="ss-title" style={{ fontSize: 34 }}>{copy.title}</h1>
        <p className="ss-lead">{copy.intro}</p>
        {message ? <p role="status" style={{ margin: '12px 0' }}>{message}</p> : null}

        {anonymous ? (
          <div style={{ padding: 20, border: '1px solid rgba(0,0,0,.12)', borderRadius: 12 }}>
            <p>{copy.signIn}</p>
            <button type="button" className="ss-btn ss-btn--primary" onClick={() => router.push('/auth?redirect=%2Fclasses')}>
              {copy.goAuth}
            </button>
          </div>
        ) : loading ? (
          <p>{copy.loading}</p>
        ) : (
          <>
            <section style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', margin: '24px 0' }}>
              <div style={{ padding: 18, border: '1px solid rgba(0,0,0,.12)', borderRadius: 12 }}>
                <h2 style={{ fontSize: 18 }}>{copy.createLabel}</h2>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={copy.createPlaceholder}
                  aria-label={copy.createLabel}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid rgba(0,0,0,.18)' }}
                />
                <button type="button" className="ss-btn ss-btn--primary" style={{ marginTop: 10 }} disabled={!canCreate} onClick={() => void createClass()}>
                  {copy.create}
                </button>
              </div>
              <div style={{ padding: 18, border: '1px solid rgba(0,0,0,.12)', borderRadius: 12 }}>
                <h2 style={{ fontSize: 18 }}>{copy.joinLabel}</h2>
                <input
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  placeholder={copy.joinPlaceholder}
                  aria-label={copy.joinLabel}
                  maxLength={6}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid rgba(0,0,0,.18)', letterSpacing: '.2em' }}
                />
                <button type="button" className="ss-btn ss-btn--quiet" style={{ marginTop: 10 }} disabled={joinCode.length !== 6} onClick={() => void joinClass()}>
                  {copy.join}
                </button>
              </div>
            </section>

            <ClassList
              title={copy.teaching}
              empty={copy.emptyTeaching}
              classes={teaching}
              copy={copy}
              classrooms={classrooms}
              pick={pick}
              onPick={(classId, classroomId) => setPick((current) => ({ ...current, [classId]: classroomId }))}
              onAssign={assign}
            />
            <ClassList
              title={copy.enrolled}
              empty={copy.emptyEnrolled}
              classes={enrolled}
              copy={copy}
              classrooms={[]}
              pick={{}}
              onPick={() => undefined}
              onAssign={async () => undefined}
            />
          </>
        )}
      </main>
      <SubscribeFooter locale={language} />
    </div>
  );
}

function ClassList({
  title,
  empty,
  classes,
  copy,
  classrooms,
  pick,
  onPick,
  onAssign,
}: {
  title: string;
  empty: string;
  classes: ClassSummary[];
  copy: Record<string, string>;
  classrooms: ClassroomEntry[];
  pick: Record<string, string>;
  onPick: (classId: string, classroomId: string) => void;
  onAssign: (classId: string) => Promise<void>;
}) {
  const [insights, setInsights] = useState<Record<string, Array<{ userId: string; name: string; attempts: number; average: number }>>>({});

  async function loadInsights(classId: string) {
    if (insights[classId]) return;
    const response = await fetch(`/api/classes/${encodeURIComponent(classId)}/insights`, { cache: 'no-store' });
    if (!response.ok) return;
    const payload = await response.json().catch(() => ({}));
    setInsights((current) => ({ ...current, [classId]: payload.members ?? [] }));
  }

  return (
    <section style={{ marginTop: 28 }}>
      <h2 style={{ fontSize: 22 }}>{title}</h2>
      {classes.length === 0 ? <p>{empty}</p> : null}
      <div style={{ display: 'grid', gap: 14 }}>
        {classes.map((item) => (
          <article key={item.id} style={{ padding: 18, border: '1px solid rgba(0,0,0,.12)', borderRadius: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 17 }}>{item.name}</strong>
              <span>{copy.code}: <b style={{ letterSpacing: '.18em' }}>{item.joinCode}</b> · {item.memberCount} {copy.members}</span>
            </div>
            <p style={{ margin: '10px 0 6px' }}>{copy.assignments}</p>
            {item.assignments.length === 0 ? <p style={{ opacity: .7 }}>{copy.noAssignments}</p> : (
              <ul>
                {item.assignments.map((assignment) => (
                  <li key={assignment.id}>
                    <a href={`/classroom/${encodeURIComponent(assignment.classroomId)}`}>{assignment.title || assignment.classroomId}</a>
                  </li>
                ))}
              </ul>
            )}
            {item.role === 'teacher' ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                <select
                  value={pick[item.id] ?? ''}
                  onChange={(event) => onPick(item.id, event.target.value)}
                  aria-label={copy.pick}
                  style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(0,0,0,.18)' }}
                >
                  <option value="">{copy.pick}</option>
                  {classrooms.map((classroom) => (
                    <option key={classroom.id} value={classroom.id}>{classroom.title}</option>
                  ))}
                </select>
                <button type="button" className="ss-btn ss-btn--quiet" disabled={!pick[item.id]} onClick={() => void onAssign(item.id)}>
                  {copy.assignCta}
                </button>
                <button type="button" className="ss-btn ss-btn--quiet" onClick={() => void loadInsights(item.id)}>
                  {copy.insights}
                </button>
              </div>
            ) : null}
            {insights[item.id] ? (
              <div style={{ marginTop: 10, overflowX: 'auto' }}>
                {insights[item.id].length === 0 ? <p style={{ opacity: .7 }}>{copy.insightsEmpty}</p> : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'left', padding: '4px 6px' }}>#</th>
                        <th style={{ textAlign: 'left', padding: '4px 6px' }}>{copy.members}</th>
                        <th style={{ textAlign: 'right', padding: '4px 6px' }}>{copy.attemptsShort}</th>
                        <th style={{ textAlign: 'right', padding: '4px 6px' }}>{copy.averageShort}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {insights[item.id].map((member, index) => (
                        <tr key={member.userId} style={{ borderTop: '1px solid rgba(0,0,0,.08)' }}>
                          <td style={{ padding: '4px 6px' }}>{index + 1}</td>
                          <td style={{ padding: '4px 6px' }}>{member.name}</td>
                          <td style={{ textAlign: 'right', padding: '4px 6px' }}>{member.attempts}</td>
                          <td style={{ textAlign: 'right', padding: '4px 6px' }}>{member.average}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
