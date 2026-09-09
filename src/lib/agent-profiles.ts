import type { CourseDraft, GeneratedAgent } from '@/lib/types';

export const AGENT_ROLES = ['teacher', 'assistant', 'student'] as const;

export const AGENT_PROFILE_LIBRARY: GeneratedAgent[] = [
  {
    id: 'agent-teacher',
    name: 'AI Teacher',
    role: 'teacher',
    persona: 'Leads the lesson and pace.',
    accentColor: '#4966ff',
  },
  {
    id: 'agent-assistant',
    name: 'AI Assistant',
    role: 'assistant',
    persona: 'Adds examples and checks understanding.',
    accentColor: '#ff9f44',
  },
  {
    id: 'agent-curious-student',
    name: 'Curious Student',
    role: 'student',
    persona: 'Keeps asking why.',
    accentColor: '#18b89f',
  },
  {
    id: 'agent-note-taker',
    name: 'Note Taker',
    role: 'student',
    persona: 'Captures key points.',
    accentColor: '#5f8bf3',
  },
  {
    id: 'agent-debater',
    name: 'Critical Thinker',
    role: 'student',
    persona: 'Challenges assumptions.',
    accentColor: '#d678d8',
  },
];

export const DEFAULT_SELECTED_AGENT_IDS = [
  'agent-teacher',
  'agent-assistant',
  'agent-curious-student',
];

function ensureRoleCoverage(agents: GeneratedAgent[]) {
  const hasTeacher = agents.some((agent) => agent.role === 'teacher');
  const hasStudent = agents.some((agent) => agent.role === 'student');

  const next = [...agents];

  if (!hasTeacher) {
    const teacher = AGENT_PROFILE_LIBRARY.find((agent) => agent.role === 'teacher');
    if (teacher) next.unshift(teacher);
  }

  if (!hasStudent) {
    const student = AGENT_PROFILE_LIBRARY.find((agent) => agent.role === 'student');
    if (student) next.push(student);
  }

  return next;
}

export function resolveAgentsFromDraft(draft: CourseDraft): GeneratedAgent[] {
  const selectedIds = draft.agentConfig?.selectedIds || DEFAULT_SELECTED_AGENT_IDS;
  const selected = AGENT_PROFILE_LIBRARY.filter((agent) => selectedIds.includes(agent.id));

  if (draft.agentConfig?.mode === 'auto') {
    const autoDefault = AGENT_PROFILE_LIBRARY.filter((agent) =>
      DEFAULT_SELECTED_AGENT_IDS.includes(agent.id),
    );
    return ensureRoleCoverage(autoDefault);
  }

  if (selected.length === 0) {
    const fallback = AGENT_PROFILE_LIBRARY.filter((agent) =>
      DEFAULT_SELECTED_AGENT_IDS.includes(agent.id),
    );
    return ensureRoleCoverage(fallback);
  }

  return ensureRoleCoverage(selected);
}
