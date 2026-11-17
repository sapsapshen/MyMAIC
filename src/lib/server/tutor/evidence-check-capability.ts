/**
 * Evidence Check — Study-Mate `evidence-check` protocol, ported (Phase 1)
 *
 * Upstream (MIT, (c) Cattofu) this graded a learner's claim against *runnable
 * evidence* rather than against their say-so. The rule that gives it teeth:
 * nothing counts as mastered on the strength of an assertion alone.
 *
 * The port keeps that rule and adds one thing upstream did not need — a
 * structured verdict the mastery state machine can consume, so verified evidence
 * actually moves a node to `project_verified` instead of sitting in a log.
 */

import { callDeepSeekJson } from '@/modules/kernel';
import { formatTeachingPrefs } from '@/lib/learning-path/mastery';
import {
  generatedMisconceptionsSchema,
  type CurriculumNode,
  type GeneratedPracticeQuestion,
  type LearnerTeachingPrefs,
  type MisconceptionImportance,
  type PracticeVerdict,
} from '@/lib/learning-path/schema';
import { checkEvidenceLength } from '@/lib/learning-path/evidence';
import type { UiLanguage } from '@/lib/i18n';

export interface EvidenceCheckRequest {
  learnerId: string;
  node: CurriculumNode;
  /** The learner's own account of what they did. */
  claim: string;
  /** Verbatim output, code, screenshots-as-text, measured numbers, etc. */
  evidence: string;
  uiLanguage: UiLanguage;
  prefs?: LearnerTeachingPrefs | null;
}

export interface EvidenceCheckVerdict {
  verdict: PracticeVerdict;
  /** Whether the evidence itself is real, independent of the verdict. */
  evidenceVerified: boolean;
  /** What specifically was checked, and how. */
  rationale: string;
  /** The concrete next action. Mandatory for partial_pass and fail. */
  nextStep: string;
  /** Misconceptions the evidence revealed. Feeds the ledger. */
  misconceptions: Array<{
    topic: string;
    question: string;
    misunderstanding: string;
    answerSummary?: string;
    followUp?: string;
    importance?: MisconceptionImportance;
  }>;
  degraded: boolean;
}

export class EvidenceCheckError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'EvidenceCheckError';
    this.code = code;
  }
}

