'use client';

import type { GeneratedAgent, GeneratedScene } from '@/lib/types';

interface AgentReviewFiltersProps {
  scenes: GeneratedScene[];
  agents: GeneratedAgent[];
  selectedSceneId: string | null;
  selectedAgentIds: string[];
  onSceneChange: (sceneId: string | null) => void;
  onAgentToggle: (agentId: string) => void;
  language: 'zh-CN' | 'en-US' | 'es-ES';
}

export function AgentReviewFilters({
  scenes,
  agents,
  selectedSceneId,
  selectedAgentIds,
  onSceneChange,
  onAgentToggle,
  language,
}: AgentReviewFiltersProps) {
  const text = language === 'zh-CN'
    ? {
        sceneFilter: '场景',
        agentFilter: '智能体',
        allScenes: '全部场景',
        allAgents: '全选',
      }
    : language === 'es-ES'
      ? {
          sceneFilter: 'Escena',
          agentFilter: 'Agente',
          allScenes: 'Todas las escenas',
          allAgents: 'Seleccionar todos',
        }
      : {
          sceneFilter: 'Scene',
          agentFilter: 'Agent',
          allScenes: 'All scenes',
          allAgents: 'Select all',
        };

  const hasSceneFilter = scenes.length > 1;

  return (
    <div className="cr-review-filters">
      {hasSceneFilter && (
        <div className="cr-review-filters__group">
          <label className="cr-review-filters__label">{text.sceneFilter}</label>
          <select
            className="cr-review-filters__select"
            value={selectedSceneId || ''}
            onChange={(e) => onSceneChange(e.target.value || null)}
          >
            <option value="">{text.allScenes}</option>
            {scenes.map((scene) => (
              <option key={scene.id} value={scene.id}>{scene.title}</option>
            ))}
          </select>
        </div>
      )}

      <div className="cr-review-filters__group">
        <label className="cr-review-filters__label">{text.agentFilter}</label>
        <div className="cr-review-filters__chips">
          {agents.map((agent) => (
            <button
              key={agent.id}
              type="button"
              className={`cr-review-filters__chip ${selectedAgentIds.includes(agent.id) ? 'cr-review-filters__chip--active' : ''}`}
              style={{
                borderColor: selectedAgentIds.includes(agent.id) ? agent.accentColor : undefined,
                backgroundColor: selectedAgentIds.includes(agent.id) ? `${agent.accentColor}18` : undefined,
              }}
              onClick={() => onAgentToggle(agent.id)}
            >
              {agent.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
