# MyMAIC

[简体中文](./README.md) | [English](./README.en.md) | [Español](./README.es.md)

> MyMAIC 是 aristAI 的 AI 原生课堂生成与交付平台。它把“教学主题 / Prompt / PPT”转成“多 Agents 协作课堂、三语讲稿、Edge TTS 云端旁白、HyperFrames 本地视频和可下载 MP4”。

## 项目定位

MyMAIC 不是单点式聊天应用，而是一条可落地的教学生产链路：

- 先把需求整理为课堂结构、章节目标和场景脚本。
- 再把场景转成 PPT、讲解旁白与视频任务。
- 最后以本地可控的语音与视频引擎输出最终课堂内容。

这条链路同时覆盖了内容生成、语音合成、视频渲染、课堂交付、主题系统、账号订阅与多语言 UI，因此它更接近“可交付产品”，而不是“单个模型 Demo”。

> 以下配图均为 2026-04-23 从当前本地运行的 Web 页面自动截取，并保存在 `public/images/readme/`。

## 核心技术亮点


### 1. Edge TTS 云端语音合成技术

MyMAIC 的旁白链路以 `edge-tts` 作为核心 Provider。基于微软 Edge 浏览器同款语音合成引擎，通过 `edge-tts` CLI 调用 Microsoft 神经网络语音（如 `zh-CN-XiaoxiaoNeural`、`en-US-JennyNeural`）进行三语旁白合成，无需本地 GPU 或模型文件。

- 通过 SSML 精确控制语速和音量，支持多语言神经网络语音。
- 语音合成能力由 Provider 抽象统一管理，可在 Edge TTS 与本地运行时之间切换。
- 运行时会显式检查 `edge-tts` 命令是否可用，再允许任务进入渲染阶段。

### 2. HyperFrames 文本主导的视频生成技术

MyMAIC 当前的视频生成模式是 `local-ppt-slideshow`。它不是把视频视为黑盒 API，而是把每一页标题、要点和旁白，转换成可渲染的 HyperFrames composition，再进入最终视频合成。

- 幻灯片文本和 narration 会先被整理成本地工作目录内的页面资源。
- HyperFrames 负责最终合成阶段，ffmpeg 负责编码与资源拼接。
- 任务状态会把 HyperFrames 输出的阶段进度实时映射回 UI，用户能看到明确的本地渲染过程。
- 输出文件稳定检测会避免“视频已生成但任务未正确完成”的假失败问题。

![Video Lab Screenshot](public/images/readme/video-lab-2026.png)

*Video Lab 展示了本地视频合成实验室：文本提示、画幅比例、时长、分辨率与输出预览都在同一页面完成。*

### 3. 可配置的多 Agents 协同技术

MyMAIC 的课堂生成不是单角色输出。`CourseDraft.agentConfig` 允许前端明确选择协同模式、角色集合与最大讨论轮次；底层角色库则内置了教师、助教、好奇学生、笔记员与批判型角色，确保课堂内容能围绕不同教学任务进行分工。

- `selectedIds` 用于确定参与协同的角色集合。
- `maxDiscussionRounds` 用于控制多轮讨论深度，而不是无限扩写。
- 角色库内置教师、助教、学生等基础覆盖，避免课堂结构失衡。
- 同一套 Agent 输出不仅用于课堂场景，也会被下游 Quiz、Support、Mentor 等模块复用。

```mermaid
flowchart LR
    A[Teaching Requirement] --> B[Agent Config]
    B --> C[AI Teacher]
    B --> D[AI Assistant]
    B --> E[Curious Student]
    C --> F[Scene Draft]
    D --> F
    E --> F
    F --> G[PPT and Narration]
    G --> H[Classroom Runtime]
    G --> I[Local Video Task]
```

### 4. 三语交付与产品化外壳

