import fs from 'node:fs';
import path from 'node:path';

const CACHE = new Map<string, string>();

/**
 * Loads the evolved AGENTS.md guidance for a teaching agent.
 * File system is the source of truth (PenguinHarness §0/§8):
 * evolve/agents/<agentId>/agent_state/AGENTS.md
 * Missing file => '' (safe fallback, existing prompts unchanged).
 */
export function loadEvolvedGuidance(agentId: string): string {
  const cached = CACHE.get(agentId);
  if (cached !== undefined) return cached;
  try {
    const p = path.join(process.cwd(), 'evolve', 'agents', agentId, 'agent_state', 'AGENTS.md');
    const text = fs.readFileSync(p, 'utf8').trim();
    // Cap injection size to keep prompts stable.
    const capped = text.length > 2000 ? text.slice(0, 2000) : text;
    CACHE.set(agentId, capped);
    return capped;
  } catch {
    CACHE.set(agentId, '');
    return '';
  }
}

/** For tests / hot-reload after an evolution round. */
export function clearEvolvedGuidanceCache() {
  CACHE.clear();
}