export async function checkEvidence(
  request: EvidenceCheckRequest,
): Promise<EvidenceCheckVerdict> {
  const { node, evidence } = request;

  if (request.claim.trim().length === 0) {
    throw new EvidenceCheckError('CLAIM_REQUIRED', 'describe what you did before submitting evidence');
  }

  const lengthCheck = checkEvidenceLength(node.kind, evidence);
  if (!lengthCheck.ok) {
    throw new EvidenceCheckError(lengthCheck.code ?? 'EVIDENCE_REQUIRED', lengthCheck.message ?? '');
  }

  try {
    const response = await callDeepSeekJson<{
      verdict: PracticeVerdict;
      evidenceVerified: boolean;
      rationale: string;
      nextStep: string;
      misconceptions: Array<{
        topic: string;
        question: string;
        misunderstanding: string;
        answerSummary?: string;
        followUp?: string;
        importance?: MisconceptionImportance;
      }>;
    }>(
      [
        { role: 'system', content: buildSystemPrompt(node) },
        {
          role: 'user',
          content: [
            `Node: ${node.title} (${node.kind})`,
            `Learning objective: ${node.objective}`,
            node.practice ? `Expected work: ${node.practice}` : '',
            '',
            `Learner's claim: ${request.claim}`,
            '',
            `Evidence submitted:\n${evidence}`,
            '',
            `Write rationale and nextStep in ${request.uiLanguage}.`,
            'Return strict JSON only.',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ],
      { temperature: 0.2, maxTokens: 1400 },
    );

    return normalizeVerdict(response, node);
  } catch (error) {
    if (error instanceof EvidenceCheckError) throw error;

    // Model unavailable. Do NOT award a pass by default — that is exactly the
    // failure mode this capability exists to prevent. Fall back to partial with
    // an explicit "could not verify" note.
    return {
      verdict: 'partial_pass',
      evidenceVerified: false,
      rationale: 'Automated verification was unavailable, so this attempt could not be confirmed.',
      nextStep:
        'Re-run the check when verification is available, or have a teacher review the evidence.',
      misconceptions: [],
      degraded: true,
    };
  }
}

function normalizeVerdict(
  response: {
    verdict?: string;
    evidenceVerified?: boolean;
    rationale?: string;
    nextStep?: string;
    misconceptions?: unknown;
  },
  node: CurriculumNode,
): EvidenceCheckVerdict {
  const verdict: PracticeVerdict =
    response.verdict === 'pass' || response.verdict === 'fail' || response.verdict === 'partial_pass'
      ? response.verdict
      : 'partial_pass';

  // A `pass` whose evidence was not verified is incoherent. Downgrade rather
  // than trusting it, so the `project_verified` badge can never appear without
  // a verified artifact behind it.
  const evidenceVerified = verdict === 'pass' && response.evidenceVerified === true;
  const effectiveVerdict: PracticeVerdict = verdict === 'pass' && !evidenceVerified ? 'partial_pass' : verdict;

  const parsed = generatedMisconceptionsSchema.safeParse({
    misconceptions: Array.isArray(response.misconceptions) ? response.misconceptions : [],
  });

  return {
    verdict: effectiveVerdict,
    evidenceVerified,
    rationale: (response.rationale ?? '').trim() || `Reviewed against the objective for "${node.title}".`,
    nextStep:
      (response.nextStep ?? '').trim()
      || (effectiveVerdict === 'pass'
        ? 'Move on to the next node, or extend the project.'
        : 'Narrow the gap described in the rationale and resubmit.'),
    misconceptions: parsed.success ? parsed.data.misconceptions : [],
    degraded: false,
  };
}

/**
 * Ported from Study-Mate's `evidence-check` SKILL.md.
 *
 * The upstream prompt is explicit that the grader must be able to *re-run* the
 * evidence. That is the property that stops a learner from writing a confident
 * description of something they never did, so it survives the port intact.
 */
function buildSystemPrompt(node: CurriculumNode): string {
  return [
    'You verify a learner\'s claim against the evidence they produced. You are checking',
    'whether the evidence supports the claim, not whether the claim sounds right.',
    '',
    'Rules:',
    '- You must be able to point at a specific part of the evidence for your verdict.',
    '- A confident description of a result is not evidence. Only actual output counts.',
    '- If the evidence contradicts the claim, that is a fail, not a partial pass.',
    '- If the evidence is insufficient to decide, that is a partial pass — never guess a pass.',
    '- `evidenceVerified` is true only when the evidence demonstrably shows the work was done.',
    '- `nextStep` must be a concrete action the learner can take next. Never empty.',
    '- Record a misconception whenever the evidence reveals a specific wrong idea.',
    `- This node is a ${node.kind} node, so ${
      node.kind === 'lab'
        ? 'expect a build or a run, and check that the output is consistent with the work claimed.'
        : node.kind === 'practice'
          ? 'expect a worked application, and check the reasoning, not only the answer.'
          : 'expect a demonstration, and check the understanding rather than a numeric answer.'
    }`,
    '',
    'Return strict JSON:',
    '{ "verdict": "pass" | "partial_pass" | "fail", "evidenceVerified": boolean,',
    '  "rationale": string, "nextStep": string, "misconceptions": [ { "topic", "question",',
    '  "misunderstanding", "answerSummary", "followUp", "importance" } ] }',
    '',
    formatTeachingPrefs(null),
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Render a question bank alongside the node it belongs to, for the client.
 *
 * Kept here rather than in the component so the shape is defined once: the
 * guided-learning workspace and the dashboard both render practice, and they must
 * not disagree about what a bank looks like.
 */
export function describePracticeBank(
  node: CurriculumNode,
  questions: GeneratedPracticeQuestion[],
): {
  nodeId: string;
  nodeKey: string;
  title: string;
  kind: CurriculumNode['kind'];
  questionCount: number;
  totalPoints: number;
  questions: GeneratedPracticeQuestion[];
} {
  return {
    nodeId: node.id,
    nodeKey: node.nodeKey,
    title: node.title,
    kind: node.kind,
    questionCount: questions.length,
    totalPoints: questions.reduce((sum, q) => sum + q.points, 0),
    questions,
  };
}