/**
 * Companion Bus — 进程内事件总线，用于向 SSE 订阅者扇出状态更新。
 *
 * 单进程（PM2 fork, instances=1）下足够；多实例时应替换为 Redis pub/sub，
 * 但当前部署形态不需要（见实施计划 §13 R2）。
 */

import { EventEmitter } from 'node:events';
import type { CompanionEvent, LearningState } from '@/lib/companion/types';

export interface CompanionBusMessage {
  learnerId: string;
  state?: LearningState;
  event?: CompanionEvent;
}

declare global {
  // eslint-disable-next-line no-var
  var __mymaicCompanionBus: EventEmitter | undefined;
}

function getBus(): EventEmitter {
  if (!globalThis.__mymaicCompanionBus) {
    const bus = new EventEmitter();
    // 订阅者可能较多（每个打开页面的标签页一条 SSE），抬高上限。
    bus.setMaxListeners(0);
    globalThis.__mymaicCompanionBus = bus;
  }
  return globalThis.__mymaicCompanionBus;
}

function channel(learnerId: string): string {
  return `companion:${learnerId}`;
}

export function publish(message: CompanionBusMessage): void {
  getBus().emit(channel(message.learnerId), message);
}

export function subscribe(
  learnerId: string,
  handler: (message: CompanionBusMessage) => void,
): () => void {
  const bus = getBus();
  bus.on(channel(learnerId), handler);
  return () => bus.off(channel(learnerId), handler);
}

export function subscriberCount(learnerId: string): number {
  return getBus().listenerCount(channel(learnerId));
}
