# DeepTutor × MyMAIC 融合设计方案

> **版本**: v1.1  
> **日期**: 2026-04-18  
> **状态**: Phase 0-3 骨架已落地，当前处于产品接线与体验收口阶段  
> **策略**: 渐进增强骨架 + 双引擎架构愿景

---

## 1. 执行摘要

本方案融合两种设计路径的优点：

- **渐进增强路径**：分阶段实施，每阶段独立交付价值，风险可控。
- **架构融合路径**：以"生成引擎 + 辅导引擎"双引擎为最终架构愿景，确保长期天花板。

**核心洞察**：MyMAIC 当前是"课前内容生产工具"，融合 DeepTutor 思想后，将演进为"课前生成 → 课中互动 → 课后辅导"的**全链路智能教学平台**。但实施上不走大重构路线，而是通过四阶段渐进增强，自然生长出第二引擎。

### 1.1 当前实现对齐结论

以下内容用于消除设计计划与仓库实际状态之间的偏差。

| 模块 | 设计预期 | 当前实现状态 |
|------|----------|--------------|
| Tool Registry / Capability Registry | Phase 0 启动后建设 | 已落地在 `src/lib/server/tool-registry.ts` 与 `src/lib/server/capability-registry.ts` |
| Memory Layer | Phase 1 启动后建设 | 已落地基础骨架：`learner-profile`、`agent-memory`、`session-store`、`profile-indexer` |
| Knowledge Hub | Phase 2 启动后建设 | 已落地索引与 CRUD API；当前由 `knowledge-base` API 显式入库，`parse-pdf` 仍保持 parse-only |
| Classroom Trace Runtime | 作为后续融合基础设施 | 已落地并接入课堂回复链路，UI 可查看 agent trace |
| TutorBot | Phase 3 引入 | 已有独立页面、API 与运行时；当前重点是会话衔接与交互收口，而非新增能力 |
| Settings 对画像/知识库管理 | 文档曾按理想态描述 | 当前设置页仅覆盖主题外观，画像/知识库管理尚未以独立 UI 暴露 |

**结论**：当前项目并非“待 Phase 0 启动”，而是“核心骨架已在仓库中实现，部分用户可见接线和文档叙述仍未完全同步”。

---

## 2. 融合架构总览

