# MyMAIC 模块化现代化与端到端使用案例

本文档将 MyMAIC 的现有功能拆为可独立演进、可独立验证的模块。原则是：**升级实现边界与质量门禁，不改变已对外暴露的页面、接口、数据格式和任务状态语义。**

## 模块地图

| 模块 | 现有契约 | 保持的技术路线 | 现代化重点 | 验证入口 |
| --- | --- | --- | --- | --- |
| 应用壳与页面 | App Router 页面、主题、多语言与导航 | Next.js App Router、React 19、TypeScript | 页面边界保持服务端优先，客户端交互保持在局部组件 | `npm run build`、页面 E2E |
| 课堂运行时 | `/classroom/[id]`、场景、Agent trace、白板与互动 | React、Zustand、共享领域类型 | 以领域类型而非临时对象传递课堂状态 | 课堂页、Agent API |
| 生成编排 | 主题/PPT 到课堂草稿、场景、问答与题目 | Route Handlers、Zod、能力注册表 | 所有不可信请求在边界校验；保持既有 JSON 响应形状 | `api/generate/*` |
| 导师系统 | 会话、知识问答、苏格拉底追问、导航器与协作写作 | React、服务端 tutor capability | 保持 capability 名称、会话持久化和测试选择器 | `npm run test:mentor` |
| 知识与记忆 | 知识库索引、检索、学习者画像与 Agent memory | PostgreSQL、文件缓存、服务端检索模块 | 明确服务端边界，不把索引实现泄漏到页面 | `api/knowledge-base/*` |
| PPT 与视频 | PPT 生成/预览、旁白、MP4、任务状态轮询 | PptxGenJS、Edge TTS、Remotion、FFmpeg | Remotion 使用显式、强类型的 Webpack 配置；任务阶段保持不变 | `api/video-generation/*` |
| 身份、计费与数据 | 登录、会话、套餐、支付回调、课堂归属 | PostgreSQL、Route Handlers | 保持现有认证、支付和数据迁移契约 | `api/auth/*`、`api/billing/*` |
| 视觉与无障碍 | 主题、动效、焦点引导、高对比度 | CSS、Motion、GSAP、语义化 HTML | 以 DOM 类型守卫保障焦点与文本选择行为 | `npm run test:high-contrast` |
| 第三方视频工作区 | `src/components/hyperframes` 的上游完整工作区 | HyperFrames 自带 Bun workspace | 作为独立上游工程验证，不纳入 Next 应用的 ESLint/TypeScript 编译范围 | 该目录自身的 Bun 脚本 |

## 已落地的兼容性改写

1. ESLint 改为面向 MyMAIC 应用本身的质量门禁：排除构建产物、临时目录、代理技能目录及未被应用导入的 HyperFrames 上游工作区；CommonJS Playwright/运维脚本保留其既有模块格式。
2. TypeScript 编译范围同步排除独立的 HyperFrames 工作区及生成目录，避免缺少其私有 workspace 依赖时污染应用类型检查。
3. `ClassroomPayload` 补充可选的 `generatedVideo` 领域字段，与已有 PostgreSQL JSON 查询和首页视频回放契约一致。
4. 引导焦点管理器使用 DOM 类型谓词，只对 `input` 与 `textarea` 调用选区 API，保留原有自动聚焦和光标置尾行为。
5. Remotion 渲染器去除不安全的 `any`，以 Remotion 导出的 Webpack 类型描述复制插件配置。渲染输入、输出、编码和重试逻辑保持原样。

## 当前版本策略

- Next.js、React、TypeScript、Zod、Zustand 已处于其当前稳定主线。升级时优先采用兼容的补丁/小版本，并将框架与插件保持同一发布线。
- 视频仍以 Remotion + FFmpeg 作为生产渲染主链。Remotion 的 `renderMedia()` 原生支持进度、并发、浏览器路径、取消与编码配置，符合当前任务轮询模型。
- Playwright 是跨 Chromium、Firefox、WebKit 的端到端门禁；新增用户旅程应沿用可访问性定位器和稳定的 `data-testid`。
- HyperFrames 不是 MyMAIC 运行时依赖。它保留为独立上游工程，不以“复制源码后一起编译”的方式影响应用发布。

## 完整使用案例：一节可交付的 AI 课堂

### 目标

教师为“AI 辅助决策中的证据与权衡”创建一节 20 分钟的三语课堂，并交付可回放课堂、PPT、旁白视频和课后导师练习。

### 操作流程

1. 教师进入首页或生成页，填写主题、学科、语言、课堂目标，并选择教师、助教和好奇学生 Agent。
2. 系统通过生成编排接口产出课堂草稿、场景、讨论角色、测验与支持材料；课堂创建后返回稳定的 `classroomId`。
3. 教师在课堂页审阅场景、白板、Agent trace 和交互内容，必要时导出 PPT。
4. 教师提交视频任务。系统依次执行 PPT 内容准备、逐页 TTS、Remotion 合成和 MP4 输出，并持续通过任务接口返回阶段与进度。
5. 视频完成后，课堂页播放输出文件；`generatedVideo` 元数据使首页的最近课堂列表能够显示可回放视频。
6. 学生进入 Mentor，先进行知识问答，再通过苏格拉底追问和 Student Navigator 形成带证据与权衡的决策草案。
7. 认证、套餐与计费接口维持课堂归属和权限；教师可回到课堂、下载产物或继续辅导会话。

### 可验证结果

- `npm run build` 必须成功生成所有页面和 API 路由。
- `npm run test:mentor` 覆盖知识问答、导航器、协作写作、会话切换与记忆回放。
- `npm run test:high-contrast` 覆盖主题与高对比度关键路径。
- 视频任务可从 `queued/running` 进展到 `completed` 或带有可解释错误信息的 `failed`，不改变既有 API 状态字段。

## 升级准入规则

每次依赖或模块升级均应先执行：构建、目标模块 E2E、目标 API 合约断言和一次真实或模拟的视频任务。只有输入、响应字段、任务状态、课堂链接、下载链接和持久化数据均保持兼容时，才可合并升级。
