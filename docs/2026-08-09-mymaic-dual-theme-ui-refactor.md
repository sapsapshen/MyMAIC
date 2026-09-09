# MyMAIC Dual-Theme UI/UX Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild every MyMAIC user-facing page with switchable `campus-light` and `charter-navy` visual compositions while preserving all existing business behavior.

**Architecture:** Keep requests, state machines, persistence, permissions, polling, media, and generation logic above the theme boundary. Feed shared feature state and callbacks into two independently composed presentation trees backed by one semantic token and accessible primitive system. Replace the accumulated theme and override cascade instead of adding another override pass.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5.9, Zustand 5, CSS cascade layers, Motion 12, GSAP 3, Playwright 1.61.

## Global Constraints

- Invoke the globally installed `fantastic-ui` skill before inspecting or editing UI code.
- Only UI/UX changes are allowed.
- Do not change API contracts, route semantics, business schemas, permissions, request payloads, polling semantics, generation behavior, payment behavior, TTS, ASR, video, classroom runtime, or persisted business data.
- Replace the old theme contract with exactly `campus-light` and `charter-navy`.
- Preserve the storage key `mymaic-theme`; old theme values are invalid and fall back to `campus-light` without compatibility mapping.
- Both themes may have independent layouts but must share all business logic, state, effects, and event handlers.
- Preserve Chinese, English, and Spanish UI behavior.
- Use a legal Apple-like system font stack; do not download or bundle Apple proprietary fonts.
- Every existing visible element, action, state, route, and focus anchor must map to a new location before old UI is removed.
- No new numbered CSS override pass, nuclear specificity selector, broad `!important`, placeholder, or temporary compatibility layer.
- Final completion requires typecheck, lint, production build, Mentor regression, and dual-theme Playwright regression.

---

## File Structure Map

The exact final split may adapt to repository conventions after inspection, but responsibilities must remain separate:

- Modify `src/lib/store/theme.ts`: new theme IDs and invalid-value fallback.
- Modify `src/components/theme-provider.tsx`: set the new `data-theme` contract without remounting children.
- Create `src/styles/design-system/tokens.css`: shared semantic tokens.
- Create `src/styles/design-system/theme-campus-light.css`: campus theme values.
- Create `src/styles/design-system/theme-charter-navy.css`: navy theme values.
- Create `src/styles/design-system/materials.css`: glass, elevation, focus, and fallback recipes.
- Create or reorganize `src/components/ui/`: accessible visual primitives only.
- Create or reorganize `src/components/layout/`: shared route shell and responsive chrome.
- Create or reorganize `src/components/themes/campus-light/`: campus composition components.
- Create or reorganize `src/components/themes/charter-navy/`: navy composition components.
- Keep business controllers in current feature files or focused controller modules outside theme directories.
- Modify every user-facing route under `src/app/`.
- Modify `src/app/layout.tsx` and `src/app/globals.css` to import a small, explicit layered stylesheet set.
- Remove superseded theme guards and old CSS only after all consumers have migrated.
- Replace `tests/playwright/high-contrast.spec.mjs` with `tests/playwright/dual-theme.spec.mjs`.
- Preserve `tests/playwright/mentor.regression.spec.cjs`.

---

## Task 1: Freeze the Existing UI Contract

**Files:**
- Inspect: `src/app/**/*.tsx`
- Inspect: `src/components/**/*.tsx`, excluding internal HyperFrames implementation
- Inspect: `src/lib/store/theme.ts`
- Inspect: `src/lib/hooks/use-ui-preferences.ts`
- Inspect: `src/lib/guide-rails.ts`
- Modify/Test: `tests/playwright/dual-theme.spec.mjs`

**Interfaces:**
- Consumes: current routes, DOM focus IDs, UI storage keys, callbacks, API calls, and state.
- Produces: a route/state contract that later tasks must preserve.

- [ ] Inventory every user-facing route and all visible elements, actions, focus anchors, and non-happy states.
- [ ] Trace each event handler to its current request, store mutation, navigation, storage, or media side effect.
- [ ] Record a mapping row for every element: current location, business purpose, state/event dependencies, campus destination, navy destination.
- [ ] Add a failing Playwright contract that expects the two new theme IDs on the complete static route set.
- [ ] Confirm the test fails because the new theme IDs do not yet exist.

## Task 2: Replace the Theme and Token Foundation

