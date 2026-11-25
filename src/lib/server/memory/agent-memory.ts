import { promises as fs } from 'node:fs';
import { dataPath } from '@/lib/server/runtime-paths';
import { isStandaloneLearnerId } from '@/lib/server/learner-profile';
import { readStandaloneMemory, writeStandaloneMemory } from './standalone-memory-cache';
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

/**
 * Map 的 key：裸值 `learnerId:agentId`，与文件名的 base64url 编码无关。
 * get 与 save 必须共用这一个函数，否则两边拼法一分叉就互相读不到。
 */
function getMemoryKey(learnerId: string, agentId: string): string {
  return `${learnerId}:${agentId}`;
}

export async function getAgentMemory(learnerId: string, agentId: string): Promise<AgentMemory | null> {
  // K-18：`standalone-*` 不落盘，记忆在进程内 Map（同一会话内多轮仍连续）。
  if (isStandaloneLearnerId(learnerId)) {
    return readStandaloneMemory<AgentMemory>(getMemoryKey(learnerId, agentId));
  }
  try {
    const raw = await fs.readFile(getFilePath(learnerId, agentId), 'utf-8');
    return JSON.parse(raw) as AgentMemory;
  } catch {
    return null;
  }
}

export async function saveAgentMemory(memory: AgentMemory): Promise<void> {
  // K-18：`standalone-*` 是一次性临时 id，盘上不留文件；内容进进程内 Map。
  // 注意文件名的编码是 base64url(`${learnerId}:${agentId}`)，判断只看内存里的明文 learnerId。
  if (isStandaloneLearnerId(memory.learnerId)) {
    writeStandaloneMemory(getMemoryKey(memory.learnerId, memory.agentId), memory);
    return;
  }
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
