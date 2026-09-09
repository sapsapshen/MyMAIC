# Multica Classroom Trace Integration Design

## Understanding Summary

- Integrate Multica's event and trace model into MyMAIC without importing Multica's daemon, workspace, or runtime platform.
- Keep all changes inside MyMAIC.
- Preserve MyMAIC's low-configuration classroom workflow.
- Expose each classroom agent's full raw trajectory: `thinking`, `tool_use`, `tool_result`, and final reply.
- Persist trace data with the classroom so it can be replayed later.
- Use iterative loops of design, implementation, review, and repair until reviews stop producing actionable issues.

## Assumptions

- The first implementation can persist traces in the same browser-side snapshot path currently used for classroom payloads.
- Server-side APIs may generate trace events synchronously at first; WebSocket-grade live sync is optional for the first stable slice.
- Existing classroom interactions will continue to use the current DeepSeek-backed route unless a new traced route is explicitly adopted by the UI.
- Full raw traces are visible to the classroom user without redaction.
- Tool execution in the first iteration may be limited to MyMAIC-defined classroom tools rather than arbitrary Multica runtime tools.

## Decision Log

1. Decision: Reuse Multica's event taxonomy, not its full infrastructure.
   Alternatives: import Multica core packages directly; only imitate the UI.
   Rationale: direct package embedding would over-couple MyMAIC to workspace/runtime concerns, while UI-only imitation would not create a durable agent run model.

2. Decision: Introduce a MyMAIC-native classroom trace runtime.
   Alternatives: keep the current final-text-only reply route; call Multica externally.
   Rationale: MyMAIC needs classroom-specific orchestration and minimal setup, so it needs an internal runtime boundary it controls.

3. Decision: Persist traces inside classroom payloads from the start.
   Alternatives: real-time only; separate trace store.
   Rationale: replay is a hard requirement, and existing snapshot persistence gives the smallest first implementation surface.

4. Decision: Treat tools as explicit classroom-scoped operations.
   Alternatives: free-form model reasoning only; generic external tools.
   Rationale: explicit tools create inspectable trajectories and reduce fake or implicit reasoning jumps.

## Options Considered

### Option A: Deep Embed Multica Infrastructure

Pull in Multica's runtime assumptions, realtime provider, and broader agent/task stack.

- Pros: highest fidelity to Multica.
- Cons: large integration cost, new platform concepts, extra runtime coupling, and poor fit for MyMAIC's current product direction.

### Option B: Rebuild a Classroom Trace Runtime Using Multica's Event Model

Create a MyMAIC-native runtime that emits Multica-inspired events and stores them with classroom sessions.

- Pros: best fit for MyMAIC, smallest viable architecture, preserves current UX, gives durable traces.
- Cons: requires new runtime, trace model, and UI surfaces.

### Option C: Add a Trace Panel Only

Keep current backend behavior and display synthetic trajectories beside final replies.

- Pros: fastest to ship.
- Cons: not trustworthy, weak replay value, and no real event model.

## Selected Approach

Option B.

## Target Architecture

### 1. Domain Layer

Introduce a classroom trace domain that is independent from raw UI chat lines.

New concepts:

- `AgentRun`
- `AgentTraceEvent`
- `AgentTraceEventType`
- `ClassroomInteractionSession`
- `ClassroomTraceSnapshot`

Core event types will mirror the Multica shape where useful:

- `task:message` for `thinking`, `tool_use`, `tool_result`, `text`
- `task:completed`
- `task:failed`

MyMAIC-specific metadata will be added for:

- `sceneId`
- `turnId`
- `supportMode`
- `classroomId`
- `agentRole`

### 2. Runtime Layer

Add a server-side runtime that executes one classroom turn as a traceable state machine.

Expected flow per agent turn:

1. Create `AgentRun`.
2. Emit initial `thinking` event.
3. Resolve zero or more classroom tools.
4. Emit `tool_use` and `tool_result` events.
5. Emit final `text` message.
6. Emit completion or failure event.

This runtime will be deterministic at the orchestration level even if model outputs vary.

### 3. Tool Layer

Start with classroom-bounded tools only:

- `read_scene_context`
- `read_recent_history`
- `read_support_state`
- `compose_support_card`

The first slice does not need arbitrary external tool execution. The goal is visible, inspectable reasoning steps.

### 4. Persistence Layer

Extend classroom snapshot data so a classroom stores:

- current chat transcript
- current trace runs
- event timeline
- latest run status by agent

This keeps replay available without a new database.

### 5. UI Layer

Add two new views inside the classroom experience:

- live trace rail: per-turn event stream for active agent runs
- replay trace inspector: expandable historical run viewer

The user should be able to switch between:

- conversational output
- raw trace output
- grouped run summaries

## Data Model Sketch

```ts
type AgentTraceMessageType = 'text' | 'thinking' | 'tool_use' | 'tool_result' | 'error';

interface AgentTraceEvent {
  id: string;
  runId: string;
  classroomId: string;
  sceneId?: string;
  turnId: string;
  agentId: string;
  seq: number;
  type: AgentTraceMessageType | 'completed' | 'failed';
  createdAt: number;
  content?: string;
  tool?: string;
  input?: Record<string, unknown>;
  output?: string;
  error?: string;
}

interface AgentRun {
  id: string;
  classroomId: string;
  sceneId?: string;
  turnId: string;
  agentId: string;
  role: 'teacher' | 'assistant' | 'student';
  status: 'running' | 'completed' | 'failed';
  createdAt: number;
  updatedAt: number;
  events: AgentTraceEvent[];
}
```

## First Implementation Slice

The first slice should be narrow and falsifiable:

1. Extend types to support persistent trace models.
2. Extend storage to save and load traces with classroom snapshots.
3. Add a new traced reply route instead of replacing the old route immediately.
4. Wire the classroom shell to consume the traced route and render a raw trajectory panel.
5. Persist the updated classroom snapshot after each traced turn.

## Validation Plan

### Functional

- A learner asks a question.
- Each selected agent produces a run with ordered events.
- The UI shows `thinking`, `tool_use`, `tool_result`, and final message.
- Refreshing the classroom page preserves the recorded runs.

### Technical

- TypeScript typecheck passes.
- Existing classroom rendering still works when no traces exist.
- Old classrooms load safely through backward-compatible defaults.

## Review Plan

Each iteration will include:

1. implementation review against this design
2. executable validation
3. defect fixing
4. another review round until no materially new issues are found
