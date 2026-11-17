/**
 * Companion Evolution Watch — 把 PenguinHarness 的自进化过程写进运行日志。
 *
 * 这是用户硬要求的落点：「自进化阶段和进化内容要能在实际运行日志中体现」。
 *
 * 观察对象（只读，不参与进化本身）：
 *   evolve/agents/<agent>/agent_state/{AGENTS.md, skills/**}   ← 当前生效的行为指令
 *   evolve/agents/<agent>/snapshots/vN.md                      ← 被采纳的历史版本
 *   evolve/bench/<agent>/scoreboard.jsonl                      ← 每轮评估结果
 *
 * 产出的事件（source='evolution'，写系统级 learnerId='*'）：
 *   evolution.observed  phase=observe   文件 hash 变化，附变更文件与行数差
 *   evolution.round     phase=evaluate  scoreboard 新增一轮，附 run_id / version / mean
 *   evolution.accepted  phase=accept    版本号进位（snapshots 出现新 vN）
 *   evolution.rollback  phase=rollback  候选未超过基线（mean <= 历史最佳）
 *
 * 注意：本模块**不修改** evolve/ 下任何文件。文件即真相，这里只做镜像与播报。
 */

import { createHash } from 'node:crypto';
import { dataPath } from '@/lib/server/runtime-paths';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { appendEvent, SYSTEM_LEARNER } from './ledger.ts';
import { publish } from '@/modules/companion';

export const COMPANION_AGENT_ID = 'study-companion';

const EVOLVE_ROOT = path.join(process.cwd(), 'evolve');
const STATE_DIR = dataPath('companion', 'evolution');

interface WatchState {
  /** 当前 agent_state 合并 hash */
  agentHash: string;
  /** 各文件 hash，用于定位"变了哪个文件" */
  fileHashes: Record<string, string>;
  /** scoreboard 已消费行数 */
  scoreboardLines: number;
  /** 已见过的最高版本号 */
  version: number;
  /** 历史最佳 mean */
  bestMean: number;
}

const DEFAULT_STATE: WatchState = {
  agentHash: '',
  fileHashes: {},
  scoreboardLines: 0,
  version: 0,
  bestMean: 0,
};

/**
 * 上一 tick 各文件的文本（仅内存）。用于生成"进化内容"的行级差异摘要；
 * 进程重启后的首次变更退化为文件级说明，不影响事件本身。
 */
const lastSeenText = new Map<string, Map<string, string>>();

function stateFile(agentId: string): string {
  return path.join(STATE_DIR, `${agentId}.json`);
}