MyMAIC 在类型定义层、页面交互层和课堂内容层都原生支持 `zh-CN`、`en-US`、`es-ES` 三种语言。这意味着它不只是“能翻译 UI”，而是能让课堂输入、PPT 内容、视频旁白、页面文案和后续交付链路保持一致。

- 统一的三语类型约束贯穿 `CourseDraft`、`TranscriptionResult`、`VideoGenerationTask` 等核心对象。
- 页面层提供主题切换、语言切换、课堂/账号入口与演示态切换。
- 账号、权益、支付方式与产品外壳已经进入仓库主线，不是外部占位设计稿。

![Theme Settings Screenshot](public/images/readme/theme-settings-2026.png)

*主题设置页展示了多主题课堂外观系统，以及生成页/课堂页会复用的实时预览能力。*

![Pricing Flow Screenshot](public/images/readme/pricing-flow-2026.png)

*定价页体现了教师权益、学生权益和支付流程，说明项目已具备产品化的账号与订阅外壳。*

## 技术栈总览

| 层级 | 使用技术 | 作用 |
| --- | --- | --- |
| App Framework | Next.js 16, React 19, TypeScript 5.9 | App Router 页面、Route Handlers、严格类型约束 |
| 状态与校验 | Zustand 5, Zod 4 | Provider 设置、客户端状态、API 参数校验 |
| PPT 与内容 | PptxGenJS, JSZip | PPT 生成、解析、预览与复用 |
| 本地语音 | Edge TTS, Minimum, Python runtime | 本地讲解旁白与批量语音输出 |
| 本地视频 | HyperFrames 0.4, ffmpeg | 文本主导 composition、视频编码、最终 MP4 输出 |
| 数据与产品 | PostgreSQL 16, Auth/Billing flows | 账号、权限、订阅、课堂归属 |
| 视觉与交互 | Motion, GSAP, theme store | 多主题产品体验与课堂运行界面 |

## 系统架构图

```mermaid
flowchart LR
    A[Prompt / PPT / Runtime Settings] --> B[Next.js UI]
    B --> C[Route Handlers API]
    C --> D[Generation Orchestrator]
    D --> E[Agent Collaboration]
    D --> F[PPT Pipeline]
    D --> G[Edge TTS Narration]
    D --> H[HyperFrames Render]
    G --> I[Audio Files]
    H --> J[ffmpeg Packaging]
    J --> K[MP4 Output]
    C --> L[Task Snapshot and Polling]
    C --> M[PostgreSQL Auth and Billing]
```

## 生成时序图

```mermaid
sequenceDiagram
    participant U as User
    participant W as Web App
    participant A as Agent Orchestrator
    participant T as Edge TTS
    participant H as HyperFrames
    participant F as ffmpeg

    U->>W: Submit teaching topic or PPT
    W->>A: Build scenes, roles, and deck draft
    A-->>W: Structured classroom and slide content
    W->>T: Synthesize narration per slide
    T-->>W: Audio assets
    W->>H: Render text-driven composition
    H-->>F: Video frames / scene output
    F-->>W: Final MP4
    W-->>U: Poll progress and deliver classroom/video
```

## 项目结构

```text
src/
  app/
    api/
      auth/
      billing/
      generate/
      generate-classroom/
      parse-pdf/
      transcription/
      tts/
      video-generation/
    classroom/
    generation-preview/
    pptx-preview/
    settings/
    video-lab/
  components/
  lib/
    hooks/
    server/
    store/
minimum/
  cli.py
  audiodit/
public/
  images/
    readme/
```

---

## 快速开始

### 环境要求

- Node.js 20+
- npm 10+
- Python 3.10+
- ffmpeg

可选依赖：

- LibreOffice `soffice`
- poppler `pdftoppm`

### 开发启动

```bash
npm install
npm run dev
```

默认端口为 `3002`。

### 生产启动

```bash
npm run build
npm run start
```

## 数据库说明

项目使用 PostgreSQL 16 承载账号、权限、订阅与课堂归属数据。