**Files:**
- Modify: `src/lib/store/theme.ts`
- Modify: `src/components/theme-provider.tsx`
- Create: `src/styles/design-system/tokens.css`
- Create: `src/styles/design-system/theme-campus-light.css`
- Create: `src/styles/design-system/theme-charter-navy.css`
- Create: `src/styles/design-system/materials.css`
- Modify: `src/app/layout.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Produces: `ThemeId = 'campus-light' | 'charter-navy'`, `themeId`, and `setTheme(themeId)`.
- Preserves: localStorage key `mymaic-theme`.

- [ ] Change the theme type and validator to the two new IDs.
- [ ] Default invalid persisted values to `campus-light` without mapping old IDs.
- [ ] Define one semantic token vocabulary for color, typography, spacing, radius, elevation, glass, motion, focus, and z-index.
- [ ] Implement both themes through token values, not selector-by-selector recoloring.
- [ ] Implement Apple-like system typography with Chinese and Latin fallbacks.
- [ ] Add supported, reduced-transparency, and no-`backdrop-filter` material paths.
- [ ] Keep `ThemeProvider` children mounted while only the root attribute changes.
- [ ] Run the targeted theme contract and typecheck.

## Task 3: Build Shared Primitives and Chrome

**Files:**
- Modify: `src/components/platform-nav.tsx`
- Modify: `src/components/conditional-chrome.tsx`
- Modify: `src/components/site-logo.tsx`
- Modify: `src/components/liquid-glass.tsx`
- Modify: `src/components/subscribe-footer.tsx`
- Modify: `src/components/global-route-guide.tsx`
- Modify: `src/components/guide-focus-manager.tsx`
- Create/Modify: focused modules under `src/components/ui/` and `src/components/layout/`

**Interfaces:**
- Consumes: `ThemeId`, language preferences, auth session state, route pathname, and existing callbacks.
- Produces: accessible nav, mobile drawer, language/theme menus, footer, guide rail, and shared UI primitives.

- [ ] Separate auth/language/theme state from themed nav presentation.
- [ ] Build campus and navy nav compositions over the same controller state.
- [ ] Preserve search, links, auth state, sign-out, language switching, theme switching, Escape handling, outside-click behavior, and body-scroll lock.
- [ ] Consolidate duplicate top toolbar, nav, footer, card, dialog, menu, and control patterns after usage proof.
- [ ] Preserve all guide deep links and focus targets.
- [ ] Verify keyboard, touch target, responsive drawer, and focus behavior in both themes.

## Task 4: Recompose Brand and Conversion Routes

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/app/home-blocks.tsx`
- Modify: `src/app/auth/page.tsx`
- Modify: `src/app/auth/AuthForm.tsx`
- Modify: `src/app/auth/UdsAuthBrandCopy.tsx`
- Modify: `src/app/auth/auth.css`
- Modify: `src/app/pricing/page.tsx`
- Modify: `src/app/pricing/pricing-content.ts`
- Modify: `src/app/pricing/pricing.module.css`
- Modify: `src/app/guide/page.tsx`
- Modify: `src/app/guide/guide.module.css`

**Interfaces:**
- Preserves: auth, redirect, billing, entitlement, payment polling, QR payment, guide, and CTA behavior.

- [ ] Recompose the home route in both themes while preserving composer, proof, workflow, capability, CTA, and footer elements.
- [ ] Recompose auth while preserving login/register fields, validation, submission, redirect, and focus anchors.
- [ ] Recompose pricing while preserving plans, providers, QR states, account synchronization, and paid entitlement behavior.
- [ ] Recompose guide while preserving route/focus navigation and onboarding meaning.
- [ ] Test all interactive and state variants in both themes.

## Task 5: Recompose Learning and Discovery Routes

**Files:**
- Modify: `src/app/courses/page.tsx`
- Modify: `src/app/courses/[id]/page.tsx`
- Modify: `src/app/dashboard/page.tsx`
- Modify: `src/app/explore/page.tsx`

**Interfaces:**
- Preserves: course search/filter/sort/view state, dynamic course ID, curriculum behavior, dashboard data, and exploration fingerprint persistence.

- [ ] Recompose course discovery and detail in both themes.
- [ ] Preserve search, category, level, sort, grid/list, carousel, curriculum accordion, instructor, and related-course behavior.
- [ ] Recompose dashboard stats, activity, streak, and goal surfaces without changing data.
- [ ] Recompose the explore diagnostic flow without changing scenario selection, result calculation, fingerprint persistence, or recommendations.
- [ ] Test responsive and empty-state behavior in both themes.

## Task 6: Recompose the Creation Pipeline

**Files:**
- Modify: `src/app/practice/page.tsx`
- Modify: `src/app/generation-preview/page.tsx`
- Modify: `src/app/pptx-preview/page.tsx`
- Modify: directly used presentational components only

**Interfaces:**
- Preserves: requirement drafting, presets, providers, agent configuration, streaming generation, task polling, paid gate, deck preview, export, and recent classroom persistence.

- [ ] Extract presentation from the large practice route without changing handlers or payloads.
- [ ] Recompose every composer, preset, provider, agent, and recent-classroom state in both themes.
- [ ] Recompose streaming generation progress, agent reveal, error/retry, navigation, and video status.
- [ ] Recompose PPT task submission, polling, slide preview, paid gate, download, and failure states.
- [ ] Exercise the complete practice-to-preview-to-classroom navigation contract.

## Task 7: Recompose Classroom and Agent Audit Routes

