/**
 * Capability Registry — Phase 0 Foundation
 *
 * Capabilities are domain-specific workflows that orchestrate one or more Tools.
 * They represent the "business logic" layer: scene generation, quiz creation,
 * PBL sessions, deep research, etc.
 *
 * Design principle: Capabilities declare which Tools they need, but do not
 * hard-code tool implementations. This allows new Tools to be swapped in
 * without changing Capability code.
 */

import { type ToolContext, executeToolsBatch, getTool } from './tool-registry';

export interface Capability<TInput = unknown, TOutput = unknown> {
  id: string;
  name: string;
  description: string;
  domain: 'generation' | 'tutor' | 'media' | 'research';
  /** List of tool IDs this capability may invoke */
  requiredToolIds: string[];
  execute: (input: TInput, context: ToolContext) => Promise<TOutput>;
}

const registry = new Map<string, Capability>();

export function registerCapability<TInput, TOutput>(cap: Capability<TInput, TOutput>) {
  if (registry.has(cap.id)) {
    console.warn(`[capability-registry] Overwriting existing capability: ${cap.id}`);
  }
  registry.set(cap.id, cap as Capability);
}

export function getCapability(id: string): Capability | undefined {
  return registry.get(id);
}

export function listCapabilities(): Capability[] {
  return Array.from(registry.values());
}

export function listCapabilitiesByDomain(domain: Capability['domain']): Capability[] {
  return Array.from(registry.values()).filter((c) => c.domain === domain);
}

export async function executeCapability<TInput, TOutput>(
  capabilityId: string,
  input: TInput,
  context: ToolContext = {},
): Promise<TOutput> {
  const cap = getCapability(capabilityId);
  if (!cap) {
    throw new Error(`Capability not found: ${capabilityId}`);
  }
  return cap.execute(input, context) as Promise<TOutput>;
}

/**
 * Re-export batch execution from tool-registry for convenience
 * inside Capability implementations.
 */
export { executeToolsBatch, getTool };
