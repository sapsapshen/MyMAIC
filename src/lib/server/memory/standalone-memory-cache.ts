/**
 * `standalone-*` 学习者的进程内记忆缓存（K-18 补强）。
 *
 * ## 为什么需要它
 *
 * `standalone-*` 是前端「建会话那一刻」生成的一次性 learner id
 * （`TutorPageClient.tsx:3331` → `buildStandaloneLearnerId()`），**一个会话内固定、多轮共用**。
 * 它不该在磁盘上留下 `profiles/` 与 `agent-memories/` 文件（每个会话留一份、永不回收），
 * 但同一会话内多轮的「画像 / agent 观察」连续性必须保住 —— 所以写盘被挡下的同时，
 * 内容落进这个有界 Map。
 *
 * 编码：key 用**裸 id**（`learnerId` / `learnerId:agentId`），不做 base64。
 * base64 只是为了拼文件名；Map 不是文件系统，编一层只会多一次出错机会
 * （今天运维就栽在「按 `standalone-*` 搜不到 base64 文件名」上）。
 *
 * ## 已知边界（K-18 边界，不是实现细节）
 *
 * 1. **进程内**：pm2 多实例（`instances > 1` 或 cluster 模式）时各进程各一份，
 *    同一个 standalone id 落到不同实例会读到不同 Map，**而且不会有任何报错**。
 *    当前 ecosystem 是 `exec_mode: 'fork'`、`instances: 1`，所以成立；
 *    改 instances 之前必须先处理这条。
 * 2. **重启即清**：纯内存，没有持久化。
 * 3. **硬上限 200 条，写序 FIFO 淘汰**：一次性 id 流量正比于会话数，必须封顶。
 *    超出时删最老的键；重复写入同一键会移到队尾。
 */
export const STANDALONE_MEMORY_MAX_ENTRIES = 200;

const cache = new Map<string, unknown>();

/** 读缓存。返回深拷贝：调用方拿到的对象与缓存互不影响（与「读文件」的语义一致）。 */
export function readStandaloneMemory<T>(key: string): T | null {
  if (!cache.has(key)) return null;
  return deepCopy(cache.get(key) as T);
}

/** 写缓存（不落盘）。超出上限时按写入顺序淘汰最老的键。 */
export function writeStandaloneMemory<T>(key: string, value: T): void {
  if (cache.has(key)) cache.delete(key); // 重复写入 → 移到队尾
  cache.set(key, deepCopy(value));
  while (cache.size > STANDALONE_MEMORY_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** 当前条数。测试与诊断用。 */
export function standaloneMemorySize(): number {
  return cache.size;
}

/** 清空。测试用；生产路径不调用。 */
export function resetStandaloneMemoryCache(): void {
  cache.clear();
}

function deepCopy<T>(value: T): T {
  return structuredClone(value);
}