```
┌─────────────────────────────────────────────────────────────────────┐
│                         MyMAIC 融合架构 v2.0                         │
├─────────────────────────────┬───────────────────────────────────────┤
│      生成引擎 (现有)         │         辅导引擎 (渐进构建)            │
│  ┌───────────────────────┐  │  ┌─────────────────────────────────┐  │
│  │  Classroom Generator  │  │  │      TutorBot Workspace          │  │
│  │  - scene-content      │  │  │  - 课后答疑 / 复习测验            │  │
│  │  - quiz / pbl /       │  │  │  - 深度研究 / 薄弱点诊断          │  │
│  │    interactive        │  │  │  - 个性化学习路径推荐             │  │
│  └──────────┬────────────┘  │  └────────────┬────────────────────┘  │
│             │               │               │                       │
│  ┌──────────▼────────────┐  │  ┌────────────▼────────────────────┐  │
│  │   Video Pipeline      │  │  │      Memory Layer                │  │
│  │  (PPT → TTS → MP4)    │  │  │  - Learner Profile (跨课堂画像)   │  │
│  └───────────────────────┘  │  │  - Agent Memory (角色记忆)        │  │
│                             │  │  - Session History (对话历史)     │  │
├─────────────────────────────┴───────────────────────────────────────┤
│                         共享基础设施层                                │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────┐  ┌──────────┐  │
│  │ Tool Registry│  │ Knowledge Hub │  │  Co-Writer  │  │  RAG     │  │
│  │ (工具注册表)  │  │  (知识库)      │  │ (协作编辑)   │  │ (检索)   │  │
│  └─────────────┘  └──────────────┘  └─────────────┘  └──────────┘  │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.1 设计原则

1. ** backward-compatible**：每一阶段都不破坏现有功能。
2. **YAGNI**：当前未触发的能力不提前建设。
3. **local-first**：优先适配 MyMAIC 现有的本地部署模式，不引入重型云服务依赖。
4. **data gravity**：数据向共享层沉淀（Tool Registry、Knowledge Hub、Memory Layer），避免生成引擎与辅导引擎数据孤岛。

---

## 3. 四阶段落地路线图

### Phase 0：基础加固（Week 1-2）
**目标**：建立 Tool Registry 与 Capability 解耦基座，为后续所有能力提供插槽。

#### 改动清单

| 动作 | 文件/模块 | 说明 |
|------|-----------|------|
| 新建 | `src/lib/server/tool-registry.ts` | 统一工具注册表，定义 Tool 接口：`{ id, name, execute(input), schema }` |
| 新建 | `src/lib/server/tools/` | 目录，内含 `web-search.ts`、`video-search.ts`、`pdf-parse.ts`、`tts.ts`、`asr.ts` |
| 重构 | `src/lib/server/content-pipeline.ts` | 从硬编码调用改为通过 `tool-registry` 调度工具 |
| 重构 | `src/app/api/generate/*/route.ts` | 各生成路由统一使用 Capability 模式：先选工具 → 再执行生成 |
| 新建 | `src/lib/server/capability-registry.ts` | Capability 注册表：`scene-generation`、`quiz-generation`、`pbl-generation`、`deep-research` |

#### Tool 接口草案

```typescript
// src/lib/server/tool-registry.ts
export interface Tool<TInput = unknown, TOutput = unknown> {
  id: string;
  name: string;
  description: string;
  inputSchema: z.ZodSchema<TInput>;
  execute: (input: TInput, context: ToolContext) => Promise<TOutput>;
}

export interface ToolContext {
  classroomId?: string;
  knowledgeBaseId?: string;
  learnerId?: string; // Phase 1 启用
}
```

#### 验收标准
- [ ] `web-search`、`video-search`、`pdf-parse`、`tts` 均以 Tool 形式注册
- [ ] `generate/scene-content` 路由通过 Capability 调用 Tool，而非直接调用函数
- [ ] 新增一个 Tool 时，所有 Capability 无需修改代码即可使用（通过注册表发现）
- [ ] 现有端到端流程（首页 → 生成 → 视频）功能无损

---

### Phase 1：记忆层（Week 3-4）
**目标**：让 Agent 拥有"长期记忆"，跨课堂识别学习者，实现个性化回复。

#### 改动清单

| 动作 | 文件/模块 | 说明 |
|------|-----------|------|
| 新建 | `src/lib/server/memory/learner-profile.ts` | LearnerProfile 数据模型与 CRUD |
| 新建 | `src/lib/server/memory/agent-memory.ts` | Agent 级别的记忆：对该学习者的印象、常用解释方式 |
| 新建 | `src/lib/server/memory/session-store.ts` | 会话历史持久化（当前仅内存，本阶段改为文件/轻量存储） |
| 重构 | `src/lib/server/classroom-trace-runtime.ts` | 执行前注入 `learnerProfile` 和 `agentMemory` 到 prompt |
| 重构 | `src/lib/agent-profiles.ts` | 增加 `skills: ToolId[]` 字段，支持 Agent 动态加载工具 |
| 新建 | `src/lib/server/memory/profile-indexer.ts` | 基于关键词/标签的轻量索引（无需向量库，JSON 文件即可） |

#### LearnerProfile 数据模型

```typescript
// src/lib/server/memory/learner-profile.ts
export interface LearnerProfile {
  id: string;                    // 浏览器指纹或匿名 ID
  createdAt: number;
  updatedAt: number;
  // 学习画像
  masteredConcepts: string[];    // 已掌握概念标签
  weakConcepts: string[];        // 薄弱概念标签
  preferredStyle: 'step-by-step' | 'overview-first' | 'analogy-driven' | 'practice-heavy';
  avgSessionDurationMin: number;
  totalClassroomsCompleted: number;
  // 跨课堂记忆摘要（由 LLM 周期性生成）
  memorySummary: string;
}
```

#### AgentMemory 数据模型

```typescript
// src/lib/server/memory/agent-memory.ts
export interface AgentMemory {
  learnerId: string;
  agentId: string;
  // 该 agent 对此学习者的观察
  observations: {
    timestamp: number;
    category: 'strength' | 'weakness' | 'preference' | 'milestone';
    content: string;
  }[];
  // 动态 prompt 注入片段
  personalizationSnippet: string;
}
```

#### 验收标准
- [ ] 同一学习者在不同 classroom 中，teacher agent 能识别其薄弱概念并针对性讲解
- [ ] `classroom-trace-runtime.ts` 的 prompt 中包含 `memorySummary` 和 `personalizationSnippet`
- [ ] 学习者画像已具备服务端存储骨架；当前未在 Settings 页面暴露编辑 UI
- [ ] 数据存储在本地文件系统（`./data/profiles/`），适配 local-first 部署

---

### Phase 2：知识层（Week 5-6）
**目标**：上传的 PDF/PPT 不再是一次性消耗品，而是成为可检索、可引用的知识库。

#### 改动清单

| 动作 | 文件/模块 | 说明 |
|------|-----------|------|
| 新建 | `src/lib/server/knowledge-hub/` | 知识库核心模块 |
| 新建 | `src/lib/server/knowledge-hub/chunker.ts` | 文档分块策略（按段落/标题层级） |
| 新建 | `src/lib/server/knowledge-hub/indexer.ts` | 轻量索引：关键词倒排 + 句子嵌入（使用现有 Embedding Provider） |
| 新建 | `src/lib/server/knowledge-hub/retriever.ts` | 检索接口：混合检索（关键词 + 语义相似度） |
| 新建 | `src/app/api/knowledge-base/route.ts` | CRUD API：创建/列出/删除知识库，上传文档 |
| 重构 | `src/app/api/parse-pdf/route.ts` | 当前保持 parse-only；知识入库通过 `src/app/api/knowledge-base/route.ts` 显式完成 |
| 重构 | `src/lib/server/classroom-trace-runtime.ts` | 增加 `search_knowledge_base` 工具调用 |
| 重构 | `src/lib/server/tool-registry.ts` | 注册 `knowledge-retrieval` 工具 |

#### 索引策略（轻量 local-first）

```typescript
// src/lib/server/knowledge-hub/indexer.ts
// 不引入 Chroma/pgvector，使用文件系统 + 内存缓存

interface KnowledgeIndex {
  baseId: string;
  documents: Array<{
    docId: string;
    fileName: string;
    chunks: Array<{
      chunkId: string;
      text: string;
      keywords: string[];      // 简单 TF-IDF 提取
      embedding?: number[];    // 可选，若配置 embedding provider
    }>;
  }>;
  invertedIndex: Record<string, string[]>; // keyword -> chunkIds
}
```

**说明**：
- 默认使用**关键词倒排索引**（零额外依赖）
- 若用户配置了 Embedding Provider，则启用**语义检索层**，做混合排序
- 索引文件存储在 `./data/knowledge_bases/{baseId}/index.json`

#### 验收标准
- [ ] 上传 PDF/PPT 后，可通过 Knowledge Base API 查看分块结果；管理页 UI 尚未单独暴露
- [ ] 在 classroom 聊天中提问，agent 能引用上传文档中的原文回答
- [ ] 引用格式：`[来源: 文件名, 第 X 段] ...回答内容...`
- [ ] 支持多文档知识库（一个 classroom 可挂载多个文档）

---

### Phase 3：辅导层（Week 7-9）
**目标**：引入 TutorBot 工作区，形成"生成引擎 + 辅导引擎"双引擎。

#### 改动清单

| 动作 | 文件/模块 | 说明 |
|------|-----------|------|
| 新建 | `src/app/tutor/` | TutorBot 工作区前端页面 |
| 新建 | `src/app/api/tutor/` | TutorBot API 路由组 |
| 新建 | `src/lib/server/tutor/tutor-bot.ts` | TutorBot 运行时：独立会话、独立记忆 |
| 新建 | `src/lib/server/tutor/tutor-capabilities.ts` | TutorBot 专属 Capability：课后答疑、薄弱点诊断、复习测验 |
| 重构 | `src/lib/server/memory/learner-profile.ts` | 增加 `tutorSessions` 记录，关联课堂与辅导会话 |
| 新建 | `src/lib/server/tutor/weakness-diagnoser.ts` | 薄弱点诊断：基于 learner profile + 课堂 quiz 结果 |
| 新建 | `src/lib/server/tutor/review-quiz-generator.ts` | 复习测验生成：针对薄弱概念的间隔重复题目 |

#### TutorBot 与 Classroom 的关系

```
Classroom (生成引擎)        TutorBot (辅导引擎)
    │                              │
    │  1. 课堂结束，产出           │
    │     - quiz results           │
    │     - learner interactions   │
    └──────────► ┌─────────────┐   │
                 │  Memory     │───┘
                 │  Layer      │
                 └─────────────┘
                        │
                        ▼
              ┌─────────────────┐
              │ LearnerProfile  │
              │ 更新薄弱/掌握点   │
              └────────┬────────┘
                       │
         ┌─────────────┼─────────────┐
         ▼             ▼             ▼
   薄弱点诊断      复习测验生成      深度研究
   (TutorBot)     (TutorBot)      (TutorBot)
```

#### TutorBot 运行时特点

- **独立会话**：与 classroom trace 分离，支持长期持续对话（如数天后的复习）
- **工具权限更广**：可使用 `deep-research`、`web-search`、`knowledge-retrieval`、`generate-quiz`
- **记忆更深**：不仅记住课堂内容，还记住每次辅导的问答历史

#### 验收标准
- [ ] 课堂页提供显式进入 TutorBot 的入口，并带上课堂上下文
- [ ] TutorBot 能针对该课堂的 quiz 错题进行诊断和再讲解
- [ ] 用户可在 TutorBot 中追问与课堂相关的深度问题，获得带引用的回答
- [ ] TutorBot 会话持久化，关闭浏览器后重新打开可继续

---

### Phase 4：体验层（Week 10-12）
**目标**：打磨学习体验，引入 Guided Learning 路径、Co-Writer、可视化。

#### 改动清单

| 动作 | 文件/模块 | 说明 |
|------|-----------|------|
| 新建 | `src/components/guided-learning-path.tsx` | 学习路径可视化组件（节点图/进度条） |
| 重构 | `src/app/classroom/[id]/page.tsx` | 集成路径视图，scene 作为路径节点 |
| 新建 | `src/components/co-writer-panel.tsx` | 浮动 Co-Writer 面板：选中即改 |
| 重构 | `src/lib/server/content-pipeline.ts` | Co-Writer 编辑结果回流到 content 和 PPT 生成 |
| 新建 | `src/lib/server/visualize/chart-generator.ts` | 基于 scene content 自动提取数据生成 Chart.js 配置 |
| 重构 | `src/lib/server/local-ppt-video.ts` | 视频流水线支持插入动态图表片段（SVG → 视频帧） |
| 新建 | `src/lib/server/tutor/deep-research-capability.ts` | 深度研究 Capability：主题分解 → 并行检索 → 合成报告 |

#### Guided Learning 路径设计

```typescript
// src/lib/types.ts (扩展)
export interface LearningPath {
  classroomId: string;
  nodes: Array<{
    nodeId: string;
    sceneId?: string;
    type: 'content' | 'checkpoint' | 'quiz' | 'branch';
    title: string;
    status: 'locked' | 'available' | 'completed';
    // checkpoint
    checkQuestion?: string;
    // branch
    branches?: Array<{ condition: string; targetNodeId: string }>;
  }>;
}
```

**交互流程**：
1. 学习者进入 classroom，看到顶部路径进度条
2. 完成一个 scene 后，若该 scene 标记为 `checkpoint`，AI 提问确认理解
3. 根据回答质量，自动解锁下一节点或推荐复习分支

#### Co-Writer 交互设计

- **触发方式**：在 classroom 页面中，鼠标选中任意文本 → 弹出浮动工具条
- **功能**：改写（Simplify / Expand / Translate）、生成图表（Visualize）、搜索补充（Research）
- **回流**：编辑确认后，更新 `scene.content`，并标记 `isUserEdited: true`

#### 验收标准
- [ ] Classroom 页面顶部展示学习路径进度条
- [ ] Checkpoint 节点拦截流程，AI 确认理解后才可继续
- [ ] Co-Writer 浮动面板可对任意文本进行改写/翻译/可视化
- [ ] 用户编辑后的内容自动同步到 PPT 和视频脚本
- [ ] Deep Research 生成带引用来源的研究报告，可一键转为 classroom scene

---

## 4. 关键模块设计详述

### 4.1 Tool Registry（工具注册表）

这是整个融合架构的**脊柱**。所有能力（生成、辅导、Co-Writer）都通过它调用底层工具。

```
ToolRegistry
├── web-search        → 现有 web-search.ts 包装
├── video-search      → 现有 bilibili/external/internal 包装
├── pdf-parse         → 现有 parse-pdf 包装
├── knowledge-search  → Phase 2 新增
├── tts               → 现有 tts-providers.ts 包装
├── asr               → 现有 asr-providers.ts 包装
├── generate-chart    → Phase 4 新增
└── deep-research     → Phase 4 新增
```

**注册方式**：

```typescript
// src/lib/server/tool-registry.ts
import { webSearchTool } from './tools/web-search';
import { knowledgeSearchTool } from './tools/knowledge-search';

const registry = new Map<string, Tool>();

export function registerTool(tool: Tool) {
  registry.set(tool.id, tool);
}

export function getTool(id: string): Tool | undefined {
  return registry.get(id);
}

export function listTools(): Tool[] {
  return Array.from(registry.values());
}

// 初始化
registerTool(webSearchTool);
registerTool(knowledgeSearchTool);
// ... etc
```

### 4.2 Memory Layer（记忆层）

三层记忆模型：

| 层级 | 作用域 | 存储 | 内容 |
|------|--------|------|------|
| **Session Memory** | 单次课堂/辅导 | 内存 + 文件 | 最近 N 轮对话 |
| **Agent Memory** | Agent × 学习者 | JSON 文件 | 该 Agent 对此学习者的观察与个性化片段 |
| **Learner Profile** | 学习者全局 | JSON 文件 | 跨所有课堂的掌握度、偏好、薄弱点 |

**记忆更新策略**：
- 每次课堂/辅导结束时，触发 `MemoryConsolidation` 任务
- 使用轻量 LLM 调用（如 `gpt-4o-mini`）将 Session Memory 压缩为 Agent Memory 的新观察
- 每周/每 N 次会话后，将 Agent Memory 汇总更新到 Learner Profile

### 4.3 Knowledge Hub（知识库）

```
Knowledge Hub
├── 存储层: ./data/knowledge_bases/{baseId}/
│   ├── raw/          原始文件
│   ├── chunks/       分块文本
│   └── index.json    倒排索引 + 可选嵌入向量
│
├── 检索层
│   ├── KeywordRetriever   (TF-IDF / 简单词频)
│   ├── SemanticRetriever  (需配置 Embedding Provider)
│   └── HybridRetriever    (加权融合以上两者)
│
└── 集成层
    └── 作为 Tool 注册到 ToolRegistry
```

**local-first 约束下的设计**：
- 默认仅启用 KeywordRetriever（零依赖、零配置）
- 当 `.env` 中配置了 `EMBEDDING_BINDING` 时，自动启用 SemanticRetriever
- 索引更新为同步阻塞（文件小）或后台任务（文件大）

### 4.4 TutorBot 运行时

TutorBot 是 Phase 3 引入的**第二引擎**，与 Classroom 共享 Memory Layer 和 Knowledge Hub，但拥有独立的会话管理和 Capability 集。

```typescript
// src/lib/server/tutor/tutor-bot.ts
export interface TutorBotSession {
  sessionId: string;
  learnerId: string;
  linkedClassroomId?: string;  // 可选关联的课堂
  createdAt: number;
  messages: TutorMessage[];
  activeCapabilities: CapabilityId[];  // 根据 learner profile 动态启用
}

// TutorBot 特有的 Capability
const TUTOR_CAPABILITIES = [
  'post-class-qna',       // 课后答疑
  'weakness-diagnosis',   // 薄弱点诊断
  'review-quiz',          // 复习测验
  'deep-research',        // 深度研究（Phase 4）
  'guided-practice',      // 引导练习（Phase 4）
] as const;
```

---

## 5. 数据流与状态管理

### 5.1 课堂生成流（更新后）

```
用户输入 → page.tsx
    │
    ▼
generate-classroom/stream (Capability)
    │
    ├──► scene-content (Capability)
    │       └──► tool-registry.execute('web-search') ? 可选
    │       └──► tool-registry.execute('knowledge-search') ? 若挂载了知识库
    │
    ├──► quiz (Capability)
    │       └──► 同上
    │
    └──► 注入 learner-profile 到 prompt
            └──► 个性化内容生成
```

### 5.2 课堂互动流（更新后）

```
用户消息 → /api/agents/reply
    │
    ▼
classroom-trace-runtime.ts
    │
    ├──► 读取 learner-profile → 注入 prompt
    ├──► 读取 agent-memory → 注入 prompt
    ├──► 执行 planner → 可能调用 tool-registry('knowledge-search')
    └──► 执行 responder → 返回个性化回复
```

### 5.3 TutorBot 辅导流（Phase 3 新增）

```
课堂结束 / 用户主动切换 → 进入 TutorBot 页面
    │
    ▼
tutor-bot.ts
    │
    ├──► 分析 classroom quiz 结果 → 更新 learner-profile.weakConcepts
    ├──► 学习者在 TutorBot 页面继续已有会话或创建新会话 → 选择 capability
    │       ├──► post-class-qna → 调用 knowledge-search + web-search
    │       ├──► weakness-diagnosis → 基于 profile 生成诊断对话
    │       └──► review-quiz → 调用 generate-quiz capability
    └──► 所有交互更新 tutor-session 和 agent-memory
```

---

## 6. 文件系统与部署适配

### 6.1 新增数据目录结构

```
D:\Test\MyMAIC\
├── data/                          # 新增：持久化数据目录
│   ├── user/                      # 现有设置、会话（从 .tmp 迁移）
│   ├── profiles/                  # Phase 1: 学习者画像
│   │   └── {learnerId}.json
│   ├── agent-memories/            # Phase 1: Agent 记忆
│   │   └── {learnerId}-{agentId}.json
│   └── knowledge_bases/           # Phase 2: 知识库
│       └── {baseId}/
│           ├── raw/
│           ├── chunks/
│           └── index.json
├── .tmp/                          # 保留：临时渲染文件
├── src/
│   └── lib/server/
│       ├── tool-registry.ts       # Phase 0
│       ├── capability-registry.ts # Phase 0
│       ├── tools/                 # Phase 0
│       ├── memory/                # Phase 1
│       ├── knowledge-hub/         # Phase 2
│       └── tutor/                 # Phase 3
```

### 6.2 环境变量新增

```bash
# Phase 0 (现有变量复用)
# 无需新增

# Phase 1
MEMORY_STORAGE_PATH=./data/profiles       # 学习者画像存储路径
MEMORY_CONSOLIDATION_MODEL=gpt-4o-mini    # 记忆汇总所用模型

# Phase 2
KNOWLEDGE_BASE_PATH=./data/knowledge_bases # 知识库存储路径
KNOWLEDGE_ENABLE_SEMANTIC=true            # 是否启用语义检索（需 embedding provider）

# Phase 3
TUTOR_BOT_ENABLED=true                    # 是否启用辅导引擎
TUTOR_BOT_DEFAULT_MODEL=deepseek-chat     # TutorBot 默认模型
```

### 6.3 Docker 适配

- `data/` 目录通过 Docker volume 挂载，确保容器重建后数据不丢失
- 已有的 `docker-compose.yml` 中增加 volume 映射：

```yaml
volumes:
  - ./data:/app/data
```

---

## 7. 风险评估与回退策略

| 风险 | 概率 | 影响 | 缓解措施 |
|------|------|------|----------|
| Phase 0 重构引入回归 bug | 中 | 高 | 重构前补充现有流程的 E2E 测试；每个 Tool 提取后跑通完整生成流程 |
| 本地文件存储性能瓶颈（大量知识库文档） | 低 | 中 | Phase 2 设计时已限定为轻量索引；超过阈值时降级为仅关键词检索 |
| Learner Profile 数据隐私合规 | 中 | 中 | 所有画像数据本地存储，不上传云端；提供"清除所有记忆"功能 |
| TutorBot 与 Classroom 数据不一致 | 低 | 中 | 共享 Memory Layer 单一数据源；TutorBot 只读 Classroom 结果，不反向修改 |
| Phase 3 工作量超出预期 | 中 | 中 | TutorBot 最小可用版本（MVP）仅包含 `post-class-qna`，薄弱点诊断和复习测验可延期 |

**回退策略**：
- 任何阶段若发现不可控风险，可回退到上一阶段的代码基线。
- 所有阶段通过 feature flag 控制（如 `TUTOR_BOT_ENABLED`），关闭 flag 即回到单引擎模式。

---

## 8. 验收总表

| 阶段 | 关键里程碑 | 验收日期 |
|------|-----------|----------|
| Phase 0 | Tool Registry 上线，现有流程无损 | Week 2 |
| Phase 1 | 同一学习者跨课堂获得个性化回复 | Week 4 |
| Phase 2 | 上传文档被 Agent 在对话中引用 | Week 6 |
| Phase 3 | TutorBot MVP（课后答疑）上线 | Week 9 |
| Phase 4 | Guided Learning + Co-Writer + Deep Research 上线 | Week 12 |

---

## 9. Decision Log

| 日期 | 决策 | 替代方案 | 理由 |
|------|------|----------|------|
| 2026-04-18 | 四阶段渐进增强 + 双引擎愿景 | 一次性大重构 / 只做渐进增强不建辅导引擎 | 平衡风险与天花板；每阶段可独立交付；双引擎是教育产品的终极形态 |
| 2026-04-18 | 记忆层使用本地 JSON 文件 | Chroma/pgvector/Redis | local-first 原则；当前用户规模不需要重型存储；未来可无缝迁移 |
| 2026-04-18 | Knowledge Hub 默认关键词检索 | 强制要求 Embedding Provider | 降低使用门槛；Embedding 作为可选增强层 |
| 2026-04-18 | TutorBot 作为独立页面 + API 组 | 嵌入到 Classroom 页面中 | 辅导引擎有独立的使用场景（课后、长期）；解耦避免 Classroom UI 过度膨胀 |
| 2026-04-18 | Co-Writer 采用浮动面板而非独立路由 | 独立 `/co-writer` 页面 | 保持内容生产流程连续性；选中即改符合用户心智模型 |
| 2026-04-18 | 动态图表插入视频流水线延至 Phase 4 | Phase 2 即实现 | 视频流水线改动风险高；需先稳定 Tool Registry 和 Knowledge Hub |

---

## 10. 附录：与现有代码的对应关系

| 本方案模块 | 现有代码文件 | 关系 |
|-----------|-------------|------|
| Tool Registry | `src/lib/server/content-pipeline.ts` | 重构目标：从硬编码改为注册表调度 |
| Memory Layer | `src/lib/storage.ts` | 扩展目标：从 browser storage 扩展到 server-side profile storage |
| Knowledge Hub | `src/app/api/parse-pdf/route.ts` | 当前解析与入库分离：`parse-pdf` 负责解析，`knowledge-base` API 负责建立索引 |
| TutorBot | `src/lib/server/classroom-trace-runtime.ts` | 复用目标：提取通用 trace runtime， classroom 和 tutor 各配置不同 prompt 和 capability |
| Co-Writer | `src/app/classroom/[id]/page.tsx` | 增强目标：在现有页面中增加浮动编辑层 |
| Guided Learning | `src/lib/prompt-mapping.ts` | 扩展目标：增加 path/node/checkpoint 的数据结构和生成 prompt |

---

> **下一步行动**：优先收尾已实现骨架的产品接线与体验一致性，包括 Tutor 会话恢复、课堂到 Tutor 的轻量入口，以及文档/实现状态同步。
