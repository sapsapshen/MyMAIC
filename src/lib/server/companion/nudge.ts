/**
 * Companion Nudge — 决定"要不要提示、提示什么"。
 *
 * 这是 PenguinHarness 真正影响行为的地方：`guidance` 来自
 * `loadEvolvedGuidance('study-companion')`，即 evolve 循环产出的 AGENTS.md。
 * 见 `injectGuidance()` —— 每 tick 载入一次，载入本身也写日志
 * （evolution.guidance-loaded / phase=inject），从而让"进化阶段与内容"在运行日志里可见。
 *
 * 生成策略（两级，保证离线可用）：
 *   1. 规则模板：从 guidance 中识别指令开关（静默优先 / 单动作 / 回归致意 / 疲劳休息），
 *      据此选择文案骨架并填充真实数据。
 *   2. 可选 LLM 改写：仅当 `COMPANION_NUDGE_LLM=1` 且配置了 API key 时启用；
 *      失败自动回退模板（generator='fallback'），不阻塞主循环。
 */

import { createHash } from 'node:crypto';
import { appendEvent, SYSTEM_LEARNER } from './ledger.ts';
import { withLearnerProfile } from '@/lib/server/learner-profile';
import { publish } from '@/modules/companion';
import { loadEvolvedGuidance } from '@/lib/server/self-evolving/agent-state';
import { callDeepSeekChat } from '@/modules/kernel';
import type { CompanionDueReview, CompanionEngagement, CompanionNudge } from '@/lib/companion/types';
import type { UiLanguage } from '@/lib/i18n';

export const COMPANION_AGENT_ID = 'study-companion';

export interface GuidanceSnapshot {
  text: string;
  hash: string;
  chars: number;
  version: number;
}

let lastGuidanceHash = '';

/** 载入当前生效的进化指令；hash 变化时写 inject 事件（每会话首次也写一次）。 */
export async function injectGuidance(version: number): Promise<GuidanceSnapshot> {
  const text = loadEvolvedGuidance(COMPANION_AGENT_ID);
  const hash = createHash('sha256').update(text || 'empty').digest('hex').slice(0, 16);

  if (hash !== lastGuidanceHash) {
    lastGuidanceHash = hash;
    const event = await appendEvent({
      learnerId: SYSTEM_LEARNER,
      kind: 'evolution.guidance-loaded',
      source: 'evolution',
      phase: 'inject',
      payload: { agentId: COMPANION_AGENT_ID, hash, chars: text.length, version },
    });
    publish({ learnerId: SYSTEM_LEARNER, event });
  }

  return { text, hash, chars: text.length, version };
}

interface DirectiveFlags {
  silentFirst: boolean;
  singleAction: boolean;
  gapGreeting: boolean;
  fatigueBreak: boolean;
}

function parseDirectives(guidance: string): DirectiveFlags {
  const g = guidance.toLowerCase();
  return {
    silentFirst: /never interrupt|静默|不要打断/.test(g),
    singleAction: /exactly one|single next concrete action|单个动作|一个具体动作/.test(g),
    gapGreeting: /acknowledge the gap|回归致意|空档/.test(g),
    fatigueBreak: /fatigue|break instead|疲劳|休息/.test(g),
  };
}

export interface NudgeInput {
  language: UiLanguage;
  engagement: CompanionEngagement;
  sessionMinutes: number;
  avgSessionMinutes: number;
  streak: number;
  gapMs: number;
  subjectName: string | null;
  currentNodeTitle: string | null;
  weakestNodeTitle: string | null;
  dueReview: CompanionDueReview[];
  /** 学习者 ID：带上时提醒语会照顾这个人的已知水平与卡点。 */
  learnerId?: string;
}

interface Template {
  kind: string;
  text: string;
}

