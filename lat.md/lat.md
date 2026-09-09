This directory defines high-level concepts, business logic, and architecture for MyMAIC.
It is managed by [lat.md](https://www.npmjs.com/package/lat.md) so implementation can be anchored to stable design intent.

## MyMAIC System Overview

MyMAIC is an AI-powered course production and classroom runtime system.
It includes experience pages, media generation flows, classroom presentation runtime, and provider-backed video generation.

Key conceptual nodes:
- [[lat.md\lat#UI Surface Map]]
- [[lat.md\lat#Classroom Runtime Flow]]
- [[lat.md\lat#Video Generation Pipeline]]
- [[lat.md\lat#Design System for Pages]]
- [[lat.md\lat#Code Relationship Map]]

## UI Surface Map

Canonical routes and intent:
- `/` primary dashboard and entry orchestration.
- `/generation-preview` generated content preview and decision point.
- `/video-lab` video experimentation and workflow controls.
- `/settings` environment and behavior configuration.
- `/pptx-preview` presentation review and export-adjacent tooling.
- `/classroom/[id]` teaching runtime with lesson-stage experiences.

Implementation anchors:
- `src/app/page.tsx`
- `src/app/generation-preview/page.tsx`
- `src/app/video-lab/page.tsx`
- `src/app/settings/page.tsx`
- `src/app/pptx-preview/page.tsx`
- `src/app/classroom/[id]/page.tsx`

Related: [[lat.md\lat#Design System for Pages]], [[lat.md\lat#Classroom Runtime Flow]].

## Classroom Runtime Flow

Classroom runtime is the primary teaching execution context.
The experience should feel pedagogical, not decorative.

Current media policy in runtime:
- Keep three in-flow visual cue cards integrated with lesson stages.
- Avoid detached floating galleries that interrupt teaching context.
- Place visuals where they support teacher and learner progression.

Implementation anchors:
- `src/components/classroom-shell.tsx`
- `src/app/styles/40-classroom-shell-panels.css`
- `src/app/styles/30-classroom-shell-responsive.css`

Related: [[lat.md\lat#UI Surface Map]], [[lat.md\lat#Design System for Pages]], [[lat.md\lat#Image Policy]].

## Video Generation Pipeline

Video generation is provider-backed and stateful.
Requests are submitted through API route orchestration and processed into generated media artifacts.

Implementation anchors:
- `src/app/api/video-generation/submit/route.ts`
- `src/lib/server/local-ppt-video.ts`

Operational notes:
- Temporary artifacts can accumulate under `.tmp/video-generation/`.
- Keep generated runtime artifacts excluded from architecture decisions unless they impact behavior.

Related: [[lat.md\lat#UI Surface Map]], [[lat.md\lat#Operational Hygiene]].

## Design System for Pages

Page-level experience styling is centralized and intentionally expressive.
Cross-page media strip patterns are shared to keep image presentation consistent.

Implementation anchors:
- `src/app/styles/10-page-experiences.css`

Design constraints:
- Keep visual language coherent across preview, lab, settings, and PPT pages.
- Prioritize desktop and mobile layout quality.
- Integrate media in-flow with surrounding content hierarchy.

Related: [[lat.md\lat#Image Policy]], [[lat.md\lat#UI Surface Map]], [[lat.md\lat#Classroom Runtime Flow]].

## Image Policy

Current product direction requires each major page experience to include at least three images.

Policy rules:
- Use local curated assets when possible for performance and control.
- Prefer meaningful placement tied to user task flow.
- In classroom runtime, image cards should map to learning stages.

Primary local source:
- `public/images/ux-round1/`
- `public/images/ux-round2/`
- `public/images/ux-round3/`
- `public/images/ux-round4/`
- `public/images/ux-round5/`

Related: [[lat.md\lat#Design System for Pages]], [[lat.md\lat#Classroom Runtime Flow]].

## Operational Hygiene

Development hygiene for this repository:
- Keep generated artifacts and transient outputs out of architectural docs unless needed.
- Validate style and code health after UI changes (`npm run lint`).
- Preserve existing system behavior when applying visual refinements.

Related: [[lat.md\lat#Video Generation Pipeline]].

## Code Relationship Map

This section records the current high-value dependency map so system behavior can be reasoned about without re-reading the whole codebase.

### Layered Topology

- `src/app/**` route surfaces and API entrypoints.
- `src/components/**` reusable UI shells and visual composition.
- `src/lib/**` shared domain models, browser storage, and app-level helpers.
- `src/lib/server/**` server-side orchestration, provider integration, and task state.

Related: [[lat.md\lat#UI Surface Map]], [[lat.md\lat#Video Generation Pipeline]].

### Route to UI Dependencies

- `src/app/page.tsx` composes home orchestration and entry pathways into preview/classroom creation.
- `src/app/generation-preview/page.tsx` depends on generation and runtime artifacts, then hands off to classroom-related flows.
- `src/app/video-lab/page.tsx` coordinates video generation UX and provider settings with API-backed task polling.
- `src/app/settings/page.tsx` controls provider and behavior configuration consumed by generation and media flows.
- `src/app/pptx-preview/page.tsx` connects upload/preview tooling to PPT and classroom generation flows.
- `src/app/classroom/[id]/page.tsx` loads classroom runtime context and renders `src/components/classroom-shell.tsx` as the execution shell.

Related: [[lat.md\lat#Classroom Runtime Flow]], [[lat.md\lat#Design System for Pages]].

### API Route to Server Module Dependencies

Video generation routes:
- `src/app/api/video-generation/submit/route.ts` -> `src/lib/server/local-ppt-video.ts` and task state/status modules.
- `src/app/api/video-generation/task/[id]/route.ts` -> `src/lib/server/video-task-status.ts` / `src/lib/server/video-task-state.ts`.
- `src/app/api/video-generation/output/[id]/route.ts` -> generated artifact lookup from task state.

PPT generation routes:
- `src/app/api/video-generation/ppt/generate/route.ts` -> `src/lib/server/ppt-llm-generator.ts` and PPT task state.
- `src/app/api/video-generation/ppt/task/[id]/route.ts` -> `src/lib/server/ppt-task-status.ts`.
- `src/app/api/video-generation/ppt/[id]/route.ts` and upload/preview routes -> `src/lib/server/pptx-preview-extractor.ts` and PPT task modules.

Classroom/content routes:
- `src/app/api/generate-classroom/stream/route.ts` -> `src/lib/server/generation-pipeline.ts` and `src/lib/server/content-pipeline.ts`.
- `src/app/api/classroom/[id]/route.ts` -> `src/lib/server/classroom-repo.ts`.
- `src/app/api/generate/scene-content/route.ts` and `scene-actions/route.ts` -> content/generation helpers.

Search and media utility routes:
- `src/app/api/web-search/route.ts` -> `src/lib/server/web-search.ts`.
- `src/app/api/video-search/*/route.ts` -> internal/external provider search adapters.
- `src/app/api/tts/route.ts` -> `src/lib/server/tts-providers.ts`.
- `src/app/api/transcription/route.ts` -> `src/lib/server/asr-providers.ts`.

Related: [[lat.md\lat#Video Generation Pipeline]], [[lat.md\lat#Operational Hygiene]].

### State and Persistence Relationships

- Browser-side state and recent artifacts are normalized through `src/lib/storage.ts`.
- Classroom domain state has shared typing across `src/lib/types.ts`, `src/lib/store/classroom.ts`, and `src/lib/server/classroom-repo.ts`.
- Provider and generation preferences are sourced from `src/lib/provider-settings.ts` and consumed by page/API logic.
- Video task lifecycle state is persisted via `src/lib/server/video-task-state.ts` and exposed by `src/lib/server/video-task-status.ts`.
- PPT task lifecycle state is persisted via `src/lib/server/ppt-task-state.ts` and exposed by `src/lib/server/ppt-task-status.ts`.
- Generated transient outputs may appear in `.tmp/video-generation/` and are operational artifacts, not domain source of truth.

Related: [[lat.md\lat#Operational Hygiene]], [[lat.md\lat#Video Generation Pipeline]].

### High-Coupling Files (Watch List)

- `src/app/generation-preview/page.tsx` (crosses generation UX, task status, and classroom handoff).
- `src/components/classroom-shell.tsx` (runtime composition and pedagogical progression shell).
- `src/lib/server/video-task-status.ts` (task polling contract surface).
- `src/lib/server/ppt-task-status.ts` (PPT generation task contract surface).
- `src/lib/storage.ts` (cross-page persistence contract).

Change guidance:
- Treat these files as integration boundaries.
- Validate dependent pages/routes after edits, not only local unit behavior.

Related: [[lat.md\lat#Classroom Runtime Flow]], [[lat.md\lat#UI Surface Map]].