**Files:**
- Modify: `src/app/classroom/[id]/page.tsx`
- Modify: `src/app/classroom/[id]/error.tsx`
- Modify: `src/app/classroom/[id]/agents/page.tsx`
- Modify: `src/components/classroom-shell*.tsx`
- Modify: `src/components/classroom/**/*.tsx`
- Modify: directly used classroom panel components

**Interfaces:**
- Preserves: classroom lookup, scene state, playback, TTS, video polling, avatar, quiz, whiteboard, support, agent trace, filtering, modal, and error telemetry.

- [ ] Put classroom runtime state in one shared controller boundary.
- [ ] Build campus classroom-theatre and navy classroom-control-room compositions from the same state and callbacks.
- [ ] Preserve every playback and scene transition control.
- [ ] Recompose the agent trace page as campus collaboration lab and navy audit ledger while preserving event/filter behavior.
- [ ] Verify runtime state does not reset when switching themes.

## Task 8: Recompose Tutor, Settings, and Global States

**Files:**
- Modify: `src/app/tutor/page.tsx`
- Modify: `src/app/tutor/TutorPageClient.tsx`
- Modify: `src/app/tutor/TutorLandingView.tsx`
- Modify: `src/app/tutor/TutorSessionView.tsx`
- Modify: `src/app/tutor/tutor.module.css`
- Modify: `src/app/mentor/page.tsx`
- Modify: `src/app/settings/page.tsx`
- Modify: `src/app/loading.tsx`
- Modify: `src/app/error.tsx`
- Modify: `src/app/not-found.tsx`

**Interfaces:**
- Preserves: Tutor/Mentor aliasing, session history, chat, voice, lip sync, quiz/support panels, bootstrap state, theme persistence, retry, and navigation.

- [ ] Recompose landing and active Tutor views in both themes without duplicating session logic.
- [ ] Preserve Mentor route parity and existing regression selectors/behavior where they encode functionality.
- [ ] Replace settings theme cards and live preview with the two new themes.
- [ ] Recompose global loading, error, not-found, and retry states.
- [ ] Test voice-unavailable, loading, empty history, error, and active-session states.

## Task 9: Remove the Old Visual System

**Files:**
- Modify: `src/app/layout.tsx`
- Modify/Delete: superseded files under `src/app/styles/`
- Modify/Delete: superseded files under `src/styles/themes/`
- Delete after migration proof: `src/components/strict-high-contrast-guard.tsx`
- Delete after migration proof: `src/components/dark-surface-legibility.tsx`
- Delete after migration proof: superseded chrome/footer/theme components

**Interfaces:**
- Consumes: complete migrated UI.
- Produces: one layered design system without old-theme selectors or specificity guards.

- [ ] Search all source files for old theme IDs, old token namespaces, obsolete selectors, and dead imports.
- [ ] Migrate every remaining legitimate style into the new layered system.
- [ ] Remove old theme files, high-contrast guards, unused classic/dark styles, inline global overrides, and redundant numbered passes.
- [ ] Prove no visible or interactive element depended on each deleted file.
- [ ] Run typecheck, lint, targeted route tests, and production build.

## Task 10: Complete Dual-Theme Regression and Final Audit

**Files:**
- Modify: `tests/playwright/dual-theme.spec.mjs`
- Preserve/Modify selectors only if necessary: `tests/playwright/mentor.regression.spec.cjs`
- Modify: existing Playwright helpers/config only when needed for viewport/theme coverage

**Interfaces:**
- Produces: reproducible evidence that both visual systems preserve behavior.

- [ ] Test all static routes in both themes at 390px, 768px, and 1440px.
- [ ] Exercise valid dynamic course and classroom routes using existing fixtures or isolated network mocks.
- [ ] Assert the active theme, no horizontal overflow, visible focus, usable primary actions, and state continuity after switching.
- [ ] Capture screenshots for both themes without committing generated artifacts.
- [ ] Run `npm run typecheck`.
- [ ] Run `npm run lint`.
- [ ] Run `npm run build`.
- [ ] Run `npm run test:mentor`.
- [ ] Run `npx playwright test tests/playwright/dual-theme.spec.mjs --config=playwright.config.cjs`.
- [ ] Inspect the final diff and revert any non-UI business change introduced during the refactor.
- [ ] Report exact route coverage, deleted debt, verification results, and any explicit remaining risk.

---

## Copy-Paste Autonomous Execution Prompt

