# MyMAIC

[简体中文](./README.md) | [English](./README.en.md) | [Español](./README.es.md)

> MyMAIC is aristAI's AI-native classroom generation and delivery platform. It turns a teaching topic, prompt, or PPT deck into a multi-agent classroom, trilingual teaching materials, Edge TTS cloud narration, HyperFrames-rendered video, and a downloadable MP4.

## What MyMAIC Is

MyMAIC is not a single chat box. It is a production pipeline for educational content:

- collect a teaching requirement,
- structure it into scenes, slides, and instructional goals,
- synthesize narration locally,
- render a text-first video locally,
- and deliver the result through classroom, pricing, and account surfaces.

That combination is what makes the project interesting: it joins educational orchestration, multimedia generation, and product-grade runtime surfaces in one codebase.

> All screenshots below were automatically captured from the currently running local web app on 2026-04-23 and saved under `public/images/readme/`.

## Core Technologies

### 1. Edge TTS cloud speech synthesis

MyMAIC uses `edge-tts` as the primary narration provider for classroom video generation. The runtime uses Microsoft's Edge TTS engine (the same neural voices used by the Edge browser, such as `zh-CN-XiaoxiaoNeural`, `en-US-JennyNeural`) for trilingual narration synthesis, with no local GPU or model files required.

- single-file and batch synthesis are both supported,
- the slideshow video path uses Edge TTS for cloud-first narration,
- runtime readiness is validated before jobs are accepted,
- and provider indirection keeps the speech layer replaceable without rewriting the product flow.

### 2. HyperFrames text-led video generation

The current video mode is `local-ppt-slideshow`. Instead of outsourcing video creation to a black-box endpoint, MyMAIC converts slide titles, bullet points, and narration into a renderable HyperFrames composition and then packages the result as a local MP4.

- slide text becomes structured scene assets,
- HyperFrames renders the final composition,
- ffmpeg handles encoding and packaging,
- progress lines are mapped back into task status for the UI,
- and output stabilization checks prevent false-negative completion states.

![Video Lab Screenshot](public/images/readme/video-lab-2026.png)

*The Video Lab page exposes prompt-driven local rendering, aspect ratio, duration, resolution, and output preview in one place.*

### 3. Configurable multi-agent collaboration

MyMAIC models classroom generation as a configurable agent system rather than a single speaker. `CourseDraft.agentConfig` exposes the collaboration mode, selected agent IDs, and maximum discussion rounds, while the shared agent library provides built-in teacher, assistant, and student-style roles.

- `selectedIds` decides which roles participate,
- `maxDiscussionRounds` controls depth without unlimited drift,
- role coverage ensures classroom balance,
- and the same agent outputs feed downstream classroom, quiz, and mentor features.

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

### 4. Trilingual delivery and product shell

MyMAIC supports `zh-CN`, `en-US`, and `es-ES` at the type level, UI level, and classroom payload level. It also includes account, entitlement, pricing, and theme surfaces inside the main product codebase rather than keeping them as mockups.

- trilingual payloads are first-class in core types,
- theme switching is built into the application shell,
- pricing and entitlement flows already exist in the runtime,
- and classroom/video delivery is positioned as an actual product experience.

![Theme Settings Screenshot](public/images/readme/theme-settings-2026.png)

*The Theme Settings page shows the visual system used across classroom and preview experiences.*

![Pricing Flow Screenshot](public/images/readme/pricing-flow-2026.png)

*The pricing flow demonstrates teacher and student entitlement packaging, payment selection, and checkout confirmation surfaces.*

## Stack Overview

| Layer | Technologies | Responsibility |
| --- | --- | --- |
| App framework | Next.js 16, React 19, TypeScript 5.9 | App Router pages, Route Handlers, strict typing |
| State and validation | Zustand 5, Zod 4 | client state, provider settings, request validation |
| Deck and content | PptxGenJS, JSZip | PPT generation, parsing, preview, reuse |
| Local speech | Edge TTS, Minimum, Python runtime | narration synthesis and local speech jobs |
| Local video | HyperFrames 0.4, ffmpeg | text-first composition, rendering, MP4 output |
| Data and product | PostgreSQL 16, auth and billing flows | accounts, entitlements, ownership |
| UI motion | Motion, GSAP | animated product surfaces and classroom interactions |

