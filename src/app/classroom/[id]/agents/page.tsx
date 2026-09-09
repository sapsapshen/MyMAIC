'use client';

import { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AgentActivityCard } from '@/components/agent-activity-card';
import { AgentReviewFilters } from '@/components/agent-review-filters';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { loadClassroomSnapshot } from '@/lib/storage';
import type { AgentTraceEventType, ClassroomPayload, GeneratedAgent } from '@/lib/types';
import { ChevronLeft } from '@/components/ui/icons';

const EVENT_LABELS_I18N: Record<AgentTraceEventType, Record<'zh-CN' | 'en-US' | 'es-ES', string>> = {
  thinking: { 'zh-CN': '思考', 'en-US': 'Thinking', 'es-ES': 'Pensando' },
  tool_use: { 'zh-CN': '工具调用', 'en-US': 'Tool use', 'es-ES': 'Uso de herramienta' },
  tool_result: { 'zh-CN': '工具结果', 'en-US': 'Tool result', 'es-ES': 'Resultado de herramienta' },
  text: { 'zh-CN': '最终回复', 'en-US': 'Final reply', 'es-ES': 'Respuesta final' },
  error: { 'zh-CN': '错误', 'en-US': 'Error', 'es-ES': 'Error' },
  completed: { 'zh-CN': '已完成', 'en-US': 'Completed', 'es-ES': 'Completado' },
  failed: { 'zh-CN': '失败', 'en-US': 'Failed', 'es-ES': 'Fallido' },
};

function resolveEventLabels(lang: 'zh-CN' | 'en-US' | 'es-ES'): Record<AgentTraceEventType, string> {
  const result = {} as Record<AgentTraceEventType, string>;
  for (const key of Object.keys(EVENT_LABELS_I18N) as AgentTraceEventType[]) {
    result[key] = EVENT_LABELS_I18N[key][lang] ?? EVENT_LABELS_I18N[key]['en-US'];
  }
  return result;
}

function resolveAgentById(runAgentId: string, agents: GeneratedAgent[]): GeneratedAgent | undefined {
  return agents.find((a) => a.id === runAgentId);
}

