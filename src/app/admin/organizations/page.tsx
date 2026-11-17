'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleDot, Landmark, Plus, Printer, RotateCw, Trash2 } from 'lucide-react';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import type {
  AcceptanceMetrics,
  OrganizationDetail,
  OrganizationStatus,
  OrganizationType,
  SeatRole,
} from '@/modules/organization';
import type { OrganizationReport } from '@/modules/organization';
import styles from './organizations.module.css';

type UiLanguage = 'zh-CN' | 'en-US' | 'es-ES';

type ReportWithMetrics = OrganizationReport & { metrics?: AcceptanceMetrics };

const ORG_TYPES: OrganizationType[] = ['school', 'department', 'training_institute', 'enterprise'];
const SEAT_ROLES: SeatRole[] = ['admin', 'teacher', 'student'];
const STATUSES: OrganizationStatus[] = ['trial', 'active', 'expired'];

const COPY: Record<UiLanguage, {
  kicker: string;
  title: string;
  subtitle: string;
  createTitle: string;
  nameLabel: string;
  typeLabel: string;
  types: Record<OrganizationType, string>;
  roles: Record<SeatRole, string>;
  statuses: Record<OrganizationStatus, string>;
  emailLabel: string;
  quotaLabel: string;
  validUntilLabel: string;
  statusLabel: string;
  notesLabel: string;
  create: string;
  creating: string;
  listTitle: string;
  empty: string;
  seatsLabel: string;
  membersTitle: string;
  assignTitle: string;
  assign: string;
  revoke: string;
  reportTitle: string;
  periodStart: string;
  periodEnd: string;
  generate: string;
  issue: string;
  print: string;
  seatEmailLabel: string;
  seatRoleLabel: string;
  issued: string;
  draft: string;
  verdict: Record<'pass' | 'conditional' | 'fail', string>;
  coverageKeys: Record<string, string>;
  ratioKeys: { teacherActive: string; completion: string; aiDeclared: string };
  coverageValues: Record<string, string>;
  denied: string;
  failed: string;
  quotaBlocked: string;
}> = {
  'zh-CN': {
    kicker: '机构后台',
    title: '席位管理与验收报告',
    subtitle: '把学校、院系、培训机构与企业客户从"邮件询价"变成可交付、可验收、可续费的对象。',
    createTitle: '新建机构合同',
    nameLabel: '机构名称',
    typeLabel: '机构类型',
    types: { school: '学校', department: '院系', training_institute: '培训机构', enterprise: '企业' },
    roles: { admin: '机构管理员', teacher: '教师', student: '学生' },
    statuses: { trial: '试点', active: '在约', expired: '已到期' },
    emailLabel: '联系邮箱',
    quotaLabel: '席位数',
    validUntilLabel: '有效期至（可选）',
    statusLabel: '合同状态',
    notesLabel: '备注',
    create: '创建机构',
    creating: '创建中…',
    listTitle: '我的机构',
    empty: '还没有机构合同。',
    seatsLabel: '席位',
    membersTitle: '成员与席位',
    assignTitle: '分配席位',
    assign: '分配',
    revoke: '收回',
    reportTitle: '验收报告',
    periodStart: '周期开始',
    periodEnd: '周期结束',
    generate: '重算报告',
    issue: '签发',
    print: '打印',
    seatEmailLabel: '成员邮箱',
    seatRoleLabel: '席位角色',
    issued: '已签发',
    draft: '草稿',
    verdict: { pass: '验收合格', conditional: '挂待定项', fail: '不合格' },
    coverageKeys: {
      seats: '席位', classrooms: '课堂', assessments: '测评', practice: '练习', videoExports: '视频导出',
    },
    ratioKeys: { teacherActive: '教师活跃', completion: '步骤完成', aiDeclared: '声明用 AI' },
    coverageValues: { counted: '已计入', zero: '周期内为 0', not_instrumented: '未埋点' },
    denied: '需要平台管理员或机构管理员身份。',
    failed: '操作失败',
    quotaBlocked: '席位已满，请先提高合同额度或收回闲置席位。',
  },
  'en-US': {
    kicker: 'Organization console',
    title: 'Seats and acceptance reports',
    subtitle: 'Turn schools, departments, training institutes and enterprises from email quotes into billable, verifiable accounts.',
    createTitle: 'New organization contract',
    nameLabel: 'Organization name',
    typeLabel: 'Type',
    types: { school: 'School', department: 'Department', training_institute: 'Training institute', enterprise: 'Enterprise' },
    roles: { admin: 'Org admin', teacher: 'Teacher', student: 'Student' },
    statuses: { trial: 'Trial', active: 'Active', expired: 'Expired' },
    emailLabel: 'Contact email',
    quotaLabel: 'Seat quota',
    validUntilLabel: 'Valid until (optional)',
    statusLabel: 'Contract status',
    notesLabel: 'Notes',
    create: 'Create organization',
    creating: 'Creating…',
    listTitle: 'My organizations',
    empty: 'No organization contracts yet.',
    seatsLabel: 'Seats',
    membersTitle: 'Members and seats',
    assignTitle: 'Assign a seat',
    assign: 'Assign',
    revoke: 'Revoke',
    reportTitle: 'Acceptance report',
    periodStart: 'Period start',
    periodEnd: 'Period end',
    generate: 'Recompute report',
    issue: 'Issue',
    print: 'Print',
    seatEmailLabel: 'Member email',
    seatRoleLabel: 'Seat role',
    issued: 'Issued',
    draft: 'Draft',
    verdict: { pass: 'Accepted', conditional: 'Conditional', fail: 'Not accepted' },
    coverageKeys: {
      seats: 'Seats', classrooms: 'Classrooms', assessments: 'Assessments', practice: 'Practice', videoExports: 'Video exports',
    },
    ratioKeys: { teacherActive: 'Active teachers', completion: 'Step completion', aiDeclared: 'AI declared' },
    coverageValues: { counted: 'counted', zero: 'zero in period', not_instrumented: 'not instrumented' },
    denied: 'Platform admin or organization admin access required.',
    failed: 'Action failed',
    quotaBlocked: 'Seat quota exhausted. Raise the contract or revoke idle seats.',
  },
  'es-ES': {
    kicker: 'Consola de organización',
    title: 'Licencias e informes de aceptación',
    subtitle: 'Convierte escuelas, facultades, academias y empresas de un presupuesto por correo a una cuenta verificable y renovable.',
    createTitle: 'Nuevo contrato de organización',
    nameLabel: 'Nombre',
    typeLabel: 'Tipo',
    types: { school: 'Escuela', department: 'Facultad', training_institute: 'Academia', enterprise: 'Empresa' },
    roles: { admin: 'Admin de org.', teacher: 'Docente', student: 'Estudiante' },
    statuses: { trial: 'Prueba', active: 'Activa', expired: 'Vencida' },
    emailLabel: 'Correo de contacto',
    quotaLabel: 'Licencias',
    validUntilLabel: 'Válida hasta (opcional)',
    statusLabel: 'Estado del contrato',
    notesLabel: 'Notas',
    create: 'Crear organización',
    creating: 'Creando…',
    listTitle: 'Mis organizaciones',
    empty: 'Aún no hay contratos.',
    seatsLabel: 'Licencias',
    membersTitle: 'Miembros y licencias',
    assignTitle: 'Asignar licencia',
    assign: 'Asignar',
    revoke: 'Revocar',
    reportTitle: 'Informe de aceptación',
    periodStart: 'Inicio del periodo',
    periodEnd: 'Fin del periodo',
    generate: 'Recalcular informe',
    issue: 'Emitir',
    print: 'Imprimir',
    seatEmailLabel: 'Correo del miembro',
    seatRoleLabel: 'Rol de la licencia',
    issued: 'Emitido',
    draft: 'Borrador',
    verdict: { pass: 'Aceptado', conditional: 'Condicionado', fail: 'No aceptado' },
    coverageKeys: {
      seats: 'Licencias', classrooms: 'Aulas', assessments: 'Evaluaciones', practice: 'Práctica', videoExports: 'Exportaciones de video',
    },
    ratioKeys: { teacherActive: 'Docentes activos', completion: 'Pasos completados', aiDeclared: 'IA declarada' },
    coverageValues: { counted: 'contado', zero: 'cero en el periodo', not_instrumented: 'sin medición' },
    denied: 'Se requiere administrador de plataforma o de organización.',
    failed: 'La acción falló',
    quotaBlocked: 'Licencias agotadas: sube el contrato o revoca las inactivas.',
  },
};

