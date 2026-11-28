import { NextRequest } from 'next/server';
import { checkRateLimit, createRequestId, getClientIp, jsonError, jsonSuccess, parseJsonBody } from '@/lib/server/api-utils';
import { callDeepSeekJson } from '@/modules/kernel';

const LANG_LABEL: Record<string, string> = {
  'zh-CN': '简体中文',
  'en-US': 'English',
  'es-ES': 'Español',
};

interface AnalyzeBody {
  scenario?: string;
  prediction?: string;
  counterHypothesis?: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
}

/**
 * The explore page shipped three fixed scenarios whose "results" were written
 * into the bundle, so nothing on it was actually an experiment. This endpoint
 * makes the collision real: the model has to answer the learner's prediction
 * against their counter-hypothesis.
 */
export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'explore-analyze', startMs } as const;
  const rate = checkRateLimit({ key: 'explore-analyze', identifier: getClientIp(request), limit: 12, windowMs: 60_000 });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', { retryAfterSec: rate.retryAfterSec }, logContext);
  }

  const body = await parseJsonBody<AnalyzeBody>(request);
  if (!body?.scenario?.trim() || !body.prediction?.trim()) {
    return jsonError(requestId, 'Missing scenario or prediction', 400, 'EXPLORE_INVALID_PAYLOAD', undefined, logContext);
  }

  const language = ['zh-CN', 'en-US', 'es-ES'].includes(body.language ?? '') ? body.language! : 'zh-CN';
  const langLabel = LANG_LABEL[language];

  try {
    const result = await callDeepSeekJson<{
      verdict: string;
      evidence: string[];
      caveats: string[];
      nextStep: string;
    }>([
      {
        role: 'system',
        content: [
          'You are an instructional-design analyst. Judge a teaching prediction against the counter-hypothesis the learner wrote.',
          `Write every value in ${langLabel}.`,
          'Be concrete and conditional: say under which conditions the prediction holds, and which evidence would change the answer.',
          'Never invent citations, study names or numbers. If the evidence is thin, say so.',
          'Return strict JSON: {"verdict":"","evidence":["",""],"caveats":[""],"nextStep":""}',
        ].join('\n'),
      },
      {
        role: 'user',
        content: [
          `Scenario: ${body.scenario.trim()}`,
          `Prediction: ${body.prediction.trim()}`,
          body.counterHypothesis?.trim() ? `Counter-hypothesis: ${body.counterHypothesis.trim()}` : '',
        ].filter(Boolean).join('\n'),
      },
    ], { temperature: 0.4, maxTokens: 1200 });

    return jsonSuccess(requestId, result, 200, logContext);
  } catch (error) {
    console.error('[explore-analyze]', error);
    return jsonError(requestId, 'Analysis failed', 502, 'EXPLORE_ANALYSIS_FAILED', undefined, logContext);
  }
}
