/**
 * Deep Research Capability — Phase 4
 *
 * Theme decomposition → parallel retrieval → synthesis report.
 * Composes web-search and knowledge-retrieval tools.
 */

import { executeToolsBatch } from '@/lib/server/tool-registry';
import { callDeepSeekJson } from '@/modules/kernel';
import { withLearnerProfile } from '@/lib/server/learner-profile';

export interface DeepResearchRequest {
  topic: string;
  depth: 'overview' | 'detailed' | 'comprehensive';
  knowledgeBaseId?: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  /** 学习者 ID：由调用方传入；带上时两个 LLM 阶段（拆子题、综合）都注入该 learner 的画像。 */
  learnerId?: string;
}

export interface ResearchSubtopic {
  title: string;
  query: string;
  findings: string[];
  sources: Array<{ title: string; url?: string; snippet: string }>;
}

export interface DeepResearchReport {
  topic: string;
  summary: string;
  subtopics: ResearchSubtopic[];
  sources: Array<{ title: string; url?: string; snippet: string }>;
  keyTakeaways: string[];
  suggestedScenes: Array<{ title: string; summary: string }>;
}

type SubtopicType = {
  subtopics: Array<{
    title: string;
    query: string;
  }>;
};

function isSubstantiveFinding(value?: string): value is string {
  if (!value) return false;

  const normalized = value.replace(/\s+/g, ' ').trim();
  if (!normalized) return false;
  if (normalized === 'No direct sources found.') return false;
  if (/^Collected background context for /i.test(normalized)) return false;

  return normalized.length >= 40;
}

function getResearchLocaleText(language: string) {
  if (language === 'en-US') {
    return {
      insufficientSummary: 'There is not enough grounded evidence to produce a reliable deep research summary yet. Please attach a knowledge base, narrow the topic, or provide stronger source material and try again.',
      insufficientFinding: 'Insufficient grounded evidence available.',
      synthesizedPrefix: 'Grounded research notes',
    };
  }

  if (language === 'es-ES') {
    return {
      insufficientSummary: 'Todavia no hay evidencia suficientemente fundamentada para generar un resumen de investigacion confiable. Vincula una base de conocimiento, acota el tema o aporta mejores fuentes y vuelve a intentarlo.',
      insufficientFinding: 'Evidencia fundamentada insuficiente.',
      synthesizedPrefix: 'Notas de investigacion fundamentadas',
    };
  }

  return {
    insufficientSummary: '当前缺少足够的可落地证据，无法生成可靠的深度研究总结。请补充可检索资料、绑定知识库，或缩小研究问题后重试。',
    insufficientFinding: '当前缺少足够的可靠证据。',
    synthesizedPrefix: '基于证据的研究摘要',
  };
}

/**
 * 1. Decompose topic into sub-topics using LLM.
 */
async function decomposeTopic(
  topic: string,
  depth: string,
  language: string,
  /** 画像来自它；拆子题要避开这个 learner 已经掌握的，优先补他的弱项。 */
  learnerId?: string,
): Promise<Array<{ title: string; query: string }>> {
  const depthHint =
    depth === 'comprehensive'
      ? 'Generate 5-6 specific subtopics covering technical, historical, and applied dimensions.'
      : depth === 'detailed'
        ? 'Generate 3-4 focused subtopics with clear angles.'
        : 'Generate 2-3 broad subtopics for a high-level overview.';

  try {
    const systemContent = (
      await withLearnerProfile(
        [
          `You are a research planner. Break a topic into subtopics for parallel investigation. Return strict JSON with key "subtopics". ${depthHint}`,
        ],
        learnerId,
        { language },
      )
    ).join('\n\n');

    const response = await callDeepSeekJson<SubtopicType>(
      [
        {
          role: 'system',
          content: systemContent,
        },
        {
          role: 'user',
          content: `Topic: ${topic}\nLanguage: ${language}`,
        },
      ],
      { temperature: 0.4, maxTokens: 600 },
    );
    return response.subtopics || [{ title: topic, query: topic }];
  } catch {
    const fallbackLabels = language === 'en-US'
      ? ['Overview', 'Core concepts', 'Applications']
      : language === 'es-ES'
        ? ['Resumen', 'Conceptos clave', 'Aplicaciones']
        : ['概述', '核心概念', '应用案例'];

    return [
      { title: `${topic} ${fallbackLabels[0]}`, query: `${topic} overview` },
      { title: `${topic} ${fallbackLabels[1]}`, query: `${topic} core concepts` },
      { title: `${topic} ${fallbackLabels[2]}`, query: `${topic} applications` },
    ];
  }
}

/**
 * 2. Parallel retrieval across subtopics.
 */
