import { promises as fs } from 'node:fs';
import { dataPath } from '@/lib/server/runtime-paths';
import { isStandaloneLearnerId } from '@/lib/server/learner-profile';
import path from 'node:path';

const AGENT_MEMORY_DIR = dataPath('agent-memories');

function getStorageKey(learnerId: string, agentId: string): string {
  return Buffer.from(`${learnerId}:${agentId}`, 'utf8').toString('base64url');
}

export interface AgentObservation {
  timestamp: number;
  category: 'strength' | 'weakness' | 'preference' | 'milestone';
  content: string;
}

export interface AgentMemory {
  learnerId: string;
  agentId: string;
  observations: AgentObservation[];
  personalizationSnippet: string;
}

async function ensureDir() {
  await fs.mkdir(AGENT_MEMORY_DIR, { recursive: true });
}

function getFilePath(learnerId: string, agentId: string): string {
  return path.join(AGENT_MEMORY_DIR, `${getStorageKey(learnerId, agentId)}.json`);
}

export async function getAgentMemory(learnerId: string, agentId: string): Promise<AgentMemory | null> {
  try {
    const raw = await fs.readFile(getFilePath(learnerId, agentId), 'utf-8');
    return JSON.parse(raw) as AgentMemory;
  } catch {
    return null;
  }
}

export async function saveAgentMemory(memory: AgentMemory): Promise<void> {
  // K-18：`standalone-*` 是一次性临时 id，不落盘（同 saveLearnerProfile 的理由）。
  // 注意本文件的文件名编码是 base64url(`${learnerId}:${agentId}`)，判断只看 learnerId。
  if (isStandaloneLearnerId(memory.learnerId)) return;
  await ensureDir();
  await fs.writeFile(
    getFilePath(memory.learnerId, memory.agentId),
    JSON.stringify(memory, null, 2),
    'utf-8',
  );
}

export async function getOrCreateAgentMemory(learnerId: string, agentId: string): Promise<AgentMemory> {
  const existing = await getAgentMemory(learnerId, agentId);
  if (existing) return existing;
  const memory: AgentMemory = {
    learnerId,
    agentId,
    observations: [],
    personalizationSnippet: '',
  };
  await saveAgentMemory(memory);
  return memory;
}

export async function addAgentObservation(
  learnerId: string,
  agentId: string,
  observation: Omit<AgentObservation, 'timestamp'>,
): Promise<AgentMemory> {
  const memory = await getOrCreateAgentMemory(learnerId, agentId);
  memory.observations.push({
    timestamp: Date.now(),
    ...observation,
  });
  // Keep only last 20 observations to prevent unbounded growth
  if (memory.observations.length > 20) {
    memory.observations = memory.observations.slice(-20);
  }
  await saveAgentMemory(memory);
  return memory;
}

export async function updateAgentPersonalizationSnippet(
  learnerId: string,
  agentId: string,
  snippet: string,
): Promise<AgentMemory> {
  const memory = await getOrCreateAgentMemory(learnerId, agentId);
  memory.personalizationSnippet = snippet;
  await saveAgentMemory(memory);
  return memory;
}