async function readState(agentId: string): Promise<WatchState> {
  try {
    const raw = await fs.readFile(stateFile(agentId), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<WatchState>;
    return { ...DEFAULT_STATE, ...parsed };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

async function writeState(agentId: string, state: WatchState): Promise<void> {
  await fs.mkdir(STATE_DIR, { recursive: true });
  await fs.writeFile(stateFile(agentId), JSON.stringify(state, null, 2), 'utf-8');
}

async function readFileSafe(file: string): Promise<string | null> {
  try {
    return await fs.readFile(file, 'utf-8');
  } catch {
    return null;
  }
}

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

/** 收集 agent_state 下所有参与进化的文件（AGENTS.md + 各 SKILL.md）。 */
async function collectAgentFiles(agentId: string): Promise<Map<string, string>> {
  const base = path.join(EVOLVE_ROOT, 'agents', agentId, 'agent_state');
  const files = new Map<string, string>();

  const agentsMd = await readFileSafe(path.join(base, 'AGENTS.md'));
  if (agentsMd !== null) files.set('AGENTS.md', agentsMd);

  try {
    const skillsDir = path.join(base, 'skills');
    const skills = await fs.readdir(skillsDir, { withFileTypes: true });
    for (const skill of skills) {
      if (!skill.isDirectory()) continue;
      const skillFile = path.join(skillsDir, skill.name, 'SKILL.md');
      const text = await readFileSafe(skillFile);
      if (text !== null) files.set(`skills/${skill.name}/SKILL.md`, text);
    }
  } catch {
    // 无 skills 目录
  }

  return files;
}

interface ScoreboardLine {
  time?: string;
  run_id?: string;
  agent_id?: string;
  /**
   * A NUMBER in the baseline round (`1`) and a STRING in candidate rounds
   * (`"2-cand"`). Both shapes are written by `evolve/scripts/evaluate.mjs`, so
   * this must stay a union and be coerced before any string method is used.
   */
  version?: string | number;
  runs?: number;
  mean?: number;
}

export interface ClassifiedRound {
  version: string;
  isCandidate: boolean;
  mean: number;
  runs: number | null;
}

/**
 * Normalise one scoreboard line.
 *
 * The baseline round writes a numeric `version` while candidate rounds write
 * `"<n>-cand"`. Reading `version.endsWith('-cand')` directly threw
 * `d.endsWith is not a function` on the numeric baseline and aborted the entire
 * heartbeat tick — including the `runtime.tick` append — so the log silently
 * stopped after `runtime.boot`. Coerce first, then classify.
 */
export function classifyRound(line: ScoreboardLine): ClassifiedRound {
  const version = String(line.version ?? '?');
  return {
    version,
    isCandidate: version.endsWith('-cand'),
    mean: typeof line.mean === 'number' ? line.mean : 0,
    runs: typeof line.runs === 'number' ? line.runs : null,
  };
}

async function readScoreboard(agentId: string): Promise<ScoreboardLine[]> {
  const file = path.join(EVOLVE_ROOT, 'bench', agentId, 'scoreboard.jsonl');
  const raw = await readFileSafe(file);
  if (!raw) return [];
  return raw
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line) as ScoreboardLine;
      } catch {
        return null;
      }
    })
    .filter((x): x is ScoreboardLine => x !== null);
}

async function highestSnapshotVersion(agentId: string): Promise<number> {
  try {
    const dir = path.join(EVOLVE_ROOT, 'agents', agentId, 'snapshots');
    const entries = await fs.readdir(dir);
    let max = 0;
    for (const name of entries) {
      const match = /^v(\d+)\.md$/.exec(name);
      if (match) max = Math.max(max, Number(match[1]));
    }
    return max;
  } catch {
    return 0;
  }
}

