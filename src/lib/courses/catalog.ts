/**
 * Open-source course catalogue for MyMAIC learning paths.
 *
 * Source of truth: GitHub repositories verified on 2026-11-17 via the GitHub
 * API (stars, SPDX license, last push). The sibling SILS project ships the same
 * course ids in `assets/external-courses-data.js`; keep ids aligned.
 *
 * IMPORTANT: this catalogue stores metadata and short original descriptions
 * ONLY. It never copies upstream chapters, notebooks, images or code. Every
 * generated curriculum node carries a resource pointing back to the repository
 * with its license, so attribution survives into the database.
 */

import type { NodeKind } from '../learning-path/schema.ts';

export interface CourseTopic {
  /** Kebab-case, must satisfy NODE_KEY_PATTERN. Unique within a course. */
  key: string;
  title: string;
  kind: NodeKind;
  objective: string;
  concepts: string[];
  practice: string;
  /** Node keys inside the same course that must come before this one. */
  dependsOn?: string[];
  /** Optional; a default pitfall is added by the adapter when omitted. */
  pitfalls?: string[];
}

export interface OpenCourse {
  /** Shared id with the SILS catalogue. */
  id: string;
  repo: string;
  url: string;
  license: string;
  /** Display name; ASCII where possible so it survives every UI locale. */
  name: string;
  lessons: string;
  languages: string;
  relevance: { sils: number; mymaic: number };
  audience: 'shared' | 'sils' | 'mymaic';
  /** Chapter numbers in SILS (ms-cookbook) this course extends. */
  silsChapters: number[];
  topics: CourseTopic[];
}

/** Date the repository metadata (stars, license, last push) was verified. */
export const CATALOG_VERIFIED_ON = '2026-11-17';

