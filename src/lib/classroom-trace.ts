import type {
  AgentRun,
  ClassroomChatMessage,
  ClassroomInteractionSession,
  ClassroomInteractionTurn,
} from '@/lib/types';

export function createEmptyClassroomInteractionSession(
  transcript: ClassroomChatMessage[] = [],
): ClassroomInteractionSession {
  return {
    version: 1,
    transcript: [...transcript],
    turns: [],
    runs: [],
    updatedAt: Date.now(),
  };
}

export function normalizeClassroomInteractionSession(
  value: ClassroomInteractionSession | null | undefined,
  fallbackTranscript: ClassroomChatMessage[] = [],
): ClassroomInteractionSession {
  if (!value) {
    return createEmptyClassroomInteractionSession(fallbackTranscript);
  }

  return {
    version: 1,
    transcript: Array.isArray(value.transcript) ? value.transcript : [...fallbackTranscript],
    turns: Array.isArray(value.turns) ? value.turns : [],
    runs: Array.isArray(value.runs) ? value.runs : [],
    updatedAt: Number.isFinite(value.updatedAt) ? value.updatedAt : Date.now(),
  };
}

export function extractTranscriptMessagesFromRuns(runs: AgentRun[]): ClassroomChatMessage[] {
  return runs.flatMap((run) => {
    const finalTextEvent = [...run.events]
      .reverse()
      .find((event) => event.type === 'text' && event.content?.trim());

    if (!finalTextEvent?.content) {
      return [] as ClassroomChatMessage[];
    }

    return [{
      id: `${run.id}-message`,
      role: run.role,
      speaker: run.speaker,
      text: finalTextEvent.content.trim(),
      createdAt: finalTextEvent.createdAt,
    }];
  });
}

export function appendInteractionTurn(
  current: ClassroomInteractionSession | null | undefined,
  input: {
    classroomId: string;
    sceneId?: string;
    sceneTitle?: string;
    turnId: string;
    studentMessage: ClassroomChatMessage;
    runs: AgentRun[];
    /** Optional aggregated reply to show instead of all individual agent replies */
    aggregated?: ClassroomChatMessage;
  },
): ClassroomInteractionSession {
  const normalized = normalizeClassroomInteractionSession(current);
  const turn: ClassroomInteractionTurn = {
    id: input.turnId,
    classroomId: input.classroomId,
    sceneId: input.sceneId,
    sceneTitle: input.sceneTitle,
    studentMessageId: input.studentMessage.id,
    runIds: input.runs.map((run) => run.id),
    createdAt: input.studentMessage.createdAt,
  };

  const replyMessages = input.aggregated
    ? [input.aggregated]
    : extractTranscriptMessagesFromRuns(input.runs);

  return {
    version: 1,
    transcript: [
      ...normalized.transcript,
      input.studentMessage,
      ...replyMessages,
    ],
    turns: [...normalized.turns, turn],
    runs: [...normalized.runs, ...input.runs],
    updatedAt: Date.now(),
  };
}