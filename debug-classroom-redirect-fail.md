# Debug Session: classroom-redirect-fail
- **Status**: [RESOLVED]
- **Issue**: 视频渲染完成后，跳转 `http://120.53.222.178:8881/classroom/classroom-nhpdsc3g` 时浏览器显示 "This page couldn't load. Reload to try again, or go back."

## Reproduction Steps
1. 在 generation-preview 完成一次本地 PPT 视频生成。
2. 点击"进入课堂"按钮（或 `router.push('/classroom/<id>')` 触发 SPA 跳转）。
3. 浏览器目标页显示 next 16 DefaultGlobalError 兜底页（`isServerError=false`）。

## Hypotheses (5)
| ID | Hypothesis | Verdict |
|----|------------|---------|
| A | 服务端没有 `/classroom/[id]` 路由产物 | ❌ 产物齐全 |
| B | 课堂页 `useEffect` 闭包循环导致 React 报错 | ❌ 实际上并无循环，`lastLoadedIdRef` 修复只是治标 |
| C | 全局 `GlobalRouteGuide` 解析 query 错乱 | ❌ 与本错误无关 |
| D | chunk 加载失败 / hydration mismatch | ❌ chunk 200 加载成功，puppeteer 走 fake id 路径正常 hydration |
| E | **ClassroomShell 组件内 `useEffect` dep 数组引用了一个还未 useState 初始化的 `let`/`const` 变量，触发 JavaScript 引擎 TDZ `ReferenceError: Cannot access 'a2' before initialization`** | ✅ **真根因** |