```text
你现在位于 MyMAIC 仓库根目录。你的身份是“资深产品设计负责人 + 资深 Next.js/React 前端架构师 + 无障碍与视觉回归工程师”。不要只给建议、设计稿或实施计划；请直接在当前工作树内完成全站 UI/UX 重构、验证、修复与最终报告。

# 一、启动硬门槛

1. 在做任何分析或修改前，先读取并遵守仓库根目录的 `AGENTS.md`。
2. 按 `AGENTS.md` 验证全局 gstack。若缺失，立即停止，不得绕过。
3. 必须通过当前智能体的 Skill 工具真实调用系统全局安装的 `fantastic-ui` skill，并遵循其完整工作流；不能只在回复中声称“已使用”。若 skill 不可调用，立即停止并明确报告，不得用普通审美判断冒充。
4. 不要等待我中途确认。整个任务按下述阶段自治执行；每个阶段完成自检后继续，直到所有验收通过。
5. 只在当前仓库/工作树中工作。不要触碰主检出目录，不要创建无关文件，不要覆盖用户已有的无关改动。

# 二、唯一目标

彻底重构 MyMAIC 所有用户可见前端页面，使全站只保留两套可实时切换、完整统一但拥有独立页面编排的主题：

- `campus-light`：校园明亮风
- `charter-navy`：宪章海军风

两套主题可以拥有不同的 Hero、导航呈现、内容分区、卡片组合、信息密度和页面节奏，但必须共用完全相同的业务逻辑、状态、请求、副作用、权限和事件处理。

本任务只允许修改 UI/UX。任何现有功能都不得因重构发生变化，包括但不限于：登录注册、支付权益、课程、Agent 协作、课堂生成、PPT、视频生成与下载、Edge TTS、语音识别、语音播放、口型同步、Tutor/Mentor、课堂播放、轮询、错误上报、三语切换、Guide 深链和焦点管理。

# 三、绝对禁止项

除主题 UI 状态外，禁止改变以下内容的语义或结果：

- `src/app/api/**` 的端点、请求/响应结构与状态码。
- 数据模型、Zod schema、业务类型、数据库、鉴权与权限判断。
- fetch URL、method、headers、payload、缓存语义、重试与轮询语义。
- 生成、TTS、ASR、视频、PPT、支付、课堂和 Tutor 状态机。
- 路由路径、查询参数、重定向、动态参数和深链含义。
- localStorage/sessionStorage 中的业务数据结构。
- 表单默认值、校验规则、提交条件和禁用条件。
- 播放、下载、导出、支付、错误上报和恢复行为。
- 中文、英文、西班牙文三语能力。

允许修改 `src/lib/store/theme.ts` 这一纯 UI 状态模块，但必须保留持久化 key `mymaic-theme`。旧 `vivid`、`high-contrast`、`classic`、`dark` 值全部视为无效并回退到 `campus-light`；不要做旧值映射，不要保留旧主题兼容层。

禁止为了“看起来完成”而：

- 新增 `116-*` 或其他更高优先级 CSS 覆盖文件。
- 使用大面积 `!important`、三重复属性选择器或核弹级 specificity。
- 在两套主题中复制 fetch、polling、mutation、storage、权限或业务 handler。
- 删除暂时不知道用途的元素、状态、DOM id、aria 属性或回调。
- 用静态假数据替代真实业务状态。
- 留下 TODO、TBD、占位卡片、无作用按钮、断开链接或临时兼容 CSS。
- 下载、嵌入或分发 Apple 专有字体文件。
- 修改 HyperFrames 内部实现，除非某个主站可见 UI 暴露点必须做纯展示调整；不得改变其渲染行为。
- 增加无必要依赖；优先复用现有 React、CSS、Motion、GSAP、Lucide 和 `LiquidGlass` 能力。

# 四、先做基线审计，再改代码

开始编辑前，完整读取并建立前端基线：

- `package.json`
- `src/app/layout.tsx`
- `src/app/globals.css`
- `src/app/**/page.tsx`
- `src/app/**/error.tsx`
- `src/app/loading.tsx`
- `src/app/not-found.tsx`
- `src/components/` 中被主站页面使用的组件
- `src/lib/store/theme.ts`
- `src/components/theme-provider.tsx`
- `src/lib/hooks/use-ui-preferences.ts`
- `src/lib/guide-rails.ts`
- `tests/playwright/**`
- 所有 `src/app/styles/*.css` 与 `src/styles/themes/*.css` 的入口、引用和覆盖关系

忽略 `src/components/hyperframes` 的内部编辑器/渲染器实现，除非它直接构成主站可见页面。

建立一份工作台账（可作为会话内记录，不要为了记笔记污染仓库），对每条路由逐项记录：

1. 页面目标和主要用户任务。
2. 当前全部可见元素。
3. 所有字段、按钮、链接、菜单、筛选、排序、分页、折叠、弹层、媒体和 CTA。
4. loading、empty、error、offline、disabled、permission、paid-gate、polling、success、failure 状态。
5. 每个元素依赖的数据、事件 handler、API、store、storage、路由和焦点锚点。
6. 在 `campus-light` 中的新位置与层级。
7. 在 `charter-navy` 中的新位置与层级。

任何现有元素在删除前都必须能证明是失效/未使用代码；否则必须映射进两套新编排。

# 五、前端架构硬要求

目标依赖方向必须清晰：

design tokens
→ theme materials / typography
→ accessible UI primitives
→ shared headless feature controllers
→ shared feature views
→ campus-light compositions / charter-navy compositions
→ route entry points

具体要求：

- 请求、业务 state、effects、polling、storage、权限和 handler 必须位于主题分支上方。
- 主题组件只能接收明确的 props、状态和回调。
- 主题切换只替换表现层，不得重新创建业务会话或重置页面状态。
- 切换主题时保留表单输入、选择项、会话、生成进度、播放进度、滚动语义和当前路由。
- 如果现有页面同时包含业务控制和巨大 JSX，先做行为等价的 controller/view 拆分，再分别编排主题。
- 不要为了抽象而抽象；只提取被复用的业务控制器、语义 primitives 和模式。
- 保持 TypeScript 严格类型，不使用 `any` 或双重断言逃逸。

建议文件职责（可按仓库惯例微调名称，但不能混淆职责）：

- `src/styles/design-system/tokens.css`
- `src/styles/design-system/theme-campus-light.css`
- `src/styles/design-system/theme-charter-navy.css`
- `src/styles/design-system/materials.css`
- `src/components/ui/*`
- `src/components/layout/*`
- `src/components/themes/campus-light/*`
- `src/components/themes/charter-navy/*`

不要把两套完整页面和业务逻辑塞进同一个超大文件。

# 六、统一设计系统

## 6.1 主题契约

将：

`ThemeId = 'vivid' | 'high-contrast'`

替换为：

`ThemeId = 'campus-light' | 'charter-navy'`

默认主题为 `campus-light`。保留 `mymaic-theme` 存储 key。`ThemeProvider` 只更新 `<html data-theme>`，不得通过 key 或条件根节点导致 children 重挂载。

导航、设置页和所有主题相关 copy 必须同时更新中文、英文、西班牙文：

- 校园明亮 / Campus Light / Campus Luminoso
- 宪章海军 / Charter Navy / Azul Marino Institucional

如果西班牙文现有产品语气更合适，可在不改变含义的前提下优化，但三语必须完整。

## 6.2 Apple 官网风格字体

使用合法系统字体栈，不引入字体文件：

`-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`

要求：

- Display、Title、Body、Caption 使用语义字号/行高/字重令牌。
- 大标题使用紧凑 tracking 和清晰层级，不机械套用超大粗体。
- 中文不得因西文字体设置出现过细、截断或异常字距。
- 数字、价格、进度和统计数据使用稳定的 tabular number 设置。
- 控件文字不得小于可读阈值；移动端正文保持舒适行高。

## 6.3 校园明亮风 `campus-light`

视觉关键词：日光、开放校园、学习成长、自然通透、亲和、现代教育。

建议起始色（必须按 WCAG 实测调整，不要盲目照抄）：

- page: `#F4F7F2`
- page-alt: `#EAF1EC`
- surface: `rgba(255, 255, 255, 0.72)`
- surface-strong: `rgba(255, 255, 255, 0.90)`
- ink: `#10231B`
- muted: `#5D6B64`
- primary: `#176B4D`
- primary-strong: `#0E5138`
- sky: `#2F6BFF`
- warm accent: `#C58A2B`
- line: `rgba(19, 49, 37, 0.12)`

编排语气：

- 首页像开放校园门户与创作入口。
- 工作台像自然采光的学习桌。
- 卡片间留有呼吸，不把每块内容都装进边框。
- 校园图像作为空间与情绪线索，不作为遮挡文字的装饰。
- 关键信息通过清晰排版、柔和色块和空间层级突出。

## 6.4 宪章海军风 `charter-navy`

视觉关键词：海军蓝、学术宪章、可信、秩序、研究、专业控制台、克制黄铜。

建议起始色（必须按 WCAG 实测调整）：

- page: `#071525`
- page-alt: `#0B1E33`
- surface: `rgba(14, 35, 58, 0.72)`
- surface-strong: `rgba(16, 41, 67, 0.92)`
- ink: `#F6F2E8`
- muted: `#B8C4D0`
- primary: `#A9C7F5`
- primary-strong: `#D6E4FA`
- brass: `#C6A66A`
- brass-strong: `#E1C58B`
- line: `rgba(226, 235, 245, 0.16)`

编排语气：

- 首页像正式学术入口与任务指挥台。
- 工作台像研究控制室与档案桌。
- 信息密度可略高于校园主题，但层级必须清晰。
- 黄铜金只用于关键强调、状态和精细分隔，不大面积铺色。
- 禁止把海军主题做成纯黑高对比模式或廉价霓虹科技风。

## 6.5 毛玻璃与材质

尽可能呈现 Apple 官网式玻璃，但必须服务层级和可读性：

- 适用：全站导航、搜索、主题/语言菜单、侧栏、浮动工具栏、卡片、Dialog、Popover、媒体控制、课堂控制、状态浮层。
- 谨慎：大段正文、高密度表格、长列表、表单输入主体。
- 禁止：整页持续 blur、对正文父容器使用 `filter: blur()`、在滚动大区域堆叠多个重 blur。

玻璃 recipe 使用统一语义令牌：

- 半透明主题 tint。
- `backdrop-filter` / `-webkit-backdrop-filter` 的 blur + saturate。
- 1px 半透明边缘描边。
- 顶部/侧边 specular highlight。
- 克制的环境阴影和 inset highlight。
- 圆角与层级统一，不随机“药丸化”所有控件。
- 允许细微噪点或光泽伪元素，但不得影响性能和文本清晰度。

必须提供：

- `@supports (backdrop-filter: blur(...))` 增强路径。
- 不支持 blur 时的高不透明实色 surface。
- `prefers-reduced-transparency` 的实色回退。
- `prefers-reduced-motion` 的无位移动画路径。

## 6.6 交互与动效

- 优先使用 opacity 和 transform。
- 动效表达因果、层级和状态变化；不要做持续漂浮和无意义视差。
- GSAP/ScrollTrigger 与 Motion 仅保留一种最合适的实现于同一交互，不双重驱动。
- 路由首屏、列表渐入、Dialog、菜单和状态切换有克制的统一节奏。
- 所有 hover 都必须有键盘 focus-visible 等价状态。
- 触控目标建议不小于 44×44px。

# 七、逐页拆解与重组要求

以下是最低覆盖，不代表可以跳过代码中发现的其他元素。

## 7.1 `/` 首页

保留并重新组合：

- 全站导航、品牌、语言/主题/账户入口。
- 主 Hero、产品价值、主 CTA。
- 需求/命令 composer 及全部输入、预设和提交行为。
- 证明/桥接内容、系统展示、四步工作流、能力卡片、最终 CTA、Footer。
- 三语 copy 与现有锚点。

校园版：开放校园门户；将 composer 作为采光玻璃主工作台，工作流像校园路径，能力模块像学院/实验室。

海军版：学术任务指挥台；Hero 与 composer 组成正式任务甲板，工作流像编号宪章章节，能力模块像研究部门。

## 7.2 `/auth`

保留：

- 登录/注册切换。
- 所有字段、显示/隐藏、校验、错误、pending、成功、redirect 和 focus id。
- 品牌说明与校园媒体。

校园版：友好的校园迎新/注册入口，图像与表单自然分栏。

海军版：正式、安全的学术门户，使用深色玻璃身份面板和清晰信任信息。

删除当前页面内联全局高特异性覆盖，迁入新设计系统。

## 7.3 `/pricing`

保留：

- 套餐、权益、价格、CTA。
- Alipay、WeChat、PayPal 等现有支付入口。
- QR、pending、success、failure、account/entitlement sync 与教师权限状态。

校园版：清晰、亲和的方案比较与权益说明。

海军版：正式 membership/charter 层级与付款凭证面板。

付款状态必须比装饰效果更醒目。

## 7.4 `/guide`

保留 Guide 的节点、路径、deep link、focus 查询参数和引导含义。

校园版：校园路线图/学习旅程。

海军版：宪章目录/系统航图。

不要把它继续做成仅供开发者阅读的视觉补丁说明页；在不改变现有导航功能的前提下，重组为面向用户的产品引导。

## 7.5 `/courses`

保留搜索、分类、难度、排序、grid/list、课程卡片、空态和导航。

校园版：开放课程目录与校园图书馆。

海军版：学术档案目录与课程索引。

移动端筛选使用可访问 Drawer/Popover，不能丢筛选状态。

## 7.6 `/courses/[id]`

保留动态 ID、Hero carousel、课程信息、curriculum accordion、讲师、相关课程和 CTA。

校园版：课程展页与学习路线。

海军版：课程档案与章节目录。

## 7.7 `/dashboard`

保留统计卡、周活动图、streak、goal 和全部现有数据。

校园版：学生计划板与成长概览。

海军版：学习 ledger 与进度指挥面板。

图表必须有文本/aria 等价信息，不能只靠颜色。

## 7.8 `/explore`

保留冲突场景选择、预测/偏差步骤、结果、fingerprint 持久化、推荐和 Mentor 跳转。

校园版：互动学习实验室。

海军版：分析室与决策档案。

步骤、当前状态和结果因果必须比装饰更清楚。

## 7.9 `/practice`

这是核心创建入口。完整保留：

- requirement composer。
- 预设与输入状态。
- provider 设置。
- Agent 选择、角色与讨论轮次。
- 最近课堂。
- 上传/解析、校验、提交、禁用、错误与导航行为。
- 所有当前代码中实际存在的高级选项。

校园版：开放创作 studio，按“目标 → 资料 → 协作 → 生成”渐进组织。

海军版：mission brief / production docket，以编号区块和状态摘要组织。

可以拆分超大组件，但不能改变 handler、payload、默认值或提交时机。

## 7.10 `/generation-preview`

保留 streaming、Agent reveal、阶段标题/说明、进度、错误、重试、视频轮询和后续导航。

校园版：可理解的课堂生成旅程。

海军版：正式 operation timeline 与任务状态。

必须让用户知道“正在做什么、已完成什么、失败后怎么办”。

## 7.11 `/pptx-preview`

保留 PPT 提交、任务轮询、slide visual、paid teacher gate、下载、错误与重试。

校园版：deck studio 与视觉预览台。

海军版：presentation bureau 与发布控制台。

媒体预览在窄屏保持正确比例，不遮挡主要操作。

## 7.12 `/classroom/[id]`

保留并逐项验证：

- classroom 数据加载与动态 ID。
- scene 导航。
- slide/video 中心舞台。
- teacher avatar。
- 播放、暂停、进度、音量、TTS/voice。
- video task/status。
- Agents、quiz、whiteboard、support 和现有 panel。
- error telemetry 与恢复。

校园版：明亮课堂剧场与互动白板空间。

海军版：课堂控制室与正式演示厅。

共享一个 runtime/controller。切换主题不得丢失 scene、播放和生成状态。

## 7.13 `/classroom/[id]/agents`

保留 trace timeline、thinking/tool_use/tool_result/error/completed 类型、筛选、详情和 modal。

校园版：协作实验室。

海军版：审计 ledger。

不要隐藏失败事件或弱化审计信息。

## 7.14 `/tutor` 与 `/mentor`

两条路由保持现有别名/共享关系。保留：

- landing 与 active session。
- 能力/学科选择。
- chat、history、bootstrap、loading、empty、error。
- voice input/output、ASR、TTS、lip sync。
- quiz、support、diagnosis、explore fingerprint 和相关 panel。
- 所有 Playwright Mentor 回归所验证的功能。

校园版：个人学习桌与导师会话空间。

海军版：研究 console 与学术辅导档案。

两套主题不得分别实现聊天或语音逻辑。

## 7.15 `/settings`

只展示并控制两个新主题，提供真实 live preview、当前状态、键盘选择和三语标签。

校园版与海军版 preview 必须准确反映真实 token/材质，而不是静态假图。

保留语言和其他现有设置行为；不要新增无后端支持的开关。

## 7.16 全局状态页

重构：

- `src/app/loading.tsx`
- `src/app/error.tsx`
- `src/app/not-found.tsx`
- `src/app/classroom/[id]/error.tsx`

两套主题都要有清晰的 loading、错误原因、重试/返回操作和焦点处理；不得吞掉 error telemetry。

# 八、共享壳层与响应式

统一治理：

- `src/app/layout.tsx`
- `src/components/conditional-chrome.tsx`
- `src/components/platform-nav.tsx`
- Logo、搜索、主题/语言菜单、账户菜单、移动 drawer。
- Footer、subscribe CTA。
- Guide rail 和 focus manager。
- Skip link 与 `#main-content`。

要求：

- 不同路由不再各自复制导航。
- 清楚定义哪些沉浸式课堂页面使用简化 chrome，但功能入口不能丢。
- 390px：单列、无横向滚动、主 CTA 易触达、弹层不超屏。
- 768px：合理双栏/可折叠侧栏。
- 1440px：充分利用空间但控制正文行宽。
- 处理 safe area、sticky/fixed 遮挡、虚拟键盘和移动 drawer body lock。
- Table/timeline/chart 在窄屏采用语义等价重排，不能简单缩小到不可读。

# 九、清除旧 CSS 债务

当前仓库存在明确的累计覆盖债务：

- `src/app/layout.tsx` 顺序导入多轮 90–115 样式。
- `src/app/globals.css` 又导入 00–95 等样式。
- `src/styles/tokens-unified.css` 记录 foundation、`--uds-*`、`--mc-*` 三套并存 token。
- 存在 `theme-vivid.css`、`theme-high-contrast.css` 以及遗留 classic/dark。
- `strict-high-contrast-guard.tsx`、`dark-surface-legibility.tsx` 等通过高特异性兜底。
- 页面存在内联 `<style>`、大量主题分支和 `!important`。

本次必须真正替换，而不是再叠一层：

1. 建立新的 cascade layer 顺序：tokens、base、components、pages、utilities/overrides（overrides 只允许极少明确例外）。
2. 所有新 token 只有一个语义命名体系。
3. 迁移每个使用方后删除旧 token、旧主题选择器和旧文件。
4. 移除 `strict-high-contrast-guard.tsx` 与旧高对比测试。
5. 移除已确认无使用方的 legacy chrome/footer/theme 组件。
6. 删除之前先用搜索和运行验证证明已替代。
7. 最终全仓不得出现旧主题 ID（测试迁移说明或历史文档除外）。
8. 不保留“临时兼容，之后再清”的代码。

# 十、无障碍、性能与质量

- 正文和控件满足 WCAG AA；不要把 `charter-navy` 当成免检深色主题。
- 键盘可完成导航、主题/语言切换、表单、筛选、Dialog、Accordion、课堂控制和 Tutor 核心操作。
- Dialog/Drawer 有正确 focus trap、Escape、返回焦点和 aria。
- 状态不能只靠颜色表达。
- 图片保留合适 alt；装饰图正确隐藏。
- reduced-motion 与 reduced-transparency 有完整路径。
- 避免大面积实时 blur、滚动 filter、layout thrashing 和持续动画。
- 控制 client component 体积；不要为了主题复制整套依赖。
- 不引入控制台错误、hydration warning、React key warning 或未处理 Promise。

# 十一、验证要求

先改测试契约，再实现，再全量验证。

1. 删除/替换 `tests/playwright/high-contrast.spec.mjs`。
2. 新建 `tests/playwright/dual-theme.spec.mjs`，至少覆盖：
   - `/`
   - `/auth`
   - `/pricing`
   - `/guide`
   - `/courses`
   - 一个有效 `/courses/[id]`
   - `/dashboard`
   - `/explore`
   - `/practice`
   - `/generation-preview`
   - `/pptx-preview`
   - `/tutor`
   - `/mentor`
   - `/settings`
   - 一个可用 `/classroom/[id]`
   - 对应 `/classroom/[id]/agents`
   - 不存在路由
3. 每条可测路由在 `campus-light`、`charter-navy` 和 390/768/1440 视口验证：
   - 正确 `data-theme`
   - 页面可见且主要操作存在
   - 无横向溢出
   - 无 console/page error
   - focus-visible 清楚
   - 关键文本对比度达标
   - 导航、Drawer、菜单可用
4. 为主题切换增加状态连续性测试：在有输入/选择/会话状态时切换，断言状态未丢失。
5. 动态路由使用仓库已有 fixture/mock 数据或 Playwright 隔离网络 mock；不得修改生产逻辑来迎合测试。
6. 保留并通过 Mentor regression。
7. 为两主题保存临时截图用于人工自检，但不要提交生成截图、trace 或 report。

按现有脚本依次运行：

- `npm run typecheck`
- `npm run lint`
- `npm run build`
- `npm run test:mentor`
- `npx playwright test tests/playwright/dual-theme.spec.mjs --config=playwright.config.cjs`

若任一失败，诊断根因、修复并重新运行受影响的最小集合，最后再执行完整验收。不要把失败归因于“旧问题”后直接结束；只有能用修改前基线明确证明与本次无关时，才可在最终报告中单独说明。

使用 gstack `/qa`（若当前环境按仓库规范提供）完成最终页面 QA，重点检查双主题一致性、交互可用性、响应式、文本截断、玻璃可读性和主题切换状态连续性。

# 十二、自治阶段与自检门

按以下顺序执行，不跳步：

阶段 A：仓库与功能契约审计
- 输出会话内路由/元素/状态映射。
- 确认所有业务逻辑边界。

阶段 B：主题基础与 primitives
- 新主题 store、tokens、材质、字体、基础控件通过 targeted tests。

阶段 C：共享 chrome
- Nav/Footer/Guide/主题/语言/账户/移动端通过交互检查。

阶段 D：品牌与转化页面
- `/`、`/auth`、`/pricing`、`/guide` 两主题完成并自检。

阶段 E：学习发现页面
- `/courses*`、`/dashboard`、`/explore` 两主题完成并自检。

阶段 F：内容生产页面
- `/practice`、`/generation-preview`、`/pptx-preview` 两主题完成并自检。

阶段 G：课堂与 Agent 页面
- `/classroom/[id]*` 两主题完成并验证状态连续性。

阶段 H：Tutor、Mentor、Settings、全局状态
- 两主题完成并通过 Mentor regression。

阶段 I：旧系统清理
- 删除旧主题、旧 guard、失效 CSS、重复组件；搜索无残留。

阶段 J：全站验收
- 全部静态检查、build、e2e、截图与 diff 审计通过。

# 十三、完成定义

只有同时满足以下条件才可宣布完成：

- 所有用户可见页面都具有两套完整而非仅换色的主题编排。
- 全部原有字段、入口、操作和状态都有映射且可用。
- 主题切换不丢任何业务状态。
- 旧主题与旧高对比契约已删除。
- 不再依赖编号覆盖链和核弹级 specificity。
- 没有业务/API/数据逻辑改动。
- 三语、响应式、键盘、reduced-motion/transparency 可用。
- typecheck、lint、build、Mentor regression、双主题 Playwright 全部通过。
- 最终 git diff 已逐文件审查，不含无关改动、生成物和临时文件。

# 十四、最终回复格式

完成后只报告事实，按以下结构：

1. `实现结果`：双主题架构和最重要的页面重组。
2. `页面覆盖`：逐路由列出 campus/charter 完成情况。
3. `功能保护`：说明哪些关键业务链路已回归确认。
4. `旧债清理`：列出删除的旧主题、guard、CSS 与重复组件。
5. `验证`：列出每条命令及通过结果、覆盖视口和主题。
6. `剩余风险`：只列真实且明确的风险；没有则写“无已知阻塞风险”。

不要以“我建议”“可以继续”“下一步考虑”结束。不要在尚未完成实现和验证时声称完成。
```
