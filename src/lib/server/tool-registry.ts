import { z } from 'zod';

/**
 * Tool Registry — Phase 0 Foundation
 *
 * Unified registration and discovery for all atomic capabilities.
 * Every external service or internal utility is wrapped as a Tool
 * so that Capabilities can compose them declaratively.
 */

/** Structured error thrown when a tool execution fails. */
export class ToolExecutionError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly toolName: string;
  readonly detail: unknown;

  constructor(opts: { code: string; retryable: boolean; toolName: string; detail?: unknown; message?: string }) {
    super(opts.message ?? `Tool "${opts.toolName}" failed with code ${opts.code}`);
    this.name = 'ToolExecutionError';
    this.code = opts.code;
    this.retryable = opts.retryable;
    this.toolName = opts.toolName;
    this.detail = opts.detail;
  }
}

/** Default per-tool timeout in milliseconds. */
const DEFAULT_TOOL_TIMEOUT_MS = 10_000;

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

// Use globalThis to survive Next.js hot-reload (module re-evaluation)
const registry: Map<string, Tool> = (globalThis as Record<string, unknown>).__mymaicToolRegistry as Map<string, Tool> ?? new Map<string, Tool>();
(globalThis as Record<string, unknown>).__mymaicToolRegistry = registry;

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
    throw new ToolExecutionError({
      code: 'TOOL_NOT_FOUND',
      retryable: false,
      toolName: toolId,
      message: `Tool not found: ${toolId}`,
    });
  }

  // Validate input if schema is provided
  if (tool.inputSchema) {
    const parsed = tool.inputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ToolExecutionError({
        code: 'VALIDATION_ERROR',
        retryable: false,
        toolName: toolId,
        detail: parsed.error.issues,
        message: `Tool input validation failed for ${toolId}: ${parsed.error.message}`,
      });
    }
  }

  // Per-tool timeout (default 10 s)
  const timeoutMs = DEFAULT_TOOL_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const result = await Promise.race([
      tool.execute(input, context) as Promise<TOutput>,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new ToolExecutionError({
              code: 'TIMEOUT',
              retryable: true,
              toolName: toolId,
              detail: { timeoutMs },
              message: `Tool "${toolId}" timed out after ${timeoutMs}ms`,
            }),
          );
        }, timeoutMs);
      }),
    ]);
    return result;
  } catch (err) {
    if (err instanceof ToolExecutionError) throw err;
    throw new ToolExecutionError({
      code: 'EXECUTION_ERROR',
      retryable: true,
      toolName: toolId,
      detail: err,
      message: err instanceof Error ? err.message : String(err),
    });
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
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
