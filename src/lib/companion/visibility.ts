/**
 * 伴侣抽屉的可见性裁剪 —— 「自进化 / 运行日志」只对管理员开放。
 *
 * 需求：右下角角色展开后的「自进化（PenguinHarness）」与「运行日志」两块，
 * 属于内部观测面（版本 / 最佳分 / 评估轮次 / 进化阶段 / 逐条 tick 日志），
 * 只应出现在拥有 `admin` 角色的账号下，其余账号整块隐藏。
 *
 * 这里只放**纯函数**，零依赖，便于 `node --test` 直接加载：
 *   - 服务端：日志路由据此裁剪事件流，不把系统级/进化事件发给非管理员
 *   - 客户端：抽屉据此决定是否渲染这两块
 *
 * 两道闸门是刻意重复的：前端只决定「画不画」，后端决定「发不发」。
 * 只做前端隐藏等于把内部信息留在响应体里，打开 devtools 就能看到。
 */

import type { CompanionEvent } from './types.ts';

/**
 * 系统级日志的 learnerId。与 `server/companion/ledger.ts` 的 `SYSTEM_LEARNER`
 * 必须一致；此处不 import 是为了不让单测经由 ledger 拉进 `node:fs`。
 */
const SYSTEM_LEARNER_ID = '*';

/**
 * 按查看者裁剪日志事件。
 *
 * 无 admin 角色时剔除两类：
 *   - `learnerId === '*'` 的系统级事件（进化轮次 / 指令热更 …）
 *   - 任何 `source === 'evolution'` 的事件（即使被写进了个人账本）
 *
 * 其余个人事件（presence / state / nudge）保留：那是学习者自己的数据。
 */
export function filterCompanionEventsForViewer(
  events: CompanionEvent[],
  canViewEvolution: boolean,
): CompanionEvent[] {
  if (canViewEvolution) return events;
  return events.filter(
    (event) => event.learnerId !== SYSTEM_LEARNER_ID && event.source !== 'evolution',
  );
}