export default function AgentReviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { isReady, language } = useUiPreferences();
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[] | null>(null);

  const classroom: ClassroomPayload | null = useMemo(() => {
    if (!params.id) return null;
    return loadClassroomSnapshot(params.id);
  }, [params.id]);

  const loading = !params.id;
  const eventLabels = useMemo(() => resolveEventLabels(language), [language]);

  const agents = useMemo(() => classroom?.agents || [], [classroom]);
  const turns = useMemo(() => classroom?.interaction?.turns || [], [classroom]);
  const runs = useMemo(() => classroom?.interaction?.runs || [], [classroom]);
  const scenes = useMemo(() => classroom?.scenes || [], [classroom]);
  const effectiveSelectedAgentIds = useMemo(
    () => selectedAgentIds ?? agents.map((agent) => agent.id),
    [agents, selectedAgentIds],
  );

  const filteredTurns = useMemo(() => {
    let result = turns;
    if (selectedSceneId) {
      result = result.filter((t) => t.sceneId === selectedSceneId);
    }
    return result;
  }, [turns, selectedSceneId]);

  const filteredRuns = useMemo(() => {
    const turnIds = new Set(filteredTurns.flatMap((t) => t.runIds));
    return runs.filter((r) => turnIds.has(r.id) && effectiveSelectedAgentIds.includes(r.agentId));
  }, [runs, filteredTurns, effectiveSelectedAgentIds]);

  const handleAgentToggle = (agentId: string) => {
    setSelectedAgentIds((prev) =>
      {
        const current = prev ?? agents.map((agent) => agent.id);
        return current.includes(agentId)
          ? current.filter((id) => id !== agentId)
          : [...current, agentId];
      },
    );
  };

  const text = language === 'zh-CN'
    ? {
        loadingEyebrow: '加载中',
        loadingTitle: '正在加载智能体活动',
        missingEyebrow: '课堂不存在',
        missingTitle: '未找到课堂数据',
        back: '返回',
        backToClassroom: '返回课堂',
        title: '智能体活动回顾',
        emptyFiltered: '当前筛选条件下没有智能体活动。',
        resetAgents: '重置为全部智能体',
        statsTurns: '轮次',
        statsRuns: '运行记录',
        statsAgents: '智能体',
        statsScene: '当前场景',
        allScenes: '全部场景',
        selectedAgentsSuffix: '个已选',
      }
    : language === 'es-ES'
      ? {
          loadingEyebrow: 'Cargando',
          loadingTitle: 'Cargando actividad de agentes',
          missingEyebrow: 'Clase no encontrada',
          missingTitle: 'No se encontraron datos del aula',
          back: 'Volver',
          backToClassroom: 'Volver al aula',
          title: 'Revision de actividad de agentes',
          emptyFiltered: 'No hay actividad de agentes con los filtros actuales.',
          resetAgents: 'Restablecer todos los agentes',
          statsTurns: 'Turnos',
          statsRuns: 'Ejecuciones',
          statsAgents: 'Agentes',
          statsScene: 'Escena actual',
          allScenes: 'Todas las escenas',
          selectedAgentsSuffix: 'seleccionados',
        }
      : {
          loadingEyebrow: 'Loading',
          loadingTitle: 'Loading agent activity',
          missingEyebrow: 'Classroom not found',
          missingTitle: 'No classroom data found',
          back: 'Back',
          backToClassroom: 'Back to classroom',
          title: 'Agent Activity Review',
          emptyFiltered: 'No agent activity matches the current filters.',
          resetAgents: 'Reset all agents',
          statsTurns: 'Turns',
          statsRuns: 'Runs',
          statsAgents: 'Agents',
          statsScene: 'Current scene',
          allScenes: 'All scenes',
          selectedAgentsSuffix: 'selected',
        };

  if (!isReady || loading) {
    return (
      <main className="uds-loading" style={{ minHeight: 'calc(100dvh - 64px)' }}>
        <div className="uds-loading__spinner uds-loading__spinner--lg" aria-hidden="true" />
        <h2 className="uds-loading__title">{text.loadingTitle}</h2>
      </main>
    );
  }

  if (!classroom) {
    return (
      <main className="cr-review-page">
        <div className="cr-review-page__empty">
          <p className="eyebrow">{text.missingEyebrow}</p>
          <h1>{text.missingTitle}</h1>
          <button type="button" className="cr-review-page__back" onClick={() => router.back()}>
            {text.back}
          </button>
        </div>
      </main>
    );
  }

  // Group runs by turn
  const turnGroups: { turnId: string; turnIndex: number; runs: typeof filteredRuns; sceneTitle?: string }[] = [];
  filteredTurns.forEach((turn, turnIdx) => {
    const turnRuns = filteredRuns.filter((r) => r.turnId === turn.id);
    if (turnRuns.length > 0) {
      turnGroups.push({
        turnId: turn.id,
        turnIndex: turnIdx,
        runs: turnRuns,
        sceneTitle: turn.sceneTitle,
      });
    }
  });

  return (
    <main className="cr-review-page ss-page">
      <header className="cr-review-page__header ss-hero" style={{ padding: '36px 0 28px' }}>
        <div className="ss-container">
        <button type="button" className="cr-review-page__back ss-btn ss-btn--quiet" onClick={() => router.back()}>
          <ChevronLeft />
          {text.backToClassroom}
        </button>
        <h1 className="ss-title">{text.title}</h1>
        <p className="cr-review-page__subtitle">{classroom.title}</p>
        <div className="cr-review-page__stats" aria-label="review overview">
          <div className="cr-review-page__stat">
            <span>{text.statsTurns}</span>
            <strong>{filteredTurns.length}</strong>
          </div>
          <div className="cr-review-page__stat">
            <span>{text.statsRuns}</span>
            <strong>{filteredRuns.length}</strong>
          </div>
          <div className="cr-review-page__stat">
            <span>{text.statsAgents}</span>
            <strong>{effectiveSelectedAgentIds.length} {text.selectedAgentsSuffix}</strong>
          </div>
          <div className="cr-review-page__stat">
            <span>{text.statsScene}</span>
            <strong>{scenes.find((scene) => scene.id === selectedSceneId)?.title ?? text.allScenes}</strong>
          </div>
        </div>
        </div>
      </header>

      <AgentReviewFilters
        scenes={scenes}
        agents={agents}
        selectedSceneId={selectedSceneId}
        selectedAgentIds={effectiveSelectedAgentIds}
        onSceneChange={setSelectedSceneId}
        onAgentToggle={handleAgentToggle}
        language={language}
      />

      <div className="cr-review-page__content">
        {turnGroups.length === 0 ? (
          <div className="cr-review-page__empty">
            <p>{text.emptyFiltered}</p>
            <button type="button" className="cr-review-page__back" onClick={() => setSelectedAgentIds(null)}>
              {text.resetAgents}
            </button>
          </div>
        ) : (
          turnGroups.map((group) => (
            <section key={group.turnId} className="cr-review-page__turn-group">
              <h2 className="cr-review-page__turn-header">
                <span className="cr-review-page__turn-badge">
                  {language === 'zh-CN' ? `第 ${group.turnIndex + 1} 轮` : language === 'es-ES' ? `Turno ${group.turnIndex + 1}` : `Turn ${group.turnIndex + 1}`}
                </span>
                {group.sceneTitle && (
                  <span className="cr-review-page__scene">
                    {language === 'zh-CN' ? '场景' : language === 'es-ES' ? 'Escena' : 'Scene'}: {group.sceneTitle}
                  </span>
                )}
              </h2>
              <div className="cr-review-page__cards">
                {group.runs.map((run) => (
                  <AgentActivityCard
                    key={run.id}
                    run={run}
                    agent={resolveAgentById(run.agentId, agents)}
                    expanded
                    language={language}
                    eventLabels={eventLabels}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </main>
  );
}