async function retrieveSubtopics(
  subtopics: Array<{ title: string; query: string }>,
  knowledgeBaseId?: string,
  language: DeepResearchRequest['language'] = 'zh-CN',
): Promise<ResearchSubtopic[]> {
  const calls: Array<{ toolId: string; input: Record<string, unknown> }> = subtopics.flatMap((st) => {
    const pairedCalls: Array<{ toolId: string; input: Record<string, unknown> }> = [
      {
        toolId: 'web-search',
        input: {
          draft: {
            requirement: st.query,
            language,
            webSearch: true,
            includeVoice: false,
            includeVideoSearch: false,
            includeVideoGeneration: false,
          },
        },
      },
    ];

    if (knowledgeBaseId) {
      pairedCalls.push({
        toolId: 'knowledge-retrieval',
        input: { baseId: knowledgeBaseId, query: st.query, topK: 3 },
      });
    }

    return pairedCalls;
  });

  const results = await executeToolsBatch(calls);

  return subtopics.map((st, i) => {
    const baseIndex = i * (knowledgeBaseId ? 2 : 1);
    const webResult = results[baseIndex];
    const knowledgeResult = knowledgeBaseId ? results[baseIndex + 1] : null;
    const findings: string[] = [];
    const sources: Array<{ title: string; url?: string; snippet: string }> = [];
    const seenFindings = new Set<string>();

    const pushFinding = (value?: string) => {
      const normalized = value?.replace(/\s+/g, ' ').trim();
      if (!normalized || seenFindings.has(normalized)) return;
      seenFindings.add(normalized);
      findings.push(normalized);
    };

    if (webResult && !webResult.error) {
      const data = webResult.result as {
        context?: string;
        sources?: Array<{ title: string; url?: string; kind?: string }>;
      };

      if (isSubstantiveFinding(data?.context)) {
        pushFinding(data.context);
      }

      for (const source of data?.sources?.slice(0, 3) || []) {
        const snippet = source.kind ? `${source.title} (${source.kind})` : source.title;
        sources.push({ title: source.title, url: source.url, snippet });
      }
    }

    if (knowledgeResult && !knowledgeResult.error) {
      const data = knowledgeResult.result as {
        results?: Array<{ fileName: string; heading?: string; text: string }>;
      };

      for (const result of data?.results?.slice(0, 3) || []) {
        const title = result.heading ? `${result.fileName} - ${result.heading}` : result.fileName;
        if (isSubstantiveFinding(result.text)) {
          pushFinding(result.text);
        }
        sources.push({ title, snippet: result.text });
      }
    }

    return {
      title: st.title,
      query: st.query,
      findings,
      sources,
    };
  });
}

/**
 * 3. Synthesize findings into a structured report.
 */
async function synthesizeReport(
  topic: string,
  subtopics: ResearchSubtopic[],
  language: string,
  /** 画像来自它；综合阶段决定"对这个 learner 哪些结论值得说"。 */
  learnerId?: string,
): Promise<DeepResearchReport> {
  const localeText = getResearchLocaleText(language);
  const groundedSubtopics = subtopics.filter((st) => st.findings.length > 0);
  const findingsText = groundedSubtopics
    .map((st) => `## ${st.title}\n${st.findings.map((f) => `- ${f}`).join('\n')}`)
    .join('\n\n');

  const sources: DeepResearchReport['sources'] = [];
  for (const st of subtopics) {
    for (const source of st.sources.slice(0, 3)) {
      sources.push(source);
    }
  }

  if (groundedSubtopics.length === 0) {
    return {
      topic,
      summary: localeText.insufficientSummary,
      subtopics: subtopics.map((st) => ({
        ...st,
        findings: st.findings.length > 0 ? st.findings : [localeText.insufficientFinding],
      })),
      sources,
      keyTakeaways: [],
      suggestedScenes: [],
    };
  }

  let synthesis: {
    summary: string;
    keyTakeaways: string[];
    suggestedScenes: Array<{ title: string; summary: string }>;
  };

  try {
    const synthesisSystem = (
      await withLearnerProfile(
        [
          'You are a research synthesizer. Use only the supplied grounded findings. Do not infer unsupported details. Return strict JSON with keys: summary, keyTakeaways (string[]), suggestedScenes (array of {title, summary}).',
        ],
        learnerId,
        { language },
      )
    ).join('\n\n');

    synthesis = await callDeepSeekJson<{
      summary: string;
      keyTakeaways: string[];
      suggestedScenes: Array<{ title: string; summary: string }>;
    }>(
      [
        {
          role: 'system',
          content: synthesisSystem,
        },
        {
          role: 'user',
          content: `Topic: ${topic}\nLanguage: ${language}\n\nGrounded findings only:\n${findingsText}`,
        },
      ],
      { temperature: 0.2, maxTokens: 1200 },
    );
  } catch {
    synthesis = {
      summary: `${localeText.synthesizedPrefix}: ${groundedSubtopics.map((st) => `${st.title}: ${st.findings[0]}`).join(' | ')}`,
      keyTakeaways: groundedSubtopics.flatMap((st) => st.findings.slice(0, 1)).slice(0, 4),
      suggestedScenes: [],
    };
  }

  return {
    topic,
    summary: synthesis.summary || `Research on ${topic}`,
    subtopics: subtopics.map((st) => ({
      ...st,
      findings: st.findings.length > 0 ? st.findings : [localeText.insufficientFinding],
    })),
    sources,
    keyTakeaways: synthesis.keyTakeaways || [],
    suggestedScenes: synthesis.suggestedScenes || [],
  };
}

/**
 * Run full deep research pipeline.
 */
export async function runDeepResearch(request: DeepResearchRequest): Promise<DeepResearchReport> {
  const language = request.language || 'zh-CN';
  const subtopics = await decomposeTopic(request.topic, request.depth, language, request.learnerId);
  const enriched = await retrieveSubtopics(subtopics, request.knowledgeBaseId, language);
  return synthesizeReport(request.topic, enriched, language, request.learnerId);
}

/**
 * Convert a deep research report into classroom scene drafts.
 */
export function reportToSceneDrafts(report: DeepResearchReport): Array<{ title: string; summary: string; beats: string[] }> {
  return report.suggestedScenes.map((scene) => ({
    title: scene.title,
    summary: scene.summary,
    beats: report.keyTakeaways.slice(0, 4),
  }));
}
