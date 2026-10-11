/**
 * 学习伴侣 · 运行日志的单行摘要。
 *
 * 从 `CompanionPanel` 里抽出来，一是为了可单测（纯函数，不依赖 React），
 * 二是为了集中处理一个只有跨语言时才会暴露的问题：
 *
 *   日志是 append-only 的，历史事件会带着**生成时的语言**长期留在里面。
 *   如果原样渲染 `nudge.planned` 的整句话，那么用户把页面从 zh-CN 切到 en-US
 *   之后，英文面板里会继续显示中文句子——看起来像没生效，其实是旧事件。
 *
 * 所以规则是：提示文案只在它的生成语言与当前页面语言一致时才直接显示；
 * 否则退化为"语言中性的标签 + 该事件的生成语言"，既不丢信息也不串语言。
 *
 * 注意：课程名 / 节点名（如 "AI 课堂"）是用户内容而非界面文案。它们会在服务端
 * 按页面语言翻译（src/lib/server/i18n/content-translation.ts），所以这里渲染到的
 * `state.*` 内容已经是目标语言；本文件只负责**历史日志里那句提示文案**的语言归属，
 * 以及它的兜底显示。
 */

import type { CompanionCopy } from './copy';
import type { CompanionEvent, CompanionNudgeKind } from './types';
import type { UiLanguage } from '@/lib/i18n';

export interface LogSummaryContext {
  /** 当前页面语言（`useUiPreferences`）。用于判断一条文案是否可直接显示。 */
  language: UiLanguage;
  copy: CompanionCopy;
}

/** `HH:MM:SS`，本地时区。 */
export function formatLogTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const NUDGE_KINDS: readonly CompanionNudgeKind[] = [
  'rest',
  'returning',
  'review',
  'practice',
  'continue',
  'invite',
];

function isNudgeKind(value: unknown): value is CompanionNudgeKind {
  return typeof value === 'string' && (NUDGE_KINDS as readonly string[]).includes(value);
}

/** nudge kind → 当前语言的标签；未知 kind 原样返回（宁可显示标识符也不猜）。 */
export function nudgeKindLabel(kind: unknown, copy: CompanionCopy): string {
  if (isNudgeKind(kind)) return copy.nudgeKinds[kind];
  return typeof kind === 'string' ? kind : '';
}

export function summarizeCompanionEvent(event: CompanionEvent, context: LogSummaryContext): string {
  const p = event.payload as Record<string, unknown>;
  const { copy, language } = context;

  switch (event.kind) {
    case 'runtime.boot':
      return `pid=${p.pid ?? '?'} tick=${Math.round(Number(p.tickMs ?? 0) / 1000)}s`;
    case 'runtime.resume':
      return `downtime=${Math.round(Number(p.downtimeMs ?? 0) / 1000)}s missed=${p.missedTicks ?? 0}`;
    case 'runtime.tick':
      return `#${p.tickIndex ?? '?'} active=${p.activeLearners ?? 0} ${p.durMs ?? 0}ms`;
    case 'presence.enter':
    case 'presence.dwell':
    case 'presence.leave':
      return `${p.route ?? '/'} ${Math.round(Number(p.dwellMs ?? 0) / 1000)}s`;
    case 'state.derived': {
      const nudge = p.nudge as { kind?: string } | null | undefined;
      // 这里全是标识符（engagement / 语言代码 / nudge kind），本身就无语言，
      // 标出 language 是为了让"这行为什么是英文"仅凭日志即可回答。
      const parts = [p.engagement ?? '', p.language ?? ''].filter(Boolean);
      return `${parts.join(' · ')}${nudge?.kind ? ` · nudge:${nudge.kind}` : ''}`;
    }
    case 'nudge.planned': {
      const text = typeof p.text === 'string' ? p.text : '';
      const generatedIn = typeof p.language === 'string' ? p.language : '';
      // 只有生成语言与页面语言一致时才显示整句话。历史事件（或没有语言标记的
      // 旧事件）退化为标签，避免英文面板里出现中文句子。
      if (text && generatedIn === language) return text;
      return [nudgeKindLabel(p.kind, copy), generatedIn].filter(Boolean).join(' · ');
    }
    case 'evolution.observed':
      return `v${p.fromVersion ?? '?'}→${p.toVersion ?? '?'} ${String(p.summary ?? '')}`.trim();
    case 'evolution.round':
      return `${p.version ?? '?'} mean=${p.mean ?? '?'} runs=${p.runs ?? '?'}`;
    case 'evolution.accepted': {
      // Two producers: a scoreboard accept carries a mean; a snapshot promotion
      // carries only the version it promoted to. Show whichever is present so
      // the log line never reads "mean=?".
      if (p.mean === undefined || p.mean === null) {
        return `v${p.version ?? '?'} ${String(p.reason ?? '')}`.trim();
      }
      return `v${p.version ?? '?'} mean=${p.mean}`;
    }
    case 'evolution.rollback':
      return `cand ${p.candidateVersion ?? '?'} (${p.candidateMean ?? '?'}) ≤ best ${p.bestMean ?? '?'}`;
    case 'evolution.guidance-loaded':
      return `hash=${p.hash ?? '?'} ${p.chars ?? 0} chars`;
    default:
      return Object.keys(p).length > 0 ? JSON.stringify(p).slice(0, 90) : '';
  }
}