function today(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

function formatDate(value: string | null) {
  if (!value) {
    return '—';
  }
  return new Date(value).toISOString().slice(0, 10);
}

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export default function OrganizationsConsolePage() {
  const { isReady, language } = useUiPreferences();
  const copy = COPY[(language as UiLanguage) in COPY ? (language as UiLanguage) : 'zh-CN'];

  const [organizations, setOrganizations] = useState<OrganizationDetail[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);

  const [name, setName] = useState('');
  const [orgType, setOrgType] = useState<OrganizationType>('training_institute');
  const [contactEmail, setContactEmail] = useState('');
  const [seatQuota, setSeatQuota] = useState(20);
  const [status, setStatus] = useState<OrganizationStatus>('trial');
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  const [seatEmail, setSeatEmail] = useState('');
  const [seatRole, setSeatRole] = useState<SeatRole>('teacher');
  const [seatBusy, setSeatBusy] = useState(false);

  const [periodStart, setPeriodStart] = useState(today(-30));
  const [periodEnd, setPeriodEnd] = useState(today());
  const [reports, setReports] = useState<ReportWithMetrics[]>([]);
  const [reportBusy, setReportBusy] = useState(false);

  const selected = useMemo(
    () => organizations.find((item) => item.org.id === selectedId) ?? null,
    [organizations, selectedId],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/organizations', { cache: 'no-store' });
      if (response.status === 401 || response.status === 403) {
        setDenied(true);
        return;
      }
      if (!response.ok) {
        setError(`${copy.failed} (${response.status})`);
        return;
      }
      setDenied(false);
      const payload = (await response.json()) as { organizations?: OrganizationDetail[] };
      const list = payload.organizations ?? [];
      setOrganizations(list);
      setSelectedId((current) => current ?? list[0]?.org.id ?? null);
    } catch {
      setError(copy.failed);
    } finally {
      setLoading(false);
    }
  }, [copy.failed]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!selectedId) {
      setReports([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const response = await fetch(`/api/organizations/${selectedId}/reports`, { cache: 'no-store' });
      if (!response.ok || cancelled) {
        return;
      }
      const payload = (await response.json()) as { reports?: ReportWithMetrics[] };
      setReports(payload.reports ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  async function createOrganization() {
    setCreating(true);
    setError(null);
    try {
      const response = await fetch('/api/organizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          orgType,
          contactEmail,
          seatQuota,
          status,
          validUntil: validUntil ? new Date(validUntil).toISOString() : undefined,
          notes,
        }),
      });
      if (!response.ok) {
        setError(`${copy.failed} (${response.status})`);
        return;
      }
      const payload = (await response.json()) as { organization?: OrganizationDetail };
      if (payload.organization) {
        setOrganizations((current) => [payload.organization as OrganizationDetail, ...current]);
        setSelectedId(payload.organization.org.id);
      }
      setName('');
      setContactEmail('');
      setNotes('');
    } finally {
      setCreating(false);
    }
  }

  async function assignSeat() {
    if (!selectedId || !seatEmail) {
      return;
    }
    setSeatBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/organizations/${selectedId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: seatEmail, role: seatRole }),
      });
      if (response.status === 409) {
        const payload = (await response.json().catch(() => null)) as { code?: string } | null;
        setError(payload?.code === 'SEAT_LIMIT_REACHED' ? copy.quotaBlocked : `${copy.failed} (409)`);
        return;
      }
      if (!response.ok) {
        setError(`${copy.failed} (${response.status})`);
        return;
      }
      setSeatEmail('');
      await refresh();
    } finally {
      setSeatBusy(false);
    }
  }

  async function revokeSeat(memberId: string) {
    if (!selectedId) {
      return;
    }
    setSeatBusy(true);
    try {
      await fetch(`/api/organizations/${selectedId}/members/${memberId}`, { method: 'DELETE' });
      await refresh();
    } finally {
      setSeatBusy(false);
    }
  }

  async function generateReport() {
    if (!selectedId) {
      return;
    }
    setReportBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/organizations/${selectedId}/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodStart: new Date(periodStart).toISOString(),
          periodEnd: new Date(periodEnd).toISOString(),
        }),
      });
      if (!response.ok) {
        setError(`${copy.failed} (${response.status})`);
        return;
      }
      const payload = (await response.json()) as { report?: ReportWithMetrics; metrics?: AcceptanceMetrics };
      if (payload.report) {
        const merged: ReportWithMetrics = { ...payload.report, metrics: payload.metrics };
        setReports((current) => [
          merged,
          ...current.filter((item) => !(item.periodStart === merged.periodStart && item.periodEnd === merged.periodEnd)),
        ]);
      }
    } finally {
      setReportBusy(false);
    }
  }

  async function issueReport(reportId: string) {
    if (!selectedId) {
      return;
    }
    setReportBusy(true);
    try {
      const response = await fetch(`/api/organizations/${selectedId}/reports/${reportId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'issue' }),
      });
      if (response.ok) {
        const payload = (await response.json()) as { report?: OrganizationReport };
        if (payload.report) {
          setReports((current) => current.map((item) => (item.id === payload.report?.id
            ? { ...item, status: payload.report?.status ?? item.status }
            : item)));
        }
      }
    } finally {
      setReportBusy(false);
    }
  }

  if (!isReady) {
    return <main className={styles.orgRoot} aria-busy="true" aria-hidden="true" />;
  }

  if (denied) {
    return (
      <main className={styles.orgRoot}>
        <p className={styles.orgProblem} role="alert">{copy.denied}</p>
      </main>
    );
  }

  const latest = reports[0];
  const metrics = latest?.metrics;

  return (
    <main className={styles.orgRoot}>
      <section className={styles.orgIntro}>
        <p className={styles.orgKicker}>{copy.kicker}</p>
        <h1 className={styles.orgTitle}>{copy.title}</h1>
        <p className={styles.orgBlurb}>{copy.subtitle}</p>
      </section>

      <section className={styles.orgCreate}>
        <h2 className={styles.orgHeading}>{copy.createTitle}</h2>
        <div className={styles.orgFields}>
          <label className={styles.orgLabel}>
            {copy.nameLabel}
            <input name="org-name" className={styles.orgBox} value={name} maxLength={160} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className={styles.orgLabel}>
            {copy.typeLabel}
            <select name="org-type" className={styles.orgBox} value={orgType} onChange={(e) => setOrgType(e.target.value as OrganizationType)}>
              {ORG_TYPES.map((type) => (
                <option key={type} value={type}>{copy.types[type]}</option>
              ))}
            </select>
          </label>
          <label className={styles.orgLabel}>
            {copy.emailLabel}
            <input name="org-email" className={styles.orgBox} type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
          </label>
          <label className={styles.orgLabel}>
            {copy.quotaLabel}
            <input
              name="org-seats"
              className={styles.orgBox}
              type="number"
              min={1}
              max={20000}
              value={seatQuota}
              onChange={(e) => setSeatQuota(Number(e.target.value) || 1)}
            />
          </label>
          <label className={styles.orgLabel}>
            {copy.validUntilLabel}
            <input name="org-valid-until" className={styles.orgBox} type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          </label>
          <label className={styles.orgLabel}>
            {copy.statusLabel}
            <select name="org-status" className={styles.orgBox} value={status} onChange={(e) => setStatus(e.target.value as OrganizationStatus)}>
              {STATUSES.map((value) => (
                <option key={value} value={value}>{copy.statuses[value]}</option>
              ))}
            </select>
          </label>
          <label className={styles.orgLabel}>
            {copy.notesLabel}
            <input name="org-notes" className={styles.orgBox} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>
        <button
          type="button"
          className={styles.orgGo}
          onClick={createOrganization}
          disabled={creating || name.trim().length < 2 || contactEmail.trim().length === 0}
        >
          {creating ? <RotateCw className={styles.orgTurn} aria-hidden /> : <Plus aria-hidden />}
          {creating ? copy.creating : copy.create}
        </button>
      </section>

      {error ? (
        <p className={styles.orgProblem} role="alert">{error}</p>
      ) : null}

      <section className={styles.orgSplit}>
        <div className={styles.orgColumn}>
          <h2 className={styles.orgHeading}>{copy.listTitle}</h2>
          {loading ? <p className={styles.orgQuiet}>{copy.creating}</p> : null}
          {!loading && organizations.length === 0 ? <p className={styles.orgQuiet}>{copy.empty}</p> : null}
          <ul className={styles.orgList}>
            {organizations.map((item) => (
              <li key={item.org.id}>
                <button
                  type="button"
                  className={styles.orgPick}
                  data-state={item.org.id === selectedId ? 'on' : 'off'}
                  onClick={() => setSelectedId(item.org.id)}
                >
                  <Landmark aria-hidden />
                  <span>{item.org.name}</span>
                  <em>
                    {copy.seatsLabel} {item.seats.assigned}/{item.seats.quota} · {copy.statuses[item.org.status]}
                  </em>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {selected ? (
          <div className={styles.orgColumn}>
            <h2 className={styles.orgHeading}>
              {selected.org.name} · {copy.seatsLabel} {selected.seats.assigned}/{selected.seats.quota}（
              {percent(selected.seats.utilization)}）
            </h2>
            {selected.org.validUntil ? (
              <p className={styles.orgQuiet}>
                {copy.validUntilLabel} {formatDate(selected.org.validUntil)}
              </p>
            ) : null}

            <h3 className={styles.orgSubHeading}>{copy.membersTitle}</h3>
            <ul className={styles.orgMembers}>
              {selected.members.map((member) => (
                <li key={member.id} data-state={member.status}>
                  <span>{member.email}</span>
                  <em>{copy.roles[member.role]}</em>
                  {member.status === 'assigned' ? (
                    <button type="button" className={styles.orgQuietButton} onClick={() => revokeSeat(member.id)} disabled={seatBusy}>
                      <Trash2 aria-hidden /> {copy.revoke}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>

            <h3 className={styles.orgSubHeading}>{copy.assignTitle}</h3>
            <div className={styles.orgSeatRow}>
              <label className="plat-sr-only" htmlFor="seat-email">
                {copy.seatEmailLabel}
              </label>
              <input
                id="seat-email"
                name="seat-email"
                className={styles.orgBox}
                type="email"
                value={seatEmail}
                placeholder={copy.emailLabel}
                onChange={(e) => setSeatEmail(e.target.value)}
              />
              <label className="plat-sr-only" htmlFor="seat-role">
                {copy.seatRoleLabel}
              </label>
              <select id="seat-role" name="seat-role" className={styles.orgBox} value={seatRole} onChange={(e) => setSeatRole(e.target.value as SeatRole)}>
                {SEAT_ROLES.map((role) => (
                  <option key={role} value={role}>{copy.roles[role]}</option>
                ))}
              </select>
              <button type="button" className={styles.orgGo} onClick={assignSeat} disabled={seatBusy || seatEmail.length === 0}>
                {copy.assign}
              </button>
            </div>

            <h3 className={styles.orgSubHeading}>{copy.reportTitle}</h3>
            <div className={styles.orgSeatRow}>
              <label className={styles.orgLabel}>
                {copy.periodStart}
                <input name="period-start" className={styles.orgBox} type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
              </label>
              <label className={styles.orgLabel}>
                {copy.periodEnd}
                <input name="period-end" className={styles.orgBox} type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
              </label>
              <button type="button" className={styles.orgGo} onClick={generateReport} disabled={reportBusy}>
                {copy.generate}
              </button>
            </div>

            {latest ? (
              <article className={styles.orgReport} id="acceptance-report">
                <header>
                  <h4 className={styles.orgReportTitle}>
                    <CircleDot aria-hidden /> {formatDate(latest.periodStart)} → {formatDate(latest.periodEnd)}
                  </h4>
                  <p className={styles.orgVerdict} data-verdict={latest.verdict}>
                    {copy.verdict[latest.verdict]} · {latest.status === 'issued' ? copy.issued : copy.draft}
                  </p>
                </header>

                {metrics ? (
                  <>
                    <ul className={styles.orgReasons}>
                      {metrics.verdict.reasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                    <dl className={styles.orgFigures}>
                      <div>
                        <dt>{copy.coverageKeys.classrooms}</dt>
                        <dd>{metrics.counters.classroomsCreated}</dd>
                      </div>
                      <div>
                        <dt>{copy.coverageKeys.assessments}</dt>
                        <dd>{metrics.counters.assessmentPlansCreated}</dd>
                      </div>
                      <div>
                        <dt>{copy.seatsLabel}</dt>
                        <dd>{metrics.counters.assignedSeats}/{metrics.counters.seatQuota}</dd>
                      </div>
                      <div>
                        <dt>{copy.coverageKeys.practice}</dt>
                        <dd>{metrics.counters.practiceAttempts}</dd>
                      </div>
                      <div>
                        <dt>{copy.ratioKeys.teacherActive}</dt>
                        <dd>{percent(metrics.ratios.teacherActiveRatio)}</dd>
                      </div>
                      <div>
                        <dt>{copy.ratioKeys.completion}</dt>
                        <dd>{percent(metrics.ratios.assessmentCompletion)}</dd>
                      </div>
                      <div>
                        <dt>{copy.ratioKeys.aiDeclared}</dt>
                        <dd>{percent(metrics.ratios.aiDeclarationRate)}</dd>
                      </div>
                    </dl>
                    <p className={styles.orgCoverage}>
                      {Object.entries(metrics.coverage).map(([key, value]) => (
                        <span key={key}>
                          {copy.coverageKeys[key] ?? key}: {copy.coverageValues[value] ?? value}
                        </span>
                      ))}
                    </p>
                  </>
                ) : null}

                <div className={styles.orgReportFoot}>
                  <button type="button" className={styles.orgGoQuiet} onClick={() => window.print()}>
                    <Printer aria-hidden /> {copy.print}
                  </button>
                  {latest.status === 'draft' ? (
                    <button type="button" className={styles.orgGo} onClick={() => issueReport(latest.id)} disabled={reportBusy}>
                      {copy.issue}
                    </button>
                  ) : null}
                </div>
              </article>
            ) : null}
          </div>
        ) : null}
      </section>
    </main>
  );
}