export const OPEN_COURSES: readonly OpenCourse[] = [
  {
    id: 'ms-genai-beginners',
    repo: 'microsoft/generative-ai-for-beginners',
    url: 'https://github.com/microsoft/generative-ai-for-beginners',
    license: 'MIT',
    name: 'Generative AI for Beginners',
    lessons: '21',
    languages: 'zh / en / es +50',
    relevance: { sils: 5, mymaic: 4 },
    audience: 'shared',
    silsChapters: [1, 5, 15, 26, 28],
    topics: [
      {
        key: 'genai-model-selection',
        title: 'Compare and select an LLM',
        kind: 'concept',
        objective: 'Choose a model for a teaching task using capability, cost and license criteria.',
        concepts: ['model card', 'context window', 'license', 'benchmark'],
        practice: 'Fill a comparison table for three candidate models and justify one pick.',
      },
      {
        key: 'genai-prompt-fundamentals',
        title: 'Prompt fundamentals for teaching',
        kind: 'concept',
        objective: 'Write prompts that produce stable, inspectable classroom material.',
        concepts: ['role', 'constraint', 'output format', 'iteration'],
        practice: 'Rewrite one loose teaching prompt into an explicit, testable prompt.',
        dependsOn: ['genai-model-selection'],
      },
      {
        key: 'genai-rag-app',
        title: 'Build a search-grounded assistant',
        kind: 'lab',
        objective: 'Ground answers in provided course material instead of model memory.',
        concepts: ['embedding', 'retrieval', 'citation', 'grounding'],
        practice: 'Assemble a small retrieval pipeline and log the source of each answer.',
        dependsOn: ['genai-prompt-fundamentals'],
      },
      {
        key: 'genai-responsible-use',
        title: 'Apply responsible GenAI checks',
        kind: 'practice',
        objective: 'Audit a generated lesson for bias, leakage and unsafe claims.',
        concepts: ['bias', 'privacy', 'safety review', 'human oversight'],
        practice: 'Run a checklist against one generated scene and record three fixes.',
        dependsOn: ['genai-rag-app'],
      },
    ],
  },
  {
    id: 'ms-agents-beginners',
    repo: 'microsoft/ai-agents-for-beginners',
    url: 'https://github.com/microsoft/ai-agents-for-beginners',
    license: 'MIT',
    name: 'AI Agents for Beginners',
    lessons: '18',
    languages: 'en +50',
    relevance: { sils: 5, mymaic: 5 },
    audience: 'shared',
    silsChapters: [26, 27, 28, 32, 33],
    topics: [
      {
        key: 'agent-loop',
        title: 'The agent loop',
        kind: 'concept',
        objective: 'Explain how observation, reasoning and action form a bounded loop.',
        concepts: ['agent loop', 'tool call', 'termination', 'trace'],
        practice: 'Draw the loop for one teaching assistant task with an explicit stop condition.',
      },
      {
        key: 'agent-tool-use',
        title: 'Tool use and function calling',
        kind: 'practice',
        objective: 'Give an agent one narrow tool and make its calls observable.',
        concepts: ['function schema', 'argument validation', 'error path', 'trace'],
        practice: 'Define a tool schema, call it once, and inspect the resulting trace.',
        dependsOn: ['agent-loop'],
        pitfalls: ['Giving the agent tools with overlapping responsibilities', 'Ignoring the tool error path'],
      },
      {
        key: 'agent-memory',
        title: 'Working memory and context',
        kind: 'concept',
        objective: 'Separate short-term context from durable memory in a classroom session.',
        concepts: ['context window', 'summary', 'durable memory', 'retrieval'],
        practice: 'Draft a memory policy: what to keep, what to summarize, what to drop.',
        dependsOn: ['agent-loop'],
      },
      {
        key: 'agent-multi-role',
        title: 'Multi-agent classroom roles',
        kind: 'lab',
        objective: 'Coordinate teacher, tutor, student and critic roles without runaway turns.',
        concepts: ['role set', 'handoff', 'turn budget', 'conflict resolution'],
        practice: 'Configure a four-role discussion with a fixed maximum round count.',
        dependsOn: ['agent-tool-use', 'agent-memory'],
      },
      {
        key: 'agent-evaluation',
        title: 'Evaluate an agent workflow',
        kind: 'practice',
        objective: 'Measure agent output with a repeatable rubric instead of a vibe check.',
        concepts: ['rubric', 'trace review', 'regression set', 'failure mode'],
        practice: 'Score three traces with the same rubric and name one regression case.',
        dependsOn: ['agent-multi-role'],
      },
    ],
  },
  {
    id: 'hf-agents-course',
    repo: 'huggingface/agents-course',
    url: 'https://github.com/huggingface/agents-course',
    license: 'Apache-2.0',
    name: 'Hugging Face Agents Course',
    lessons: '4 units',
    languages: 'en',
    relevance: { sils: 4, mymaic: 5 },
    audience: 'shared',
    silsChapters: [26, 32, 33],
    topics: [
      {
        key: 'hf-agent-loop',
        title: 'Agent loop with open models',
        kind: 'concept',
        objective: 'Build an agent on an open model rather than a closed API only.',
        concepts: ['smolagents', 'code agent', 'open model', 'tool call'],
        practice: 'Compare one closed-model and one open-model agent loop.',
      },
      {
        key: 'hf-tool-calling',
        title: 'Tool calling in practice',
        kind: 'practice',
        objective: 'Ship a small tool-using agent and inspect every intermediate step.',
        concepts: ['tool schema', 'step trace', 'guardrail'],
        practice: 'Run a two-step agent task and annotate each tool call.',
        dependsOn: ['hf-agent-loop'],
      },
      {
        key: 'hf-agentic-rag',
        title: 'Agentic RAG',
        kind: 'lab',
        objective: 'Let the agent decide when to retrieve and when to answer directly.',
        concepts: ['retrieval decision', 'source citation', 'grounding'],
        practice: 'Log retrieval decisions for five questions and check the citations.',
        dependsOn: ['hf-tool-calling'],
      },
      {
        key: 'hf-agent-eval',
        title: 'Evaluation harness for agents',
        kind: 'practice',
        objective: 'Turn agent quality into a rerunnable measurement.',
        concepts: ['test set', 'metric', 'error analysis'],
        practice: 'Build a five-case eval set and report a before/after score.',
        dependsOn: ['hf-agentic-rag'],
      },
    ],
  },
  {
    id: 'ms-mcp-beginners',
    repo: 'microsoft/mcp-for-beginners',
    url: 'https://github.com/microsoft/mcp-for-beginners',
    license: 'MIT',
    name: 'MCP for Beginners',
    lessons: '13 modules',
    languages: 'en +50',
    relevance: { sils: 5, mymaic: 3 },
    audience: 'sils',
    silsChapters: [27, 30, 31],
    topics: [
      {
        key: 'mcp-fundamentals',
        title: 'MCP fundamentals',
        kind: 'concept',
        objective: 'Explain how MCP separates tools, resources and prompts from the host.',
        concepts: ['MCP', 'host', 'client', 'server', 'transport'],
        practice: 'Map one classroom tool to the MCP host/client/server trio.',
      },
      {
        key: 'mcp-server',
        title: 'Build an MCP server',
        kind: 'lab',
        objective: 'Expose one deterministic tool through a minimal MCP server.',
        concepts: ['tool registration', 'schema', 'stdio transport'],
        practice: 'Register one tool, list it from a client, and call it once.',
        dependsOn: ['mcp-fundamentals'],
      },
      {
        key: 'mcp-client',
        title: 'Build an MCP client',
        kind: 'lab',
        objective: 'Connect a client to a server and handle capability discovery.',
        concepts: ['capability negotiation', 'session', 'error handling'],
        practice: 'Write a client that lists tools then invokes one with valid arguments.',
        dependsOn: ['mcp-server'],
      },
      {
        key: 'mcp-agent-integration',
        title: 'Connect an agent through MCP',
        kind: 'practice',
        objective: 'Let an agent use MCP tools under an explicit permission boundary.',
        concepts: ['permission', 'tool allowlist', 'audit'],
        practice: 'Define an allowlist and record which tools the agent actually called.',
        dependsOn: ['mcp-client'],
      },
    ],
  },
  {
    id: 'datawhale-self-llm',
    repo: 'datawhalechina/self-llm',
    url: 'https://github.com/datawhalechina/self-llm',
    license: 'Apache-2.0',
    name: 'self-llm Open Model Cookbook',
    lessons: 'multi-model',
    languages: 'zh',
    relevance: { sils: 5, mymaic: 2 },
    audience: 'sils',
    silsChapters: [9, 11, 12, 13],
    topics: [
      {
        key: 'llm-runtime-setup',
        title: 'Prepare an open-model runtime',
        kind: 'concept',
        objective: 'Set up a Linux/Python runtime that can actually load an open model.',
        concepts: ['CUDA', 'dependency pinning', 'model cache', 'GPU budget'],
        practice: 'Write an environment checklist with a verified model load.',
      },
      {
        key: 'lora-finetune',
        title: 'Run a LoRA fine-tune',
        kind: 'lab',
        objective: 'Adapt one open model with LoRA on a small domain dataset.',
        concepts: ['LoRA', 'dataset format', 'hyperparameter', 'checkpoint'],
        practice: 'Train one adapter and save the exact configuration used.',
        dependsOn: ['llm-runtime-setup'],
      },
      {
        key: 'model-quantization',
        title: 'Quantize for constrained hardware',
        kind: 'practice',
        objective: 'Trade precision for memory without losing the task behavior.',
        concepts: ['INT8', 'INT4', 'perplexity', 'VRAM'],
        practice: 'Measure memory and one quality metric before and after quantization.',
        dependsOn: ['lora-finetune'],
      },
      {
        key: 'open-model-deploy',
        title: 'Deploy the adapted model',
        kind: 'lab',
        objective: 'Serve the fine-tuned model behind a stable inference endpoint.',
        concepts: ['inference server', 'batching', 'health check', 'version pinning'],
        practice: 'Deploy one endpoint and run a five-request smoke test.',
        dependsOn: ['model-quantization'],
      },
    ],
  },
  {
    id: 'mlabonne-llm-course',
    repo: 'mlabonne/llm-course',
    url: 'https://github.com/mlabonne/llm-course',
    license: 'Apache-2.0',
    name: 'LLM Course',
    lessons: '3 tracks',
    languages: 'en',
    relevance: { sils: 5, mymaic: 3 },
    audience: 'sils',
    silsChapters: [1, 3, 6, 15, 34, 35],
    topics: [
      {
        key: 'transformer-foundations',
        title: 'Transformer foundations',
        kind: 'concept',
        objective: 'Connect tokenization, attention and decoding to observable model behavior.',
        concepts: ['token', 'attention', 'decoding', 'context length'],
        practice: 'Explain one generation failure using token and context concepts.',
      },
      {
        key: 'llm-evaluation',
        title: 'Evaluate LLMs with a benchmark',
        kind: 'practice',
        objective: 'Produce a comparable evaluation report before changing a model.',
        concepts: ['benchmark', 'baseline', 'metric', 'contamination'],
        practice: 'Run one small benchmark and record its limits in two sentences.',
        dependsOn: ['transformer-foundations'],
      },
      {
        key: 'llm-rag-pipeline',
        title: 'Assemble a RAG pipeline',
        kind: 'lab',
        objective: 'Build retrieval plus generation with traceable sources.',
        concepts: ['chunking', 'embedding', 'rerank', 'citation'],
        practice: 'Run five queries and check each answer against its retrieved source.',
        dependsOn: ['llm-evaluation'],
      },
      {
        key: 'llm-quantize-deploy',
        title: 'Quantize and deploy',
        kind: 'lab',
        objective: 'Move a model from notebook to a resource-bounded runtime.',
        concepts: ['quantization', 'throughput', 'latency', 'serving'],
        practice: 'Benchmark latency and memory at two precision settings.',
        dependsOn: ['llm-rag-pipeline'],
      },
    ],
  },
  {
    id: 'dair-prompt-guide',
    repo: 'dair-ai/Prompt-Engineering-Guide',
    url: 'https://github.com/dair-ai/Prompt-Engineering-Guide',
    license: 'MIT',
    name: 'Prompt Engineering Guide',
    lessons: 'reference',
    languages: 'en +10',
    relevance: { sils: 3, mymaic: 5 },
    audience: 'mymaic',
    silsChapters: [5, 19],
    topics: [
      {
        key: 'prompt-patterns',
        title: 'Prompt patterns catalogue',
        kind: 'concept',
        objective: 'Recognize when to use role, format and constraint patterns.',
        concepts: ['role prompting', 'output format', 'constraint', 'delimiter'],
        practice: 'Label the patterns used in three existing teaching prompts.',
      },
      {
        key: 'few-shot-cot',
        title: 'Few-shot and chain-of-thought',
        kind: 'practice',
        objective: 'Use examples and reasoning scaffolding without bloating the prompt.',
        concepts: ['few-shot', 'chain-of-thought', 'example selection', 'token cost'],
        practice: 'Build a four-example prompt and ablate one example to see the change.',
        dependsOn: ['prompt-patterns'],
      },
      {
        key: 'context-engineering',
        title: 'Context engineering',
        kind: 'concept',
        objective: 'Treat context as a budget to allocate, not an unlimited dump.',
        concepts: ['context budget', 'compression', 'retrieval', 'attention decay'],
        practice: 'Rewrite a long prompt into a compact context plus two retrieved facts.',
        dependsOn: ['few-shot-cot'],
      },
      {
        key: 'prompt-evaluation',
        title: 'Evaluate prompt changes',
        kind: 'practice',
        objective: 'Decide whether a prompt edit actually improved generation quality.',
        concepts: ['A/B set', 'rubric', 'regression', 'seed'],
        practice: 'Score five outputs before and after one prompt edit.',
        dependsOn: ['context-engineering'],
      },
    ],
  },
  {
    id: 'datawhale-hello-agents',
    repo: 'datawhalechina/hello-agents',
    url: 'https://github.com/datawhalechina/hello-agents',
    license: 'Other (see repository LICENSE)',
    name: 'Hello-Agents',
    lessons: 'multi-chapter',
    languages: 'zh',
    relevance: { sils: 4, mymaic: 5 },
    audience: 'mymaic',
    silsChapters: [26, 27, 28, 32, 33],
    topics: [
      {
        key: 'agent-patterns',
        title: 'Classic agent patterns',
        kind: 'concept',
        objective: 'Name the patterns behind reflection, planning and tool use.',
        concepts: ['reflection', 'planning', 'tool use', 'pattern trade-off'],
        practice: 'Match three classroom scenarios to an appropriate agent pattern.',
      },
      {
        key: 'agent-planning',
        title: 'Planning for a lesson session',
        kind: 'practice',
        objective: 'Turn a teaching goal into bounded steps with explicit checkpoints.',
        concepts: ['task decomposition', 'checkpoint', 'replanning'],
        practice: 'Draft a five-step plan and mark where the agent must stop and ask.',
        dependsOn: ['agent-patterns'],
      },
      {
        key: 'agent-memory-system',
        title: 'Agent memory systems',
        kind: 'concept',
        objective: 'Design a memory layer that survives a multi-session course.',
        concepts: ['episodic memory', 'semantic memory', 'summary', 'retrieval'],
        practice: 'Decide what a tutor remembers between two classrooms.',
        dependsOn: ['agent-planning'],
      },
      {
        key: 'hello-multi-agent',
        title: 'Multi-agent collaboration',
        kind: 'lab',
        objective: 'Run a role-based collaboration and inspect its handoffs.',
        concepts: ['role set', 'handoff', 'shared state', 'moderator'],
        practice: 'Configure three roles and review one full handoff trace.',
        dependsOn: ['agent-memory-system'],
      },
      {
        key: 'hello-mcp',
        title: 'MCP in agent projects',
        kind: 'practice',
        objective: 'Attach an external tool to the agent through a standard protocol.',
        concepts: ['MCP', 'tool boundary', 'permission'],
        practice: 'Connect one tool and document the permission boundary.',
        dependsOn: ['hello-multi-agent'],
      },
    ],
  },
];

/** Ids shared with the SILS catalogue; a drift here means one site went stale. */
export const OPEN_COURSE_IDS: readonly string[] = OPEN_COURSES.map((course) => course.id);

export function findCourse(id: string): OpenCourse | undefined {
  return OPEN_COURSES.find((course) => course.id === id);
}