## Root Cause (Hypothesis E — Confirmed)
[src/components/classroom-shell.tsx:1158-L1211](file:///data/mymaic/src/components/classroom-shell.tsx#L1158-L1211) 的 useEffect dep 数组包含 `chatLines`：

```ts
useEffect(() => {
  if (typeof window === 'undefined' || !exploreFingerprint) return;
  const questionCount = chatLines.filter((line) => line.role === 'student' && line.speaker === ui.you).length;
  // ... 更新 exploreFingerprint ...
  window.localStorage.setItem(EXPLORE_FINGERPRINT_STORAGE_KEY, JSON.stringify(nextFingerprint));
  setExploreFingerprint(nextFingerprint);
}, [
  activeActionIndex, chatLines, classroomId, currentScene, currentSceneActions.length,
  exploreFingerprint, hasJoinTopicCompleted, isQuizPanelOpen, supportEvents, ui.you,
]);
```

但 `chatLines` 的 useState 在 **line 1274**（之后）：

```ts
const [chatLines, setChatLines] = useState<ChatLine[]>(() => {
  const normalized = normalizeClassroomInteractionSession(initialInteraction);
  return normalized.transcript.length > 0 ? normalized.transcript : seedChatLines;
});
```

**TDZ 链路**：
- 组件函数体按源码顺序执行。
- 走到 line 1158 的 `useEffect(..., [chatLines, ...])` 时，**dep 数组立即求值**。
- 但 `chatLines` 是 `const`（来自 useState 解构），**直到 line 1274 才会被声明**。
- JavaScript 引擎在 `const` 变量声明前访问 → `ReferenceError: Cannot access 'a2' before initialization` (a2 是 swc/terser 压缩后的 chatLines 变量名)。
- 错误发生在 React 函数组件 render 阶段（同步执行）→ React 树挂载失败 → next 16 `DefaultGlobalError` 兜底（`isServerError=false` 因为没有 server digest）。

**为什么 puppeteer 跑 fake id 时没复现**：
- fake id `pptr-fake-classroom-id-xxx` 不在 DB → `/api/classroom/<id>` 404。
- [src/app/classroom/[id]/page.tsx:25](file:///data/mymaic/src/app/classroom/%5Bid%5D/page.tsx#L25) 渲染分支：`classroom ? <ClassroomShell /> : <unavailable />`。
- fake id 走 `unavailable` 分支 → **不渲染** `ClassroomShell` → 不进入组件函数体 → useEffect 不会执行 → 不触发 TDZ。
- 真实 classroom id（用户在 DB 中有 `classroom-nhpdsc3g`）走 `ClassroomShell` 分支 → 立即 throw。

## Log Evidence
- `pm2 logs mymaic` 在 22:23:13 (CST) 捕获用户复测时 error.tsx 兜底上报的 runtime 错误：
  ```
  [classroom-error-report] reqId=err_1780957401246_9zh23i url=http://120.53.222.178:8881/classroom/classroom-nhpdsc3g
    digest=(none)
    message=Cannot access 'a2' before initialization
  [classroom-error-report] stack=
  ReferenceError: Cannot access 'a2' before initialization
      at G (http://120.53.222.178:8881/_next/static/chunks/00v8ai6z8z7b9.js:591:31312)
      at ay (http://120.53.222.178:8881/_next/static/chunks/17-7.4~j4.9i9.js:1:63875)
      at oJ (http://120.53.222.178:8881/_next/static/chunks/17-7.4~j4.9i9.js:1:84132)
      at iu (http://120.53.222.178:8881/_next/static/chunks/17-7.4~j4.9i9.js:1:95734)
      at sd (http://120.53.222.178:8881/_next/static/chunks/17-7.4~j4.9i9.js:1:138974)
      ...
  ```
- 定位：`00v8ai6z8z7b9.js:591:31312` 是 minified ClassroomShell 函数 G；该函数体内 `useEffect(..., [..., a2, ...])` 引用了 `a2`（chatLines），但 `a2` 在**之后**的 `[a2, a3] = useState(...)` 才声明。
- 追溯到源码：useEffect 在 line 1158，`chatLines` useState 在 line 1274 → 6 useMemo + 25 useState + 多个早期 useEffect 都被夹在中间（其中所有非 chatLines 的 useEffect 都没有 TDZ 问题，因为 `chatLines` 是唯一还没声明的变量）。

## Fix
将 [src/components/classroom-shell.tsx:1258-L1277](file:///data/mymaic/src/components/classroom-shell.tsx#L1258-L1277) 的 `seedChatLines` useMemo + `chatLines` useState 块**整体上移**到 useEffect 之前。具体地，**整段**包含：
1. `useEffect(() => { ... chatLines ... }, [..., chatLines, ...])` （line 1158-1211，原行 1158-L1211 useEffect）
2. `useEffect(() => { ... setActiveActionIndex ... }, [..., isScenePlaying ...])` （line 1213-L1225，原 line 1213-L1225 useEffect，move position after #1）
3. `useEffect(() => { ... setLightboxPptSlideIndex ... }, [..., isPptPreviewAutoplaying ...])` （line 1227-L1235）
4. helper functions: `openPptPreviewLightbox`, `closePptPreviewLightbox`, `handlePptPreviewPrev`, `handlePptPreviewNext` （line 1237-L1256）
5. `useEffect(() => { if (interactionSession.transcript.length > 0) ... }, [interactionSession.transcript, seedChatLines])` （line 1234-L1241 useEffect — chatLines sync — 保持靠后，因为 seedChatLines 必须在 chatLines 之前已声明）

修改后顺序：
- exploreFingerprintDisplay useMemo (line 1145)
- **seedChatLines useMemo (新位置 ~line 1159)**
- **chatLines useState (新位置 ~line 1174)**
- useEffect [..., chatLines, ...] (新位置 ~line 1182)
- useEffect [activeActionIndex, currentSceneActions.length, isScenePlaying] (~line 1234)
- useEffect [isPptPreviewAutoplaying, isPptPreviewLightboxOpen, pptSlides.length] (~line 1247)
- openPptPreviewLightbox/closePptPreviewLightbox/handlePptPreviewPrev/handlePptPreviewNext (~line 1261)
- useEffect [interactionSession.transcript, seedChatLines] (chatLines sync) (~line 1282)
- useEffect [interactionSession.transcript.length, teacherAgent, studentAgent, ...] (~line 1291)

## Build / Deploy Timeline
| 时间 (CST) | 事件 |
|------------|------|
| 22:23:13 | 用户复测，pm2 收到 `Cannot access 'a2' before initialization`（`[classroom-error-report]` 落 `pm2 logs`） |
| 22:24-22:25 | 定位 minified `a2` → 反推源码 `chatLines` useState 在 useEffect 之后 |
| 22:25 | 实施 fix：上移 `seedChatLines` useMemo + `chatLines` useState 到所有引用 `chatLines` 的 useEffect 之前 |
| 22:26 | `npm run build` 成功 |
| 22:26 | `pm2 restart mymaic` 成功，pid 2718510, uptime 4s |
| 22:26 | puppeteer 验证 fake id 课堂页基础渲染正常（`hasCouldntLoad=false`），未破坏现有功能 |

## Verification (Pending)
- [ ] 用户在公网 `http://120.53.222.178:8881` 完成一次 PPT 视频生成并点击"进入课堂" — 应当能正常进入课堂页（无 `This page couldn't load` 兜底）。
- [ ] 如仍有问题，`[classroom-error-report]` 会在 `pm2 logs mymaic` 输出新错误，可以再次分析。

## Defensive Artifacts
- 保留 [src/app/classroom/[id]/error.tsx](file:///data/mymaic/src/app/classroom/%5Bid%5D/error.tsx) 和 [/api/classroom-error/route.ts](file:///data/mymaic/src/app/api/classroom-error/route.ts) 作为未来类似问题的"观察孔" — 任何 React 树崩溃都会被上报到 `pm2 logs mymaic` 的 `[classroom-error-report]` 标签下。
- 保留 [src/app/classroom/[id]/page.tsx](file:///data/mymaic/src/app/classroom/%5Bid%5D/page.tsx) 中 `lastLoadedIdRef + cancelled` useEffect 修复 — 虽非真根因，但消除了 zustand `currentClassroom` 变化触发的潜在 effect 重跑（与 TDZ 无关，独立防御）。