- 仓库内的 `db:bootstrap-local`、`db:start-local`、`db:stop-local` 脚本当前是基于 PowerShell 的本地辅助脚本，更适合 Windows 环境。
- 在 macOS / Linux 上，建议直接准备你自己的 PostgreSQL 16 实例，并在 `.env.local` 中设置 `DATABASE_URL`。
- 迁移命令仍可直接使用：

```bash
npm run db:migrate
```

## 关键环境变量

| 类别 | 变量 | 用途 |
| --- | --- | --- |
| Core | `DATABASE_URL`, `SESSION_SECRET` | 数据库连接与会话安全 |
| ASR | `ASR_PROVIDER`, `ASR_OPENAI_API_KEY`, `ASR_OPENAI_MODEL` | 语音识别 Provider 配置 |
| Edge TTS | `EDGE_TTS_VOICE_ZH`, `EDGE_TTS_VOICE_EN`, `EDGE_TTS_VOICE_ES`, `EDGE_TTS_TIMEOUT_MS`, `EDGE_TTS_COMMAND` | 云端 Edge TTS 旁白运行时 |
| Minimum TTS | `MINIMUM_TTS_PYTHON`, `MINIMUM_TTS_CLI`, `MINIMUM_TTS_MODEL_DIR` | 备用本地 TTS 运行时 |
| Video | `HYPERFRAMES_CMD`, `FFMPEG_PATH`, `SOFFICE_PATH`, `PDFTOPPM_PATH`, `LOCAL_PPT_CONCAT_TIMEOUT_MS`, `LOCAL_PPT_ENABLE_DECK_SNAPSHOT`, `LOCAL_PPT_ALLOW_UNSAFE_OFFICE_SNAPSHOT` | HyperFrames / ffmpeg / PPT 快照链路 |

## 常见问题

### 1. `3002` 端口被占用

关闭已有进程，或改用其他端口启动 Next.js。

### 2. 视频任务长时间卡住

优先检查：

- Python 是否指向正确环境
- Edge TTS 命令行是否可用
- ffmpeg 是否可执行
- 临时目录权限与磁盘空间是否正常

如果任务长期停在最终渲染阶段，例如 `96% / concat`，通常表示 HyperFrames 仍在生成最终视频，或已经触发超时保护。长视频可以提高：

```bash
LOCAL_PPT_CONCAT_TIMEOUT_MS=1800000
```

### 3. PPT 快照提取失败

PPT 快照默认关闭。若你明确接受在本机拉起 Office 转换进程的风险，才同时开启：

```bash
LOCAL_PPT_ENABLE_DECK_SNAPSHOT=1
LOCAL_PPT_ALLOW_UNSAFE_OFFICE_SNAPSHOT=1
```

同时确认 `soffice` 与 `pdftoppm` 可执行。如果你要求全程后台处理、不能弹出桌面应用，请不要开启 `LOCAL_PPT_ALLOW_UNSAFE_OFFICE_SNAPSHOT`。

## 安全建议

- 不要把 API Key、数据库密码或模型私有路径提交到仓库。
- 生产环境统一用环境变量或密钥注入系统管理敏感配置。
- 对生成接口、登录接口和支付接口增加限流、鉴权与审计日志。

## 生产部署

正式环境要求：`https://ai.alphalio.cn` + nginx 终止 TLS + 应用只监听
`127.0.0.1:8881`（Docker 为 `127.0.0.1:3002`）。仓库已提供：

- `nginx-mymaic.conf` / `nginx-mymaic-map.conf`：80→443、证书、SSE 与下载策略；
- `deploy/README.md`：DNS、certbot、防火墙、支付回调与上线验收清单；
- `.env.production.example`：生产环境变量模板（不含密钥）；
- `docs/production-readiness-2026-11-14.md`：2026-11-14 生产级考核整改记录。

上线前请先按 `deploy/README.md` 完成证书与端口收敛；否则应用仍可能只在
明文端口上可访问。
