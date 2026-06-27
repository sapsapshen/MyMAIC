import { z } from 'zod';

/**
 * Tool Registry — Phase 0 Foundation
 *
 * Unified registration and discovery for all atomic capabilities.
 * Every external service or internal utility is wrapped as a Tool
 * so that Capabilities can compose them declaratively.
 */

export interface ToolContext {
  classroomId?: string;
  knowledgeBaseId?: string;
  learnerId?: string;
  requestId?: string;
}

export interface Tool<TInput = unknown, TOutput = unknown> {
  id: string;
  name: string;
  description: string;
  category: 'search' | 'media' | 'parse' | 'generate' | 'memory' | 'knowledge';
  inputSchema: z.ZodSchema<TInput>;
  execute: (input: TInput, context: ToolContext) => Promise<TOutput>;
}

const registry = new Map<string, Tool>();

export function registerTool<TInput, TOutput>(tool: Tool<TInput, TOutput>) {
  if (registry.has(tool.id)) {
    console.warn(`[tool-registry] Overwriting existing tool: ${tool.id}`);
  }
  registry.set(tool.id, tool as Tool);
}

export function getTool(id: string): Tool | undefined {
  return registry.get(id);
}

export function listTools(): Tool[] {
  return Array.from(registry.values());
}

export function listToolsByCategory(category: Tool['category']): Tool[] {
  return Array.from(registry.values()).filter((t) => t.category === category);
}

export async function executeTool<TInput, TOutput>(
  toolId: string,
  input: TInput,
  context: ToolContext = {},
): Promise<TOutput> {
  const tool = getTool(toolId);
  if (!tool) {
    throw new Error(`Tool not found: ${toolId}`);
  }

  // Validate input if schema is provided
  if (tool.inputSchema) {
    const parsed = tool.inputSchema.safeParse(input);
    if (!parsed.success) {
      throw new Error(
        `Tool input validation failed for ${toolId}: ${parsed.error.message}`,
      );
    }
  }

  return tool.execute(input, context) as Promise<TOutput>;
}

/**
 * Batch execute multiple tools in parallel.
 * Useful when a Capability needs to dispatch independent tool calls.
 */
export async function executeToolsBatch(
  calls: Array<{ toolId: string; input: unknown; context?: ToolContext }>,
): Promise<Array<{ toolId: string; result: unknown; error?: string }>> {
  const results = await Promise.allSettled(
    calls.map(async (call) => {
      const result = await executeTool(call.toolId, call.input, call.context ?? {});
      return { toolId: call.toolId, result };
    }),
  );

  return results.map((r, index) => {
    if (r.status === 'fulfilled') {
      return r.value;
    }
    return {
      toolId: calls[index].toolId,
      result: null,
      error: r.reason instanceof Error ? r.reason.message : String(r.reason),
    };
  });
}
