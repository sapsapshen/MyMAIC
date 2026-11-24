import { deepSeekLlmClient, isLlmConfigured, type LlmClient } from '@/modules/kernel';
import { withLearnerProfile } from '@/lib/server/learner-profile';
import {
  assessmentDraftSchema,
  normalizeAssessmentItems,
  type AssessmentAiPolicy,
  type AssessmentDraft,
  type AssessmentGeneratedBy,
  type AssessmentItem,
  type AssessmentKind,
} from './schema.ts';

export interface AssessmentGenerationInput {
  kind: AssessmentKind;
  topic: string;
  outline?: string;
  subject?: string;
  durationMinutes?: number;
  aiPolicy?: AssessmentAiPolicy;
  /** 呈现语言；不在三语之内时回落中文模板，因此这里接受任意字符串。 */
  language?: string;
  /**
   * 学习者 ID。带上时会注入该 learner 的画像（prefs / 误区账本 / 课程位置），
   * 让测评题目贴着这个人的实际情况出，而不是通用模板。
   */
  learnerId?: string;
}

export interface AssessmentGenerationResult {
  title: string;
  items: AssessmentItem[];
  generatedBy: AssessmentGeneratedBy;
  warnings: string[];
}

export interface AssessmentGeneratorDeps {
  llm?: Pick<LlmClient, 'json'>;
  env?: NodeJS.ProcessEnv;
}

const ITEM_COUNT: Record<AssessmentKind, number> = {
  in_class_process: 3,
  draft_chain: 4,
  oral_probe: 5,
};

const TEMPLATE_COPY: Record<
  string,
  {
    title: (topic: string) => string;
    kinds: Record<AssessmentKind, string[]>;
    artifacts: string[];
    rubric: string[];
    followups: string[];
  }
> = {
  'zh-CN': {
    title: (topic) => `${topic} · AI 抗性测评`,
    kinds: {
      in_class_process: [
        '不看资料，用三句话写出本讲最核心的结论与它成立的前提。',
        '现场完成最小任务：给出你的做法，并标注哪一步最可能出错、为什么。',
        '用你自己的话解释一个被普遍误解的点，并举一个反例。',
      ],
      draft_chain: [
        '提交初稿：只写论点与证据清单，允许用 AI 检索但必须列出提示词。',
        '提交修改稿：说明你否决了 AI 建议的哪一条，以及理由。',
        '提交定稿：写清哪些部分由 AI 生成、你如何验证。',
        '一分钟陈述：你的结论在什么条件下会失效？',
      ],
      oral_probe: [
        '这个结论是怎么来的？请复现一次推导过程。',
        '如果删掉其中一条证据，结论还成立吗？',
        '这段内容里哪一部分是 AI 写的？为什么当时那样提示？',
        '把这道题换个参数，你会怎么改做法？',
        '你在这份作业里个人贡献最大的一步是什么？',
      ],
    },
    artifacts: ['限时手写答案', '版本草稿与提示词记录', '口头答辩记录'],
    rubric: ['能复现推理过程', '证据与结论对应', '能指出失效条件', 'AI 使用已如实声明'],
    followups: ['为什么不是另一种做法？', '这一步是谁做的？', '出错时你如何自查？'],
  },
  'en-US': {
    title: (topic) => `${topic} · AI-resistant assessment`,
    kinds: {
      in_class_process: [
        'Without notes, state the core claim of this session and the condition it depends on.',
        'Complete the minimal task live: describe your approach and mark the step most likely to fail.',
        'Explain a commonly misunderstood point in your own words and give a counter-example.',
      ],
      draft_chain: [
        'Submit the first draft: claims plus evidence list; AI retrieval allowed, log the prompts.',
        'Submit the revision: name one AI suggestion you rejected and why.',
        'Submit the final: state which parts are AI-generated and how you verified them.',
        'One-minute statement: under what condition does your conclusion break?',
      ],
      oral_probe: [
        'How did you reach this conclusion? Reproduce the derivation.',
        'If one piece of evidence is removed, does the conclusion hold?',
        'Which part was written by AI, and why did you prompt it that way?',
        'Change one parameter: how would your approach adapt?',
        'What was your single largest personal contribution here?',
      ],
    },
    artifacts: ['Timed in-class answer', 'Draft versions and prompt log', 'Oral defence note'],
    rubric: ['Reproduces the reasoning', 'Evidence matches the claim', 'Names failure conditions', 'AI use declared honestly'],
    followups: ['Why not the alternative approach?', 'Who produced this step?', 'How did you check it when it failed?'],
  },
  'es-ES': {
    title: (topic) => `${topic} · evaluación resistente a la IA`,
    kinds: {
      in_class_process: [
        'Sin apuntes, enuncia la conclusión central de la sesión y la condición de la que depende.',
        'Resuelve la tarea mínima en vivo: describe tu enfoque y marca el paso más frágil.',
        'Explica con tus palabras un punto malinterpretado y da un contraejemplo.',
      ],
      draft_chain: [
        'Entrega el borrador inicial: tesis y evidencia; se permite IA de búsqueda, registra los prompts.',
        'Entrega la revisión: indica qué sugerencia de la IA descartaste y por qué.',
        'Entrega la versión final: señala qué parte generó la IA y cómo la verificaste.',
        'Minuto de exposición: ¿en qué condición falla tu conclusión?',
      ],
      oral_probe: [
        '¿Cómo llegaste a esta conclusión? Repite la deducción.',
        'Si quitas una evidencia, ¿sigue en pie?',
        '¿Qué parte escribió la IA y por qué ese prompt?',
        'Cambia un parámetro: ¿cómo ajustas el método?',
        '¿Cuál fue tu mayor aportación personal?',
      ],
    },
    artifacts: ['Respuesta en clase con tiempo límite', 'Borradores y registro de prompts', 'Nota de defensa oral'],
    rubric: ['Reproduce el razonamiento', 'La evidencia sostiene la afirmación', 'Nombra condiciones de fallo', 'Declaración honesta de uso de IA'],
    followups: ['¿Por qué no el enfoque alternativo?', '¿Quién hizo este paso?', '¿Cómo lo comprobaste al fallar?'],
  },
};

