import { promises as fs } from 'node:fs';
import { dataPath } from '@/lib/server/runtime-paths';
import path from 'node:path';
import type { ClassroomChatMessage } from '@/lib/types';

const SESSION_DIR = dataPath('sessions');

function getSessionFilePath(classroomId: string): string {
  return path.join(SESSION_DIR, `${Buffer.from(classroomId, 'utf8').toString('base64url')}.json`);
}

export interface PersistedSession {
  classroomId: string;
  messages: ClassroomChatMessage[];
  updatedAt: number;
}

async function ensureDir() {
  await fs.mkdir(SESSION_DIR, { recursive: true });
}

export async function loadSession(classroomId: string): Promise<PersistedSession | null> {
  try {
    const raw = await fs.readFile(getSessionFilePath(classroomId), 'utf-8');
    return JSON.parse(raw) as PersistedSession;
  } catch {
    return null;
  }
}

export async function saveSession(classroomId: string, messages: ClassroomChatMessage[]): Promise<void> {
  await ensureDir();
  const session: PersistedSession = {
    classroomId,
    messages,
    updatedAt: Date.now(),
  };
  await fs.writeFile(
    getSessionFilePath(classroomId),
    JSON.stringify(session, null, 2),
    'utf-8',
  );
}

export async function appendSessionMessage(
  classroomId: string,
  message: ClassroomChatMessage,
): Promise<void> {
  const session = await loadSession(classroomId);
  const messages = session?.messages ?? [];
  messages.push(message);
  await saveSession(classroomId, messages);
}