/** 一行差异摘要：新增/删除行数（用于"进化内容"的可读呈现）。 */
function diffSummary(before: string, after: string): string {
  const beforeLines = new Set(before.split('\n').map((l) => l.trim()).filter(Boolean));
  const afterLines = after.split('\n').map((l) => l.trim()).filter(Boolean);
  const added: string[] = [];
  for (const line of afterLines) if (!beforeLines.has(line)) added.push(line);
  const beforeList = before.split('\n').map((l) => l.trim()).filter(Boolean);
  const afterSet = new Set(afterLines);
  const removed = beforeList.filter((line) => !afterSet.has(line));
  const head = (line: string) => (line.length > 90 ? `${line.slice(0, 87)}...` : line);
  return [
    added.length ? `+${added.length}: ${head(added[0])}` : '',
    removed.length ? `-${removed.length}: ${head(removed[0])}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
}

/**
 * 检查一轮进化状态。心跳每 tick 调用；无变化时不写任何事件（避免噪声）。
 */
export async function checkEvolution(agentId = COMPANION_AGENT_ID): Promise<void> {
  const previous = await readState(agentId);
  const files = await collectAgentFiles(agentId);

  if (files.size === 0) {
    // Agent 尚未创建（P2 之前）——静默跳过，不写日志。
    return;
  }

  const next = { ...previous };

  // ---- 1. 文件 hash 变化 → evolution.observed ----
  const fileHashes: Record<string, string> = {};
  const changedFiles: string[] = [];
  for (const [name, text] of files) {
    const hash = sha256(text);
    fileHashes[name] = hash;
    if (previous.fileHashes[name] !== hash) changedFiles.push(name);
  }
  const combinedHash = sha256(
    Array.from(files.entries())
      .map(([name, text]) => `${name}:${text}`)
      .join('\n'),
  );

  if (previous.agentHash && combinedHash !== previous.agentHash && changedFiles.length > 0) {
    // 只有第一次之后的真实变更才播报；首次建立基线不播报。
    const primary = changedFiles.includes('AGENTS.md') ? 'AGENTS.md' : changedFiles[0];
    const beforeText = lastSeenText.get(agentId)?.get(primary) ?? '';
    const summary = beforeText
      ? diffSummary(beforeText, files.get(primary) ?? '')
      : `changed: ${changedFiles.join(', ')}`;
    const event = await appendEvent({
      learnerId: SYSTEM_LEARNER,
      kind: 'evolution.observed',
      source: 'evolution',
      phase: 'observe',
      payload: {
        agentId,
        fromHash: previous.agentHash,
        toHash: combinedHash,
        changedFiles,
        summary,
      },
    });
    publish({ learnerId: SYSTEM_LEARNER, event });
  }

  next.agentHash = combinedHash;
  next.fileHashes = fileHashes;
  lastSeenText.set(agentId, files);

  // ---- 2. scoreboard 新增行 → evolution.round /accepted / rollback ----
  const scoreboard = await readScoreboard(agentId);
  if (scoreboard.length > previous.scoreboardLines) {
    const fresh = scoreboard.slice(previous.scoreboardLines);
    let bestMean = previous.bestMean;

    for (const line of fresh) {
      const { version, isCandidate, mean, runs } = classifyRound(line);

      const roundEvent = await appendEvent({
        learnerId: SYSTEM_LEARNER,
        kind: 'evolution.round',
        source: 'evolution',
        phase: 'evaluate',
        runId: line.run_id ?? null,
        payload: { agentId, version, mean, runs, candidate: isCandidate },
      });
      publish({ learnerId: SYSTEM_LEARNER, event: roundEvent });

      if (!isCandidate && mean > bestMean) {
        const acceptEvent = await appendEvent({
          learnerId: SYSTEM_LEARNER,
          kind: 'evolution.accepted',
          source: 'evolution',
          phase: 'accept',
          runId: line.run_id ?? null,
          payload: { agentId, version, mean, previousBest: bestMean },
        });
        publish({ learnerId: SYSTEM_LEARNER, event: acceptEvent });
        bestMean = mean;
      } else if (isCandidate && mean <= bestMean) {
        const rollbackEvent = await appendEvent({
          learnerId: SYSTEM_LEARNER,
          kind: 'evolution.rollback',
          source: 'evolution',
          phase: 'rollback',
          runId: line.run_id ?? null,
          payload: { agentId, candidateVersion: version, candidateMean: mean, bestMean },
        });
        publish({ learnerId: SYSTEM_LEARNER, event: rollbackEvent });
      }
    }

    next.scoreboardLines = scoreboard.length;
    next.bestMean = bestMean;
  }

  // ---- 3. snapshots 新版本 → evolution.accepted（版本进位）----
  const snapshotVersion = await highestSnapshotVersion(agentId);
  if (snapshotVersion > previous.version) {
    if (previous.version > 0 || snapshotVersion > 1) {
      const event = await appendEvent({
        learnerId: SYSTEM_LEARNER,
        kind: 'evolution.accepted',
        source: 'evolution',
        phase: 'accept',
        payload: {
          agentId,
          version: snapshotVersion,
          fromVersion: previous.version,
          reason: 'snapshot-promoted',
        },
      });
      publish({ learnerId: SYSTEM_LEARNER, event });
    }
    next.version = snapshotVersion;
  }

  await writeState(agentId, next);
}

/** 读取当前生效的进化版本（供 UI / 状态展示）。 */
export async function readEvolutionState(agentId = COMPANION_AGENT_ID): Promise<WatchState> {
  return readState(agentId);
}