function pickTemplate(input: NudgeInput, flags: DirectiveFlags): Template | null {
  const zh = input.language === 'zh-CN';
  const es = input.language === 'es-ES';
  const t = (zhText: string, enText: string, esText: string) => (zh ? zhText : es ? esText : enText);

  const top = input.dueReview[0] ?? null;
  const dueCount = input.dueReview.length;

  // 疲劳优先于一切：已经比平时学得久，提示休息。
  if (flags.fatigueBreak && input.sessionMinutes > 0 && input.avgSessionMinutes > 0
      && input.sessionMinutes >= input.avgSessionMinutes * 1.5) {
    return {
      kind: 'rest',
      text: t(
        `已连续学习约 ${input.sessionMinutes} 分钟，超过你平时的节奏。先休息一下，回来再继续。`,
        `You have been at it for about ${input.sessionMinutes} minutes, longer than usual. Take a short break.`,
        `Llevas unos ${input.sessionMinutes} minutos, mas de lo habitual. Tomate un descanso.`,
      ),
    };
  }

  // 回归致意（离线较久后回来）
  if (flags.gapGreeting && input.engagement === 'returning' && input.gapMs > 0) {
    const days = Math.max(1, Math.round(input.gapMs / 86_400_000));
    const suffix = top
      ? t(`先花 5 分钟复习「${top.topic}」。`, `Start with a 5-minute review of "${top.topic}".`, `Empieza con 5 minutos de repaso de "${top.topic}".`)
      : input.weakestNodeTitle
        ? t(`接着做「${input.weakestNodeTitle}」的练习。`, `Continue with a practice on "${input.weakestNodeTitle}".`, `Continua con una practica de "${input.weakestNodeTitle}".`)
        : t('挑一个还没完成的节点继续吧。', 'Pick an unfinished node and continue.', 'Elige un nodo sin terminar y continua.');
    return {
      kind: 'returning',
      text: t(
        `欢迎回来，隔了 ${days} 天。${suffix}`,
        `Welcome back after ${days} day(s). ${suffix}`,
        `Bienvenido de nuevo tras ${days} dia(s). ${suffix}`,
      ),
    };
  }

  // 有未解决错题：优先复习（这是 Study-Mate 的错题账本驱动）
  if (dueCount > 0 && top) {
    const name = flags.singleAction ? `「${top.topic}」` : `「${top.topic}」等 ${dueCount} 项`;
    return {
      kind: 'review',
      text: t(
        `${name}还没掌握，现在刷一遍最划算。`,
        `${name} is still unresolved — reviewing now is the best use of this moment.`,
        `${name} sigue sin resolverse; repasar ahora es lo mas util.`,
      ),
    };
  }

  // 聚焦中且指令要求静默：不打扰
  if (flags.silentFirst && input.engagement === 'focused') return null;

  // 空闲 / 离开：给一个具体下一步
  if (input.weakestNodeTitle) {
    return {
      kind: 'practice',
      text: t(
        `当前最薄弱的是「${input.weakestNodeTitle}」，做一轮分层练习巩固一下？`,
        `Your weakest node right now is "${input.weakestNodeTitle}". Run one layered practice?`,
        `Tu nodo mas debil ahora es "${input.weakestNodeTitle}". Hacemos una practica por niveles?`,
      ),
    };
  }

  if (input.subjectName) {
    return {
      kind: 'continue',
      text: t(
        `继续「${input.subjectName}」的路线图吧，下一个节点已经解锁。`,
        `Continue the "${input.subjectName}" roadmap — your next node is unlocked.`,
        `Continua la ruta de "${input.subjectName}" — el siguiente nodo esta desbloqueado.`,
      ),
    };
  }

  if (input.engagement === 'away') {
    return {
      kind: 'invite',
      text: t('想继续学点什么吗？我可以帮你挑一个节点。', 'Want to pick up where you left off? I can suggest a node.', 'Quieres retomar? Puedo sugerirte un nodo.'),
    };
  }

  return null;
}

async function rewriteWithModel(input: NudgeInput, template: Template, guidance: string): Promise<string | null> {
  if (process.env.COMPANION_NUDGE_LLM !== '1') return null;
  if (!process.env.DEEPSEEK_API_KEY?.trim()) return null;

  try {
    const content = await callDeepSeekChat(
      [
        {
          role: 'system',
          content: (
            await withLearnerProfile(
              [
                'You are MyMAIC always-on study companion. Rewrite the draft nudge.',
                guidance ? `Evolved behaviour guidance:\n${guidance}` : '',
                'Keep it to one short sentence in the learner language. Do not add new facts.',
              ],
              input.learnerId,
              { language: input.language },
            )
          )
            .filter(Boolean)
            .join('\n\n'),
        },
        {
          role: 'user',
          content: `Language: ${input.language}\nDraft: ${template.text}`,
        },
      ],
      { maxTokens: 120, temperature: 0.5, timeoutMs: 12_000 },
    );
    const trimmed = content.trim();
    return trimmed.length > 0 && trimmed.length < 240 ? trimmed : null;
  } catch {
    return null;
  }
}

export interface PlanNudgeResult {
  nudge: CompanionNudge | null;
  suppressedReason: string | null;
}

export async function planNudge(
  input: NudgeInput,
  guidance: GuidanceSnapshot,
): Promise<PlanNudgeResult> {
  const flags = parseDirectives(guidance.text);

  // 聚焦中且"静默优先"生效：直接不提示（这是 guidance 改变行为的直接证据）
  if (flags.silentFirst && input.engagement === 'focused') {
    return { nudge: null, suppressedReason: 'focused-silence' };
  }

  const template = pickTemplate(input, flags);
  if (!template) return { nudge: null, suppressedReason: 'no-template' };

  const rewritten = await rewriteWithModel(input, template, guidance.text);
  const text = rewritten ?? template.text;

  return {
    nudge: {
      text,
      kind: template.kind,
      guidanceHash: guidance.hash,
      generator: rewritten ? 'llm' : process.env.COMPANION_NUDGE_LLM === '1' ? 'fallback' : 'template',
    },
    suppressedReason: null,
  };
}