function copyFor(language: string) {
  return TEMPLATE_COPY[language] ?? TEMPLATE_COPY['zh-CN'];
}

/**
 * 确定性兜底模板。
 *
 * 存在理由：本地与私有化部署经常没有可用 Key，而教师试点需要的首先是
 * "能在课堂上跑起来的测评结构"，不是文采。模板保证无 Key 也能出稿，
 * 并把降级事实写进 warnings 供 UI 如实提示。
 */
export function buildTemplateAssessment(
  input: AssessmentGenerationInput,
): AssessmentGenerationResult {
  const language = input.language ?? 'zh-CN';
  const copy = copyFor(language);
  const topic = input.topic.trim() || copy.title('').split('·')[0].trim();
  const kind = input.kind;
  const prompts = copy.kinds[kind];
  const durationMinutes = input.durationMinutes ?? 20;
  const perItem = Math.max(1, Math.round(durationMinutes / prompts.length));
  const aiPolicy = input.aiPolicy ?? (kind === 'in_class_process' ? 'forbidden' : 'disclose');

  const draft: AssessmentDraft = {
    title: copy.title(topic),
    items: prompts.map((prompt, index) => ({
      id: `${kind}_${index + 1}`,
      index,
      prompt,
      expectedArtifact: copy.artifacts[Math.min(index, copy.artifacts.length - 1)],
      timeLimitMinutes: perItem,
      aiPolicy,
      rubric: copy.rubric,
      followups: copy.followups,
    })),
  };

  return {
    title: draft.title,
    items: normalizeAssessmentItems(draft.items, aiPolicy),
    generatedBy: 'template',
    warnings: [],
  };
}

function buildPrompt(input: AssessmentGenerationInput, itemCount: number, perItem: number) {
  return [
    `Kind: ${input.kind}`,
    `Topic: ${input.topic}`,
    input.subject ? `Subject: ${input.subject}` : '',
    input.outline ? `Outline / knowledge points:\n${input.outline}` : '',
    `Total in-class budget: ${input.durationMinutes ?? 20} minutes across ${itemCount} steps (${perItem} minutes each).`,
    `Whole-plan AI policy hint: ${input.aiPolicy ?? 'disclose'}.`,
    '',
    'Rules:',
    '- Every step must be completable inside the classroom without taking work home.',
    '- Ask for reasoning, reproduction, failure conditions, and the student\'s own contribution.',
    '- Do NOT design steps that an LLM can finish in one shot (no "write an essay about X").',
    '- followups are oral probes the teacher asks face to face.',
    '- Match the language of the classroom content when the topic is not English.',
    '',
    'Return JSON only: {"title": string, "items": [{"id": string, "index": number, "prompt": string, "expectedArtifact": string, "timeLimitMinutes": number, "aiPolicy": "forbidden"|"disclose"|"allowed_cite", "rubric": string[], "followups": string[]}]}',
  ].filter(Boolean).join('\n');
}

export async function generateAssessmentPlan(
  input: AssessmentGenerationInput,
  deps: AssessmentGeneratorDeps = {},
): Promise<AssessmentGenerationResult> {
  const warnings: string[] = [];
  const env = deps.env ?? process.env;
  const llm = deps.llm ?? deepSeekLlmClient;
  const itemCount = ITEM_COUNT[input.kind] ?? 3;
  const perItem = Math.max(1, Math.round((input.durationMinutes ?? 20) / itemCount));
  const aiPolicy = input.aiPolicy ?? (input.kind === 'in_class_process' ? 'forbidden' : 'disclose');

  if (isLlmConfigured(env)) {
    try {
      const systemParts = await withLearnerProfile(
        [
          'You design AI-resistant classroom assessments: timed in-class reasoning, '
          + 'draft chains that log prompts and revisions, and oral defences. '
          + 'Never invent citations. Return strict JSON only.',
        ],
        input.learnerId,
        { language: input.language },
      );

      const raw = await llm.json<unknown>([
        // 空行分隔：画像块以 `## ` 标题开头，紧贴上一段会被读成同一段。
        { role: 'system', content: systemParts.join('\n\n') },
        { role: 'user', content: buildPrompt(input, itemCount, perItem) },
      ], { temperature: 0.5, maxTokens: 1600, timeoutMs: 90_000 });

      const parsed = assessmentDraftSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error(
          `assessment draft failed validation: ${parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')}`,
        );
      }

      return {
        title: parsed.data.title,
        items: normalizeAssessmentItems(parsed.data.items, aiPolicy),
        generatedBy: 'llm',
        warnings,
      };
    } catch (error) {
      // 上游报错原文可能夹带 API Key 片段与 request_id，教师端只保留可诊断的状态码。
      const message = error instanceof Error ? error.message : String(error);
      const status = /\b[45]\d{2}\b/.exec(message)?.[0];
      warnings.push(
        `LLM 出题失败${status ? `（HTTP ${status}）` : ''}，已使用确定性测评模板兜底。`,
      );
    }
  } else {
    warnings.push('未配置 DEEPSEEK_API_KEY，已使用确定性测评模板兜底。');
  }

  const fallback = buildTemplateAssessment(input);
  return { ...fallback, warnings };
}
