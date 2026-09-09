# MyMAIC — Code Wiki 完整技术文档

> **项目名称**: MyMAIC (aristAI 平台)  
> **产品定位**: AI 原生课堂生成与交付平台  
> **部署地址**: `http://120.53.222.178:8302/`  
> **技术栈**: Next.js 16 + React 19 + TypeScript 5.9 + Zustand + Zod + PostgreSQL  
> **文档生成日期**: 2026-04-29

---

## 目录

1. [项目整体架构](#1-项目整体架构)
2. [系统架构图](#2-系统架构图)
3. [目录结构详解](#3-目录结构详解)
4. [路由与页面体系](#4-路由与页面体系)
5. [核心模块职责](#5-核心模块职责)
6. [关键类与函数说明](#6-关键类与函数说明)
7. [API 端点全览](#7-api-端点全览)
8. [数据流与状态管理](#8-数据流与状态管理)
9. [依赖关系详解](#9-依赖关系详解)
10. [项目运行方式](#10-项目运行方式)
11. [Flipbook 融合切入点分析](#11-flipbook-融合切入点分析)

---

## 1. 项目整体架构

### 1.1 产品概述

MyMAIC 不属于单点式聊天应用，而是一条可落地的完整教学生产链路：

```
教学需求 → 课堂结构策划 → 多Agent场景生成 → PPT讲稿 → 语音旁白 → 视频渲染 → 课堂交付
```

该链路同时覆盖内容生成、语音合成、视频渲染、课堂交付、多主题系统、账号订阅与多语言 UI。

### 1.2 品牌标识

- **品牌名**: aristAI
- **Logo**: `public/logo-full.png`（横向）、`public/logo-mark.png`（方形标记）
- **品牌色**: 由 CSS 变量驱动，按 `data-theme` 属性切换（4 种主题）

### 1.3 核心技术亮点

| 技术亮点 | 说明 |
|---------|------|
| **Edge TTS 云端语音合成** | 基于微软 Edge TTS 云端引擎，CLI 驱动，支持三语神经网络语音合成 |
| **HyperFrames 文本主导视频** | 以文本驱动视频 composition，最终由 ffmpeg 组装成 MP4 |
| **多 Agents 协同教学** | 教师/助教/学生三类智能体角色协同，支持多轮讨论 |
| **三语言产品化** | `zh-CN`/`en-US`/`es-ES` 全链条语言支持 |
| **本地可控渲染管线** | 无外部 API 的语音和视频生成，数据安全可控 |

---

## 2. 系统架构图

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                    Next.js App Router                       │
├─────────────────────────────────────────────────────────────┤
│  ┌──────────┐  ┌───────────────┐  ┌──────────────────────┐ │
│  │  Pages   │  │   Components  │  │  Route Handlers (API)│ │
│  │  (SSR/   │  │   (Client)    │  │  (Server-side)       │ │
│  │  Client) │  │               │  │                      │ │
│  └──────────┘  └───────────────┘  └──────────────────────┘ │
├─────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────┐  ┌────────────────────────┐  │
│  │   Server Libraries       │  │  External Services     │  │
│  │   (src/lib/server/)      │  │                        │  │
│  │   - deepseek-client      │  │  - DeepSeek LLM API    │  │
│  │   - edge-tts            │  │  - Edge TTS (cloud)     │  │
│  │   - minimum-tts           │  │  - PostgreSQL 16      │  │
│  │   - local-ppt-video      │  │  - HyperFrames CLI     │  │
│  │   - ppt-llm-generator    │  │  - ffmpeg              │  │
│  │   - content-pipeline     │  │  - LibreOffice/Poppler │  │
│  │   - web-search           │  │                        │  │
│  │   - knowledge-hub        │  │                        │  │
│  │   - classroom-repo       │  │                        │  │
│  │   - auth/session         │  │                        │  │
│  └──────────────────────────┘  └────────────────────────┘  │
├─────────────────────────────────────────────────────────────┤
│  ┌───────────────────────────────────────────────────────┐  │
│  │               Client State Layer                      │  │
│  │   Zustand Stores: theme, classroom                    │  │
│  │   localStorage: generation session, snapshots, videos │  │
│  │   React Hooks: ASR, TTS, Audio Recorder, Overlay      │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 生成时序图

```
用户                Web App           Agent          Edge TTS       HyperFrames    ffmpeg
 │                    │                 │               │              │             │
 │──提交教学主题/PPT───→│                 │               │              │             │
 │                    │──构建场景/角色──→│               │              │             │
 │                    │←──结构化课堂──────│               │              │             │
 │                    │──合成每页旁白──────────────────→│              │             │
 │                    │←──────────────────音频资源──────│              │             │
 │                    │──渲染文本驱动 composition──────────────────→│             │
 │                    │                                              │──视频帧──→│
 │                    │←────────────────────────最终 MP4 ──────────────│             │
 │←──轮询进度/交付课堂──│                 │               │              │             │
```

### 2.3 核心产品流程

```
首页 (/) 
  ├── PPTX 预览页 (/pptx-preview)       ← 上传/生成 PPT 预览
  ├── 课堂生成预览 (/generation-preview) ← AI 生成流水线主控台
  ├── 课堂运行 (/classroom/[id])         ← 实时课堂交互 + 智能体回顾
  │   └── 智能体回顾 (/classroom/[id]/agents)
  ├── MentorPal 导师 (/mentor)           ← AI 辅导对话系统
  ├── 视频实验室 (/video-lab)            ← 独立视频生成实验
  ├── 认证页 (/auth)                     ← 登录/注册
  ├── 定价页 (/pricing)                  ← 订阅方案选择
  └── 设置页 (/settings)                 ← 主题外观切换
```

---

## 3. 目录结构详解

```
MyMAIC/
├── .env.example                     # 环境变量模板
├── next.config.ts                   # Next.js 配置
├── package.json                     # 依赖与脚本
├── tsconfig.json                    # TypeScript 配置
├── docker-compose.yml               # Docker 编排
├── Dockerfile                       # 容器构建
├── CLAUDE.md                        # Claude AI 协作指南
├── BRAND_GUIDELINES.md              # 品牌使用规范
├── DESIGN_AGENT_BEHAVIOR.md         # Agent 行为设计文档
├── public/
│   ├── logo-full.png                # 横向 Logo
│   ├── logo-mark.png                # 方形 Logo
│   └── images/readme/               # 文档截图
├── migrations/                      # 数据库迁移 SQL
├── minimum/                         # Minimum TTS 备用引擎
│   ├── cli.py
│   └── audiodit/
└── src/
    ├── app/                         # Next.js App Router 页面与 API
    │   ├── layout.tsx               # 根布局
    │   ├── page.tsx                 # 首页
    │   ├── globals.css              # 全局样式入口
    │   ├── home-blocks.tsx          # 首页主题化组件
    │   ├── auth/                    # 认证页面
    │   ├── classroom/[id]/          # 课堂运行与智能体回顾
    │   ├── generation-preview/      # 课堂生成预览
    │   ├── mentor/                  # MentorPal 导师
    │   ├── pptx-preview/            # PPTX 预览
    │   ├── pricing/                 # 定价/订阅
    │   ├── settings/                # 主题设置
    │   ├── styles/                  # 分层 CSS 模块
    │   ├── tutor/                   # 导师客户端组件
    │   ├── video-lab/               # 视频合成实验室
    │   └── api/                     # 路由处理器 (API)
    │       ├── agents/              # 智能体回复
    │       ├── auth/                # 认证
    │       ├── billing/             # 支付/订阅
    │       ├── classroom/[id]/      # 课堂数据
    │       ├── generate/            # AI 生成
    │       ├── generate-classroom/stream/  # 流式课堂生成
    │       ├── knowledge-base/      # 知识库 CRUD
    │       ├── parse-pdf/           # PDF 解析
    │       ├── transcription/       # 语音转文字
    │       ├── tts/                 # 文字转语音
    │       ├── tutor/               # 导师系统
    │       ├── video-generation/    # 视频生成
    │       ├── video-search/        # 视频检索
    │       └── web-search/          # 网页检索
    ├── components/                  # React 组件
    │   ├── classroom-shell*.tsx     # 课堂核心 (5个文件)
    │   ├── agent-*.tsx              # 智能体组件
    │   ├── co-writer-panel.tsx      # 协同写作
    │   ├── guided-learning-path.tsx # 学习路径
    │   ├── theme-*.tsx              # 主题相关
    │   └── ...                      # 其他组件
    └── lib/                         # 共享库
        ├── types.ts                 # 核心类型定义 (~630行)
        ├── storage.ts               # localStorage 持久化
        ├── agent-profiles.ts        # 智能体角色库
        ├── provider-settings.ts     # Provider 配置管理
        ├── brand.ts                 # 品牌常量
        ├── mock.ts                  # Mock 数据
        ├── prompt-mapping.ts        # Prompt 映射
        ├── hooks/                   # React Hooks
        │   ├── use-browser-asr.ts   # 浏览器语音识别
        │   ├── use-browser-tts.ts   # 浏览器语音合成
        │   ├── use-audio-recorder.ts# 音频录制
        │   ├── use-overlay-dialog.ts# 模态弹窗管理
        │   └── use-ui-preferences.ts# UI 偏好
        ├── store/                   # Zustand 状态管理
        │   ├── theme.ts             # 主题 store
        │   └── classroom.ts         # 课堂 store
        └── server/                  # 服务端库
            ├── api-utils.ts         # API 工具函数
            ├── deepseek-client.ts   # DeepSeek LLM 客户端
            ├── edge-tts.ts         # Edge TTS 云端引擎
            ├── minimum-tts.ts       # Minimum TTS 引擎
            ├── tts-providers.ts     # TTS Provider 抽象
            ├── local-ppt-video.ts   # 本地 PPT 视频生成
            ├── ppt-llm-generator.ts # LLM 驱动 PPT 生成
            ├── content-pipeline.ts  # 内容处理管线
            ├── web-search.ts        # Web 搜索
            ├── classroom-repo.ts    # 课堂数据仓储
            ├── db.ts                # PostgreSQL 连接池
            ├── tool-registry.ts     # 工具注册表
            ├── capability-registry.ts # 能力注册表
            ├── aggregation-engine.ts# 聚合引擎
            ├── video-ppt.ts         # 视频 PPT 处理
            ├── video-task-state.ts  # 视频任务状态
            ├── ppt-task-state.ts    # PPT 任务状态
            ├── auth/                # 认证模块
            │   └── session.ts       # Session 管理
            └── ...
```

---

## 4. 路由与页面体系

### 4.1 客户端页面路由

| 路由 | 文件 | 描述 | 渲染模式 |
|------|------|------|----------|
| `/` | `app/page.tsx` | 首页着陆页，含 Hero、场景展示、功能卡片 | Server + Client |
| `/auth` | `app/auth/page.tsx` | 登录/注册页，含 AuthForm 组件 | Client |
| `/classroom/[id]` | `app/classroom/[id]/page.tsx` | AI 课堂实时运行页 | Client |
| `/classroom/[id]/agents` | `app/classroom/[id]/agents/page.tsx` | 智能体活动回顾页 | Client |
| `/generation-preview` | `app/generation-preview/page.tsx` | 课堂生成流水线主控台 | Client |
| `/pptx-preview` | `app/pptx-preview/page.tsx` | PPTX 预览页 | Client |
| `/mentor` | `app/mentor/page.tsx` → TutorPageClient | MentoPal AI 辅导系统 | Client |
| `/tutor` | `app/tutor/page.tsx` | → 301 重定向到 `/mentor` | Server |
| `/settings` | `app/settings/page.tsx` | 主题设置页 | Client |
| `/video-lab` | `app/video-lab/page.tsx` | 视频合成实验室 | Client |
| `/pricing` | `app/pricing/page.tsx` | 定价/订阅页 | Server + Client |

### 4.2 API 路由体系

#### 认证模块 (`/api/auth/`)
| 端点 | 方法 | 功能 |
|------|------|------|
| `/api/auth/register` | POST | 用户注册 |
| `/api/auth/login` | POST | 用户登录 |
| `/api/auth/logout` | POST | 退出登录 |
| `/api/auth/session` | GET | 获取当前会话 |
| `/api/auth/validate` | POST | 验证会话 |
| `/api/auth/verify` | POST | 邮箱/手机验证 |

#### AI 生成模块 (`/api/generate/` 和 `/api/generate-classroom/`)
| 端点 | 方法 | 功能 |
|------|------|------|
| `/api/generate/interactive` | POST | 生成互动 HTML 场景 |
| `/api/generate/quiz` | POST | 生成测验题目 |
| `/api/generate/scene-content` | POST | 生成场景内容 |
| `/api/generate/scene-actions` | POST | 编排教学动作 |
| `/api/generate/pbl` | POST | 生成 PBL 项目内容 |
| `/api/generate-classroom/stream` | POST | SSE 流式生成完整课堂 |

#### 智能体模块 (`/api/agents/`)
| 端点 | 方法 | 功能 |
|------|------|------|
| `/api/agents/reply` | POST | 多角色代理生成回复 |
| `/api/agents/reply-trace` | POST | 带轨迹的代理回复 |

#### 视频生成模块 (`/api/video-generation/`)
| 端点 | 方法 | 功能 |
|------|------|------|
| `/api/video-generation/submit` | POST | 提交视频生成任务 |
| `/api/video-generation/task/[id]` | GET | 轮询视频任务状态 |
| `/api/video-generation/output/[id]` | GET | 获取生成视频文件 |
| `/api/video-generation/ppt/generate` | POST | 生成 PPT 任务 |
| `/api/video-generation/ppt/task/[id]` | GET | 轮询 PPT 任务状态 |
| `/api/video-generation/ppt/upload` | POST | 上传 PPT |
| `/api/video-generation/ppt/[id]` | GET | 获取 PPT 数据 |

#### 导师系统 (`/api/tutor/`)
| 端点 | 方法 | 功能 |
|------|------|------|
| `/api/tutor` | GET | 列出会话/获取能力列表 |
| `/api/tutor` | POST | 统一入口，分发 9 种 action |

#### 其他 API 端点
| 端点 | 方法 | 功能 |
|------|------|------|
| `/api/parse-pdf` | POST | 解析 PDF 文档 |
| `/api/web-search` | POST | 执行网络搜索 |
| `/api/video-search/internal` | POST | 内部视频库检索 |
| `/api/video-search/external` | POST | 外部视频检索 |
| `/api/video-search/bilibili` | POST | Bilibili 视频检索 |
| `/api/transcription` | POST | 语音转文字 (ASR) |
| `/api/tts` | POST | 文字转语音 (TTS) |
| `/api/knowledge-base` | GET/POST/DELETE | 知识库 CRUD |
| `/api/knowledge-base/search` | POST | 知识库搜索 |
| `/api/classroom/[id]` | GET | 获取课堂数据 (需登录) |
| `/api/classroom/[id]/export-pptx` | GET | 导出课堂 PPTX |
| `/api/billing/plans` | GET | 获取订阅方案 |
| `/api/billing/checkout` | POST | 创建支付订单 |
| `/api/billing/providers/alipay/webhook` | POST | 支付宝 Webhook |
| `/api/billing/providers/wechat/webhook` | POST | 微信支付 Webhook |
| `/api/health` | GET | 健康检查 |

---

## 5. 核心模块职责

### 5.1 课堂生成流水线 (`generation-preview`)

**模块定位**: AI 课堂生成的中央编排器，串联整个生成流程。

**处理步骤**（6个阶段）:
```
1. parse-pdf       → 解析源材料 (PDF)
2. web-search      → 网络搜索收集参考
3. agent-generation → 创建课堂角色 (Teacher/Assistant/Student)
4. outline          → 规划教学弧线
5. slide-content    → 生成场景内容
6. actions          → 编排教学动作
```

**关键流程**:
1. 从 localStorage 加载 `GenerationSession`
2. 顺序调用 API（PDF 解析 → Web 搜索 → 视频检索 → 场景生成 → 动作编排）
3. 提交视频生成任务 + 轮询
4. 调用 SSE 流式课堂生成
5. 完成后保存快照到 localStorage，跳转到课堂运行页

### 5.2 课堂运行系统 (`classroom/[id]`)

**模块定位**: AI 课堂的实时交互界面。

**核心组件 `ClassroomShell`** 提供：
- **场景播放**: 自动推进教学场景 (2800ms/beat)
- **多 Agent 互动**: 教师/助教/学生角色协作对话
- **语音交互**: 浏览器 ASR + Edge TTS 语音朗读
- **面板系统**: 问答面板、PBL 项目面板、聊天面板
- **PPT 预览**: Lightbox 幻灯片浏览 (2400ms 自动播放)
- **视频播放**: 生成教学视频的模态播放
- **支持模式**: 低刺激特殊教育模式 + 专注模式
- **拖拽面板**: 问答/对话面板自由拖动
- **协同写作**: 选中文本弹出 AI 辅助浮动面板

**状态管理** (60+ useState):
- 场景播放状态 (`activeSceneIndex`, `activeActionIndex`, `isScenePlaying`)
- 面板控制 (`isQuizPanelOpen`, `isPblPanelOpen`, `panelPosition`)
- 语音音频 (`asrProviderId`, `ttsProviderId`, `ttsRate`, `ttsVolume`)
- 支持/专注模式 (`supportMode`, `focusMode`)
- 对话会话 (`chatLines`, `composer`, `interactionSession`)

### 5.3 MentorPal 导师系统 (`/mentor`)

**模块定位**: AI 辅导对话系统，面向学生/教师。

**五大工作区**:
1. **Chat** — 对话问答
2. **Guided Learning** — 引导式学习路径
3. **Explore Knowledge** — 知识探索与深度研究
4. **Memory** — 记忆与复习
5. **Co-Writer** — AI 辅助写作

**支持的操作** (通过 `/api/tutor` 分发):
- `create-session` — 创建会话
- `send-message` — 发送消息获取 AI 回复
- `start-diagnosis` / `submit-diagnosis` — 弱点诊断
- `start-review-quiz` / `review-quiz-score` — 复习测验
- `generate-cowriter-draft` / `polish-cowriter-draft` — 伴写辅助
- `learning-insights` — 学习洞察分析

### 5.4 视频生成系统 (`video-lab` + `/api/video-generation/`)

**模块定位**: 本地可控的视频生成管线。

**技术链路**:
```
文本提示 → PPT 幻灯片稿 → Edge TTS 旁白 → HyperFrames composition → ffmpeg 合成 → MP4
```

**Provider 体系**:
- `local-ppt-slideshow` — 模式标识
- 活跃引擎: `local-workspace`, `deck-snapshot`, `local-compositor`, `edge-tts`, `hyperframes`
- 渲染引擎: `hyperframes`

### 5.5 语音系统 (ASR / TTS)

**ASR (语音识别)**:
- 浏览器端: `use-browser-asr` Hook (Web Speech API)
- 服务端: `/api/transcription` (多 Provider 支持，含 OpenAI Whisper)
- Provider ID: `mock` | `openai-whisper`

**TTS (语音合成)**:
- 浏览器端: `use-browser-tts` Hook (SpeechSynthesis API)
- 服务端: `/api/tts` (默认 `edge-tts`)
- Provider ID: `mock` | `edge-tts`
- 预设: `balanced`, `stable`, `fast`

### 5.6 知识库系统 (`/api/knowledge-base/`)

完整的 CRUD 操作: 创建知识库、添加/删除文档、搜索、列出所有知识库。

### 5.7 账号与支付系统

- **认证**: 基于 PostgreSQL 的 session+cookie 认证
- **支付**: 支付宝 + 微信支付，含 Webhook 处理
- **权限**: 教师/学生角色，付费教师专属功能

---

## 6. 关键类与函数说明

### 6.1 核心类型定义 (`src/lib/types.ts`)

| 类型 | 用途 | 关键字段 |
|------|------|----------|
| `CourseDraft` | 课程草稿 | `requirement`, `language`, `webSearch`, `includeVoice`, `agentConfig`, `pdfName`, `uploadedPpt` |
| `GeneratedScene` | 生成场景 | `id`, `title`, `summary`, `beats[]` |
| `GeneratedAgent` | 生成智能体 | `id`, `name`, `role`(teacher/assistant/student), `persona`, `accentColor` |
| `ClassroomPayload` | 完整课堂数据 | `id`, `draft`, `scenes[]`, `agents[]`, `sources[]`, `pptPreview`, `quizScenes[]`, `learningPath` |
| `ClassroomInteractionSession` | 课堂互动会话 | `transcript`, `turns[]`, `runs[]` |
| `AgentRun` | 智能体运行记录 | `agentId`, `events: AgentTraceEvent[]`, `status` |
| `AgentTraceEvent` | 追踪事件 | `type` (thinking/tool_use/tool_result/text/error), `content`, `timestamp` |
| `QuizQuestion` | 测验题目 | `type`(single-choice/multiple-choice/short-answer), `question`, `options`, `correctAnswer` |
| `LearningPath` | 学习路径 | `nodes: LearningPathNode[]` |
| `ProviderSettings` | 提供商配置 | ASR/TTS/Video 三部分 |
| `PptPreviewSnapshot` | PPT 预览 | `slides[]: { title, bullets[], narration }` |

### 6.2 DeepSeek LLM 客户端 (`src/lib/server/deepseek-client.ts`)

```
callDeepSeekChat(messages, options?)  → Promise<string>
callDeepSeekJson<T>(messages, options?) → Promise<T>
```

**特点**:
- 统一封装 DeepSeek API 调用
- 支持 JSON 模式 (response_format: json_object)
- 健壮的 JSON 解析：代码块提取、平衡括号切片、尾逗号清理
- 可配置超时 (默认 240s)
- 环境变量: `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL`

### 6.3 TTS Provider 抽象 (`src/lib/server/tts-providers.ts`)

```
synthesizeSpeech(params)         → TTSResult        # 文本转语音（异步）
synthesizeSpeechToFile(params)   → string           # 合成到文件
synthesizeSpeechBatchToFiles()   → string[]         # 批量合成
getTTSProviderCapabilities()     → Capabilities     # 获取能力
```

**Provider 决策逻辑**:
1. 默认使用 `edge-tts`（其他 provider 按配置切换）
2. 检查 Edge TTS 运行时就绪性 (edge-tts 命令可用)
3. 就绪则调用 `synthesizeEdgeSpeechToFile()`

### 6.4 Edge TTS 引擎 (`src/lib/server/edge-tts.ts`)

```
resolveEdgeTTSConfig(options?)           → EdgeTTSConfig
getEdgeTTSRuntimeCapabilities(options?)  → { enabled, commandExists, ... }
synthesizeEdgeSpeechToFile(params)       → Promise<void>
synthesizeEdgeSpeechBatchToFiles(params) → Promise<void>
```

**配置项**: `EDGE_TTS_VOICE_ZH`, `EDGE_TTS_VOICE_EN`, `EDGE_TTS_VOICE_ES`, `EDGE_TTS_TIMEOUT_MS`, `EDGE_TTS_COMMAND`

### 6.5 本地 PPT 视频生成 (`src/lib/server/local-ppt-video.ts`)

```
submitLocalPptSlideshowTask(body) → VideoGenerationTask
```

**核心流程**:
1. 解析 PPT 幻灯片数据
2. 为每页调用 Edge TTS 生成旁白音频
3. 生成 HyperFrames composition 文件
4. 调用 HyperFrames CLI 渲染
5. ffmpeg 拼接编码为 MP4

### 6.6 客户端存储 (`src/lib/storage.ts`)

| 函数 | 功能 | 存储位置 |
|------|------|----------|
| `saveGenerationSession` / `loadGenerationSession` | 生成会话持久化 | sessionStorage |
| `saveClassroomSnapshot` / `loadClassroomSnapshot` | 课堂快照 | localStorage |
| `saveRecentClassroom` / `loadRecentClassrooms` | 最近课堂列表 (≤8) | localStorage |
| `saveProviderSettings` / `loadProviderSettings` | 提供商设置 (含secrets分离) | localStorage |
| `loadRecentClassroomVideosCache` | Bilibili 视频缓存 (TTL 12h) | localStorage |
| `saveGeneratedClassroomVideo` | 生成视频记录 | localStorage |

### 6.7 API 工具函数 (`src/lib/server/api-utils.ts`)

| 函数 | 功能 |
|------|------|
| `createRequestId()` | 生成请求唯一 ID (`req_` + timestamp + random) |
| `getClientIp(request)` | 提取客户端 IP (优先 x-forwarded-for) |
| `checkRateLimit(options)` | 速率限制 (IP-based, 滑动窗口) |
| `jsonSuccess(data, meta?)` | 构建统一成功响应 |
| `jsonError(message, status, code?)` | 构建统一错误响应 |
| `parseJsonBody<T>(request)` | 安全解析请求 JSON Body |

### 6.8 智能体角色库 (`src/lib/agent-profiles.ts`)

**预定义智能体**:
| 名称 | 角色 | 颜色 | 说明 |
|------|------|------|------|
| AI Teacher | teacher | #4966ff | 主导教学 |
| AI Assistant | assistant | #ff9f44 | 辅助补充 |
| Curious Student | student | #18b89f | 提问互动 |
| Note Taker | student | #5f8bf3 | 笔记整理 |
| Critical Thinker | student | #d678d8 | 批判思考 |

**工具函数**: `resolveAgentsFromDraft(draft)` — 从草稿解析最终智能体列表，保证 teacher + student 角色覆盖（最多3个）

### 6.9 课堂 Trace 系统 (`src/lib/classroom-trace.ts`)

管理课堂交互会话 (ClassroomInteractionSession)，包含对话轮次 (turns) 和智能体运行记录 (runs/events)。

### 6.10 数据库层 (`src/lib/server/db.ts`)

```
getPool()         → Pool           # 获取 PostgreSQL 连接池 (全局单例)
query(text, params) → QueryResult  # 执行查询
withTransaction(cb) → T           # 事务包装器
isDatabaseConfigured() → boolean  # 检查连接状态
```

---

## 7. API 端点全览

### 7.1 外部 AI 服务调用映射

| 端点 | 外部服务 | 调用方式 |
|------|----------|----------|
| `/api/generate/quiz` | DeepSeek | `callDeepSeekJson` (JSON模式) |
| `/api/generate/interactive` | DeepSeek | `callDeepSeekJson` (JSON模式) |
| `/api/generate/scene-content` | DeepSeek | LLM 生成场景内容 |
| `/api/generate/scene-actions` | DeepSeek | LLM 生成教学动作 |
| `/api/generate/pbl` | DeepSeek | LLM 生成 PBL |
| `/api/agents/reply` | DeepSeek | `callDeepSeekJson` / `callDeepSeekChat` |
| `/api/agents/reply-trace` | DeepSeek | 带 Trace 的 Agent 回复 |
| `/api/tutor` (POST) | DeepSeek | 9 种 action 分发 |
| `/api/web-search` | 外部搜索引擎 | `performWebSearch()` |

### 7.2 本地服务调用映射

| 端点 | 本地服务 | 核心函数 |
|------|----------|----------|
| `/api/parse-pdf` | `content-pipeline.ts` | `parsePdfDocument()` |
| `/api/video-search/internal` | `content-pipeline.ts` | `searchInternalVideoChunks()` |
| `/api/video-generation/submit` | `local-ppt-video.ts` | `submitLocalPptSlideshowTask()` |
| `/api/tts` | `edge-tts.ts` / `tts-providers.ts` | Edge TTS 语音合成 |
| `/api/transcription` | `asr-providers.ts` | `transcribeAudio()` |
| `/api/classroom/[id]` | `classroom-repo.ts` | `getServerClassroom()` |
| `/api/knowledge-base/*` | `knowledge-hub.ts` | 知识库 CRUD |

### 7.3 速率限制一览

| 端点 | 限制 (次/分钟) |
|------|---------------|
| `/api/generate-classroom/stream` | 30 |
| `/api/video-generation/submit` | 15 |
| `/api/video-search/internal` | 30 |
| `/api/web-search` | 30 |
| `/api/transcription` | 20 |
| `/api/tts` | 40 |
| `/api/parse-pdf` | 40 |
| `/api/knowledge-base` (GET) | 60 |
| `/api/knowledge-base` (POST/DELETE) | 30 |

---

## 8. 数据流与状态管理

### 8.1 客户端状态架构

```
┌──────────────────────────────────────────┐
│              Zustand Stores              │
│  ┌──────────────┐  ┌──────────────────┐ │
│  │  themeStore  │  │  classroomStore  │ │
│  │  - themeId   │  │  - classroom     │ │
│  │  - setTheme  │  │  - setClassroom  │ │
│  └──────────────┘  └──────────────────┘ │
├──────────────────────────────────────────┤
│             localStorage                │
│  mymaic-theme           → 主题持久化     │
│  mymaic-classroom-{id}  → 课堂快照       │
│  mymaic-recent-classrooms → 最近课堂     │
│  mymaic-provider-settings → 提供商配置   │
│  mymaic-classroom-videos  → 视频缓存     │
├──────────────────────────────────────────┤
│            sessionStorage                │
│  mymaic-generation-session → 生成会话    │
├──────────────────────────────────────────┤
│          React Hooks                     │
│  useBrowserASR   → 浏览器语音识别        │
│  useBrowserTTS   → 浏览器语音合成        │
│  useAudioRecorder→ 音频录制              │
│  useOverlayDialog→ 模态焦点管理          │
│  useUiPreferences→ 语言偏好              │
└──────────────────────────────────────────┘
```

### 8.2 跨页面数据传递

```
页面 A                    传递媒介                    页面 B
─────────────────────────────────────────────────────────
PPTX 预览页 ──→ sessionStorage ('mymaic-generation-session') ──→ 生成预览页
生成预览页 ──→ localStorage ('mymaic-classroom-{id}')       ──→ 课堂运行页
生成预览页 ──→ Zustand ('useClassroomStore')                ──→ 课堂运行页
课堂运行页 ──→ URL params ('classroomId')                   ──→ 智能体回顾页
```

### 8.3 API 请求统一模式

所有 API 路由遵循统一规范：

1. **输入校验**: Zod schema (关键路由) 或手写类型校验
2. **请求标识**: `createRequestId()` 生成唯一 ID
3. **IP 追踪**: `getClientIp(request)` 提取客户端 IP
4. **速率限制**: `checkRateLimit({ reqId, ip, maxReqs, windowMs })`
5. **认证鉴权**: `getRequestSession()` 验证登录态 + 权限检查
6. **统一响应**: `jsonSuccess()` / `jsonError()`

---

## 9. 依赖关系详解

### 9.1 运行时依赖

| 依赖 | 版本 | 用途 |
|------|------|------|
| next | ^16 | App Router 框架 |
| react | ^19 | UI 渲染库 |
| zustand | ^5 | 客户端状态管理 |
| zod | ^4 | 输入校验 schema |
| pg | ^8 | PostgreSQL 数据库驱动 |
| pptxgenjs | ^4 | PPT 文件生成 |
| jszip | ^3 | ZIP 处理 (Office 文件) |
| bcryptjs | ^2 | 密码哈希 |
| framer-motion | ^12 | 动画库 |
| gsap | ^3 | 高级动画 |
| marked / react-markdown | ^12 / ^10 | Markdown 渲染 |
| lucide-react | ^0 | 图标库 |
| tailwindcss | ^4 | CSS 工具类 |

### 9.2 环境依赖

| 依赖 | 用途 | 可选 |
|------|------|------|
| Node.js 20+ | 运行时 | 否 |
| Python 3.10+ | Edge TTS / Minimum TTS | 是 |
| ffmpeg | 视频编码 | 是 |
| PostgreSQL 16 | 数据存储 | 否 |
| LibreOffice (soffice) | PPT 快照 | 是 |
| Poppler (pdftoppm) | PDF 转图片 | 是 |

### 9.3 关键环境变量

| 变量 | 类别 | 用途 |
|------|------|------|
| `DATABASE_URL` | Core | PostgreSQL 连接字符串 |
| `SESSION_SECRET` | Core | 会话加密密钥 |
| `DEEPSEEK_API_KEY` | AI | DeepSeek LLM API Key |
| `DEEPSEEK_BASE_URL` | AI | API 基础 URL (默认 api.deepseek.com/v1) |
| `DEEPSEEK_MODEL` | AI | 模型名 (默认 deepseek-chat) |
| `EDGE_TTS_VOICE_ZH` | TTS | 中文语音名称 |
| `EDGE_TTS_VOICE_EN` | TTS | 英文语音名称 |
| `EDGE_TTS_VOICE_ES` | TTS | 西语语音名称 |
| `EDGE_TTS_TIMEOUT_MS` | TTS | 合成超时毫秒 |
| `EDGE_TTS_COMMAND` | TTS | edge-tts CLI 路径 |
| `HYPERFRAMES_CMD` | Video | HyperFrames CLI 路径 |
| `FFMPEG_PATH` | Video | ffmpeg 可执行路径 |

---

## 10. 项目运行方式

### 10.1 环境要求

```bash
# 必需
Node.js 20+
npm 10+
PostgreSQL 16

# 可选 (用于 TTS 和视频生成)
Python 3.10+
ffmpeg
LibreOffice (soffice)
Poppler (pdftoppm)
```

### 10.2 快速启动

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量
cp .env.example .env.local
# 编辑 .env.local，至少设置 DATABASE_URL 和 DEEPSEEK_API_KEY

# 3. 数据库迁移
npm run db:migrate

# 4. 启动开发服务器
npm run dev
# → http://localhost:3002

# 5. 生产构建
npm run build
npm run start
```

### 10.3 Docker 部署

```bash
docker-compose up -d
```

### 10.4 数据库脚本

```bash
npm run db:migrate         # 运行数据库迁移
npm run db:bootstrap-local # Windows: 启动本地 PostgreSQL
npm run db:start-local     # Windows: 启动 PostgreSQL
npm run db:stop-local      # Windows: 停止 PostgreSQL
```

### 10.5 部署地址

- **生产环境**: `http://120.53.222.178:8302/`
- **本地开发**: `http://localhost:3002`

---

## 11. Flipbook 融合切入点分析

### 11.1 Flipbook.page 核心概念解析

| Flipbook 特性 | 描述 | 技术核心 |
|---------------|------|----------|
| **全图像浏览** | 每一"页"都是生成的图片，不含 HTML/代码 | AI 图像生成 (SDXL 等) |
| **无限探索** | 点击图像任意位置即生成新的子话题图像 | 图像分割 + 提示词工程 |
| **Agentic Web Search** | 结合 web 搜索和模型知识生成内容 | 多步 Agent 工作流 |
| **Live Video Stream** | 静态图像转为连续视频流 | 视频生成模型 + 帧间过渡 |
| **Just-in-time 生成** | 所有内容按需实时生成 | 低延迟推理管线 |
| **模态计算 (Modal)** | 在 Modal 云上运行推理 | Serverless GPU 计算 |

### 11.2 融合可行性评估

MyMAIC 与 Flipbook 在以下维度高度互补：

| 维度 | MyMAIC 现有能力 | Flipbook 能力 | 融合潜力 |
|------|----------------|--------------|----------|
| **内容生成方式** | 文本+结构为主导 | 图像为主导 | ⭐⭐⭐⭐⭐ 文本→图像桥接 |
| **交互模式** | 结构化课堂流程 | 自由探索 | ⭐⭐⭐⭐ 互补模式 |
| **AI 后端** | DeepSeek LLM | 图像模型 | ⭐⭐⭐⭐⭐ 多模型协同 |
| **视频能力** | HyperFrames 文本视频 | Live Video Stream | ⭐⭐⭐⭐ 视频合成增强 |
| **知识组织** | 知识库 + 课堂结构 | 图像知识地图 | ⭐⭐⭐⭐⭐ 视觉化知识 |
| **教育场景** | 课堂讲授 + 测验 | 视觉探索 | ⭐⭐⭐⭐⭐ 教育应用契合 |

### 11.3 融合切入点 — 6 大策略

#### 切入点 1: 「视觉化场景生成」— `/api/generate/visual-scene/` (★★★ 优先级最高)

**概念**: 在现有课堂场景生成 (scene-content) 基础上，增加图像生成维度。

**实现方案**:
- 新增 API 端点 `/api/generate/visual-scene/`，接收场景标题和文本内容
- 调用 SDXL/Flux 等图像模型生成教学插图
- 生成的图像注入到 `GeneratedScene` 中作为 `visualFrame` 字段
- 在 `ClassroomShellCenter` 中展示教学图像（替代或补充纯文本 PPT）

**改动范围**:
- `src/lib/types.ts`: `GeneratedScene` 增加 `visualFrame?: { url: string; prompt: string }`
- `src/app/api/generate/visual-scene/route.ts`: 新增，调用图像生成服务
- `src/components/classroom-shell-center.tsx`: 增加图像画布渲染区域
- `src/app/generation-preview/page.tsx`: 流水线增加"视觉化"阶段

#### 切入点 2: 「无限探索模式」— `/explore` + `useInfiniteExplorer` (★★★ 优先级最高)

**概念**: 在课堂上增加"自由探索"维度，允许学习者点击任意知识点进行深度展开。

**实现方案**:
- 新增页面路由 `/explore` — 类似 Flipbook 的无限探索界面
- React Hook `useInfiniteExplorer` 管理探索树结构
- 点击课堂知识卡片 → 生成该知识的深度图像 → 点击图像区域 → 继续深入
- 与现有 `GuidedLearningPath` 互补（结构化路径 vs 自由探索）

**改动范围**:
- `src/app/explore/page.tsx`: 新增探索页面
- `src/lib/hooks/use-infinite-explorer.ts`: 新增 Hook，管理探索节点树
- `src/app/api/explore/generate/route.ts`: 新增 API，生成探索节点
- `src/lib/types.ts`: 新增 `ExploreNode`, `ExploreTree` 类型

#### 切入点 3: 「智能体视觉可视化」— Agent Avatar + Visual Trace (★★★ 优先级高)

**概念**: 将智能体的运行轨迹和互动进行视觉化呈现。

**实现方案**:
- 为每个 `GeneratedAgent` 生成视觉化身（头像插图）
- Agent 对话气泡内嵌入生成的插图
- 智能体思考过程 (`AgentTraceEvent.thinking`) 可视化
- 课堂场景中的"教师板书"以图像方式呈现

**改动范围**:
- `src/lib/agent-profiles.ts`: 增加 `visualPrompt` 字段
- `src/app/api/generate/agent-visual/route.ts`: 新增，生成 Agent 视觉资产
- `src/components/agent-activity-card.tsx`: 增加图像展示区
- `src/components/agent-trace-panel.tsx`: 增加思维可视化

#### 切入点 4: 「Live Stream 课堂增强」— 视频流模式 (★★★ 优先级高)

**概念**: 在视频生成基础上增加图像平滑过渡动画。

**实现方案**:
- 在现有 HyperFrames 管线上增加图像过渡层
- 利用 Flipbook 的 "Live Video Stream" 概念，在场景切换时创建平滑动画过渡
- 新增 `classroomShell` 中的"视频流模式"切换开关

**改动范围**:
- `src/lib/server/local-ppt-video.ts`: 增加帧间过渡处理
- `src/components/classroom-shell-controls.tsx`: 增加视频流/静态模式切换
- `src/lib/types.ts`: 新增 `StreamMode` 和 `TransitionConfig`

#### 切入点 5: 「知识地图视觉化」— Visual Knowledge Map (★★★ 优先级中)

**概念**: 将课堂的知识结构以视觉图方式呈现。

**实现方案**:
- 从课堂的 `LearningPath` 中提取知识节点关系
- 调用图像模型生成视觉知识地图
- 在地图上可点击节点跳转到对应场景
- 作为课堂的"总览"入口

**改动范围**:
- `src/components/visual-knowledge-map.tsx`: 新增组件
- `src/app/api/generate/knowledge-map/route.ts`: 新增 API
- `src/app/classroom/[id]/page.tsx`: 集成知识地图入口

#### 切入点 6: 「Prompt-to-Image 课堂生成入口」— Natural Language Image Input (★★★ 优先级中)

**概念**: 允许教师通过自然语言描述生成教学图像。

**实现方案**:
- 在 `CourseDraft` 中增加 `imagePrompt` 字段
- 课堂生成流水线增加"图像生成"阶段
- 教师可使用自然语言描述需要图像的内容

**改动范围**:
- `src/lib/types.ts`: `CourseDraft` 增加 `imagePrompt` 和 `imageStyle`
- `src/app/generation-preview/page.tsx`: 流水线增加图像生成阶段
- `src/app/page.tsx`: 首页增加图像 Prompt 输入区

### 11.4 推荐实施路线

```
阶段 1 (MVP, 2-3周):
  ├── 切入点 1: 视觉化场景生成 (核心价值)
  └── 切入点 2: 无限探索模式 (差异化体验)

阶段 2 (增强, 2-3周):
  ├── 切入点 3: 智能体视觉可视化 (交互增强)
  └── 切入点 5: 知识地图视觉化 (导航增强)

阶段 3 (进阶, 3-4周):
  ├── 切入点 4: Live Stream 课堂增强 (视频升级)
  └── 切入点 6: Prompt-to-Image 入口 (教师赋能)
```

### 11.5 技术依赖建议

为支持 Flipbook 融合，建议引入以下新增依赖：

| 类别 | 建议方案 | 说明 |
|------|----------|------|
| **图像生成** | SDXL via Replicate/Fal.ai API, 或自建 Modal 推理 | 生成教学插图、知识地图 |
| **图像分割** | SAM (Segment Anything) 或 OWL-ViT | 支持"点击图像区域"交互 |
| **帧间过渡** | ffmpeg minterpolate / FILM (Google) | Live Stream 平滑过渡 |
| **图像缓存** | Vercel Blob / S3 / 本地文件系统 | 生成图像持久化 |
| **探索状态** | IndexedDB 或扩展 localStorage | 探索树持久化 |

### 11.6 风险与注意事项

- **GPU 资源**: 图像生成需要 GPU 推理，需评估 Modal/云资源成本
- **响应延迟**: Just-in-time 图像生成可能增加 3-10s 延迟，需设计加载骨架屏
- **内容安全**: 需对图像生成 Prompt 做安全过滤，防止生成不当内容
- **缓存策略**: 相似知识的图像应复用，避免重复生成

---

## 附录 A: 补充说明文件

| 文件 | 内容 |
|------|------|
| `CLAUDE.md` | Claude AI 辅助开发协作指南 |
| `DESIGN_AGENT_BEHAVIOR.md` | Agent 行为设计详细文档 |
| `BRAND_GUIDELINES.md` | aristAI 品牌使用规范 |
| `README.md` / `README.en.md` / `README.es.md` | 三语言项目说明 |

## 附录 B: 关键文件快速索引

| 类别 | 文件 | 说明 |
|------|------|------|
| 配置 | `next.config.ts` | Next.js 项目配置 |
| 配置 | `package.json` | 依赖与 NPM 脚本 |
| 配置 | `.env.example` | 环境变量模板 |
| 类型 | `src/lib/types.ts` | 全局类型定义 (~630行) |
| 存储 | `src/lib/storage.ts` | 客户端数据持久化 |
| AI 客户端 | `src/lib/server/deepseek-client.ts` | DeepSeek API 封装 |
| TTS 引擎 | `src/lib/server/edge-tts.ts` | Edge TTS 引擎 |
| TTS 抽象 | `src/lib/server/tts-providers.ts` | TTS Provider 统一入口 |
| 视频生成 | `src/lib/server/local-ppt-video.ts` | 本地 PPT 视频管线 |
| 数据库 | `src/lib/server/db.ts` | PostgreSQL 连接池 |
| API 工具 | `src/lib/server/api-utils.ts` | 统一 API 工具函数 |
| 课堂组件 | `src/components/classroom-shell.tsx` | 课堂核心容器 |
| 课堂中心 | `src/components/classroom-shell-center.tsx` | 课堂画布区 |
| 生成页 | `src/app/generation-preview/page.tsx` | 生成流水线主控台 |
| 课堂页 | `src/app/classroom/[id]/page.tsx` | 课堂运行页 |
| 导师页 | `src/app/tutor/TutorPageClient.tsx` | MentorPal 系统 |
| 主题 | `src/lib/store/theme.ts` | 主题 Zustand Store |
| 智能体 | `src/lib/agent-profiles.ts` | 智能体角色库 |

---

> **文档完成日期**: 2026-04-29  
> **分析范围**: 全项目源码 (38 API 端点, ~30 组件, ~25 服务端模块)  
> **外部参考**: `https://flipbook.page/` — AI 原生无限视觉浏览器