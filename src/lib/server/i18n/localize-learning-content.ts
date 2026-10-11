/**
 * 学习内容的本地化适配层 —— 在 API 出口把用户内容翻成页面语言。
 *
 * 与 `content-translation.ts` 的分工：那里管"怎么翻 + 怎么缓存"，这里管
 * "哪些字段算内容、翻完怎么放回对象"。放在 API 出口而不是 repository 里，
 * 是为了不把模型调用塞进纯 SQL 层（`learning-paths-repo.ts` 至今零 IO 之外
 * 的依赖），也让"要不要翻"成为读取路径的显式决定。
 *
 * 翻译范围刻意收窄到**短标签**：课程名、节点标题、错题主题。它们是列表和
 * 标题里一眼能看到的"内容"，数量有限、批量小、延迟低。节点正文（objective /
 * problem / practice / concepts）是成段的课程文本，整体翻译是另一件事，规模
 * 与成本都不同，不在这一层。
 */

import type { NextRequest } from 'next/server';
import { localizeContents } from './content-translation';
import { resolveCompanionLanguage } from '@/lib/companion/language';
import { lastKnownLanguage } from '@/lib/server/companion/presence';
import type {
  CurriculumGraph,
  LearningSubject,
  Misconception,
  SubjectSummary,
} from '@/lib/learning-path/schema';
import type { UiLanguage } from '@/lib/i18n';

/**
 * 这批读取请求该用哪种语言渲染内容。
 *
 * 顺序与 companion 路由一致：显式 `?language=` → presence 里记的页面语言 →
 * 账号语言。页面语言只存在于浏览器，所以能带参数就带；带不上时，全局挂载的
 * 学习伴侣每 20s 上报的 presence 是最接近"用户此刻在看什么"的证据，比账号语言
 * 可靠得多（账号语言与页面语言本就可以不同）。
 */
export function resolveContentLanguage(
  request: NextRequest,
  learnerId: string,
  accountLanguage: UiLanguage,
): UiLanguage {
  return resolveCompanionLanguage(
    request.nextUrl.searchParams.get('language'),
    lastKnownLanguage(learnerId) ?? accountLanguage,
  );
}

export async function localizeSubjects(
  subjects: readonly LearningSubject[],
  language: UiLanguage,
): Promise<LearningSubject[]> {
  if (language === 'zh-CN' || subjects.length === 0) return [...subjects];

  const translated = await localizeContents(subjects.map((subject) => subject.name), language);
  return subjects.map((subject, index) => ({
    ...subject,
    name: translated[index] || subject.name,
  }));
}

export async function localizeSubjectSummaries(
  summaries: readonly SubjectSummary[],
  language: UiLanguage,
): Promise<SubjectSummary[]> {
  if (language === 'zh-CN' || summaries.length === 0) return [...summaries];

  const translated = await localizeContents(
    summaries.map((summary) => summary.subject.name),
    language,
  );
  return summaries.map((summary, index) => ({
    ...summary,
    subject: { ...summary.subject, name: translated[index] || summary.subject.name },
  }));
}

/**
 * 只翻 `subject.name` 与 `nodes[].title`。
 *
 * 节点依赖关系（`blockedBy`）存的是 id，渲染时由前端用 `nodes[].title` 反查，
 * 所以标题翻掉之后，前置/阻塞列表里的名字会跟着一起变——不需要额外处理。
 */
export async function localizeCurriculumGraph(
  graph: CurriculumGraph,
  language: UiLanguage,
): Promise<CurriculumGraph> {
  if (language === 'zh-CN') return graph;

  const translated = await localizeContents(
    [graph.subject.name, ...graph.nodes.map((node) => node.title)],
    language,
  );

  return {
    ...graph,
    subject: { ...graph.subject, name: translated[0] || graph.subject.name },
    nodes: graph.nodes.map((node, index) => ({
      ...node,
      title: translated[index + 1] || node.title,
    })),
  };
}

export async function localizeMisconceptions(
  misconceptions: readonly Misconception[],
  language: UiLanguage,
): Promise<Misconception[]> {
  if (language === 'zh-CN' || misconceptions.length === 0) return [...misconceptions];

  const translated = await localizeContents(
    misconceptions.map((misconception) => misconception.topic),
    language,
  );
  return misconceptions.map((misconception, index) => ({
    ...misconception,
    topic: translated[index] || misconception.topic,
  }));
}