## Architecture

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

## Runtime Sequence

```mermaid
sequenceDiagram
    participant U as User
    participant W as Web App
    participant A as Agent Orchestrator
    participant T as Edge TTS
    participant H as HyperFrames
    participant F as ffmpeg

    U->>W: Submit topic or PPT
    W->>A: Build scenes, roles, and deck draft
    A-->>W: Structured classroom content
    W->>T: Synthesize narration per slide
    T-->>W: Audio assets
    W->>H: Render composition
    H-->>F: Scene output
    F-->>W: Final MP4
    W-->>U: Poll progress and deliver output
```

## Project Structure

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

## Quick Start

## Verified end-to-end case

For the module map, compatibility boundaries, and a complete teacher-to-video-to-mentor workflow, see the [modernization case](docs/modernization-case.md).

### Requirements

- Node.js 20+
- npm 10+
- Python 3.10+
- ffmpeg

Optional tools:

- LibreOffice `soffice`
- poppler `pdftoppm`

### Development

```bash
npm install
npm run dev
```

Default port: `3002`.

### Production

```bash
npm run build
npm run start
```

## Database Notes

PostgreSQL 16 backs accounts, entitlements, billing, and ownership.

- the repository includes PowerShell-based local helper scripts for Windows,
- on macOS and Linux, the recommended path is to run your own PostgreSQL instance and set `DATABASE_URL` in `.env.local`,
- schema migration still runs through:

```bash
npm run db:migrate
```

## Key Environment Variables

| Category | Variables | Purpose |
| --- | --- | --- |
| Core | `DATABASE_URL`, `SESSION_SECRET` | database and session security |
| ASR | `ASR_PROVIDER`, `ASR_OPENAI_API_KEY`, `ASR_OPENAI_MODEL` | speech recognition configuration |
| Edge TTS | `EDGE_TTS_VOICE_ZH`, `EDGE_TTS_VOICE_EN`, `EDGE_TTS_VOICE_ES`, `EDGE_TTS_TIMEOUT_MS`, `EDGE_TTS_COMMAND` | cloud Edge TTS runtime |
| Minimum TTS | `MINIMUM_TTS_PYTHON`, `MINIMUM_TTS_CLI`, `MINIMUM_TTS_MODEL_DIR` | backup local TTS path |
| Video | `HYPERFRAMES_CMD`, `FFMPEG_PATH`, `SOFFICE_PATH`, `PDFTOPPM_PATH`, `LOCAL_PPT_CONCAT_TIMEOUT_MS`, `LOCAL_PPT_ENABLE_DECK_SNAPSHOT`, `LOCAL_PPT_ALLOW_UNSAFE_OFFICE_SNAPSHOT` | render and snapshot pipeline |

## FAQ

### Port `3002` is already in use

Stop the conflicting process or launch Next.js on another port.

### Video tasks stall for too long

Check:

- the active Python environment,
- Edge TTS dependencies,
- ffmpeg availability,
- temp directory permissions and disk space.

If the task is stuck near the final render stage, such as `96% / concat`, HyperFrames is usually still rendering or the timeout protection has kicked in. For longer videos, raise:

```bash
LOCAL_PPT_CONCAT_TIMEOUT_MS=1800000
```

### PPT snapshot extraction fails

PPT snapshot extraction is disabled by default. Only enable the unsafe Office-backed path if you explicitly accept launching conversion processes on the machine:

```bash
LOCAL_PPT_ENABLE_DECK_SNAPSHOT=1
LOCAL_PPT_ALLOW_UNSAFE_OFFICE_SNAPSHOT=1
```

Also make sure `soffice` and `pdftoppm` are executable.

## Security Notes

- never commit API keys, database passwords, or private model paths,
- inject secrets through the environment in production,
- add rate limiting, auth, and audit logging around generation, login, and billing routes.
