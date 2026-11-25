import { promises as fs } from 'node:fs';
import { dataPath } from '@/lib/server/runtime-paths';
import { isStandaloneLearnerId } from '@/lib/server/learner-profile';
import { readStandaloneMemory, writeStandaloneMemory } from './standalone-memory-cache';
import path from 'node:path';
import type { ClassroomInteractionSession, GeneratedScene, LearnerProfile } from '@/lib/types';

const PROFILE_DIR = dataPath('profiles');

function getProfileFilePath(learnerId: string): string {
  return path.join(PROFILE_DIR, `${Buffer.from(learnerId, 'utf8').toString('base64url')}.json`);
}

async function ensureDir() {
  await fs.mkdir(PROFILE_DIR, { recursive: true });
}

/**
 * 注意：这是「学习者自己填写的轻量记忆记录」（文件级，name/goal/偏好），
 * 不是 AI 生成点用的画像。由行为聚合出的画像在 `@/lib/server/learner-profile`
 * （`getUnifiedLearnerProfile` / `withLearnerProfile`），需要画像时 import 那个。
 */
export async function getLearnerProfile(learnerId: string): Promise<LearnerProfile | null> {
  // K-18：`standalone-*` 不落盘，记忆放在有界进程内 Map（同一会话内多轮仍需连续）。
  // key 用内存里的明文 id，不做 base64——base64 只是文件名的编码，Map 不是文件系统。
  if (isStandaloneLearnerId(learnerId)) {
    return readStandaloneMemory<LearnerProfile>(learnerId);
  }
  try {
    const filePath = getProfileFilePath(learnerId);
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as LearnerProfile;
  } catch {
    return null;
  }
}

export async function saveLearnerProfile(profile: LearnerProfile): Promise<void> {
  // K-18：`standalone-*` 是前端每次建会话现造的临时 id，盘上不留文件；同一会话内
  // 多轮的画像连续性交给进程内 Map（否则「挡掉写盘」会顺带把会话内记忆也赔进去）。
  if (isStandaloneLearnerId(profile.id)) {
    writeStandaloneMemory(profile.id, profile);
    return;
  }
  await ensureDir();
  const filePath = getProfileFilePath(profile.id);
  await fs.writeFile(filePath, JSON.stringify(profile, null, 2), 'utf-8');
}

export async function createLearnerProfile(learnerId: string): Promise<LearnerProfile> {
  const now = Date.now();
  const profile: LearnerProfile = {
    id: learnerId,
    createdAt: now,
    updatedAt: now,
    masteredConcepts: [],
    weakConcepts: [],
    preferredStyle: 'step-by-step',
    avgSessionDurationMin: 0,
    totalClassroomsCompleted: 0,
    memorySummary: '',
    sessions: [],
    conceptMastery: [],
    engagementTrend: [],
    totalInteractions: 0,
    lastSessionAt: 0,
  };
  await saveLearnerProfile(profile);
  return profile;
}

export async function getOrCreateLearnerProfile(learnerId: string): Promise<LearnerProfile> {
  const existing = await getLearnerProfile(learnerId);
  if (existing) {
    // Migration: backfill new analytics fields if missing (from older profiles)
    const migrated: LearnerProfile = {
      ...existing,
      sessions: existing.sessions ?? [],
      conceptMastery: existing.conceptMastery ?? [],
      engagementTrend: existing.engagementTrend ?? [],
      totalInteractions: existing.totalInteractions ?? 0,
      lastSessionAt: existing.lastSessionAt ?? 0,
    };
    return migrated;
  }
  return createLearnerProfile(learnerId);
}

export async function updateLearnerProfile(
  learnerId: string,
  updates: Partial<Omit<LearnerProfile, 'id' | 'createdAt'>>,
): Promise<LearnerProfile> {
  const profile = await getOrCreateLearnerProfile(learnerId);
  const next: LearnerProfile = {
    ...profile,
    ...updates,
    updatedAt: Date.now(),
  };
  await saveLearnerProfile(next);
  return next;
}

function extractConceptsFromScenes(scenes: GeneratedScene[]): string[] {
  const concepts = new Set<string>();
  for (const scene of scenes) {
    concepts.add(scene.title);
    for (const beat of scene.beats) {
      // Simple heuristic: first noun phrase or first 4 words of beat
      const phrase = beat.split(/[,;:.!?]/)[0]?.trim() || beat;
      if (phrase.length > 3) concepts.add(phrase.slice(0, 60));
    }
  }
  return Array.from(concepts).slice(0, 20);
}

function computeEngagementScore(session: ClassroomInteractionSession): number {
  if (!session.transcript || session.transcript.length === 0) return 0;
  const studentMessages = session.transcript.filter((m) => m.role === 'student');
  const totalMessages = session.transcript.length;
  const interactionRatio = totalMessages > 0 ? studentMessages.length / totalMessages : 0;
  const avgLength = studentMessages.length > 0
    ? studentMessages.reduce((sum, m) => sum + m.text.length, 0) / studentMessages.length
    : 0;
  // Normalize: ratio up to 0.5, length up to 100 chars
  const score = Math.min(100, Math.round(
    (Math.min(interactionRatio * 2, 1) * 60) + (Math.min(avgLength / 100, 1) * 40),
  ));
  return score;
}

export async function analyzeSessionAndUpdateProfile(
  learnerId: string,
  classroomId: string,
  session: ClassroomInteractionSession,
  scenes: GeneratedScene[],
): Promise<LearnerProfile> {
  const profile = await getOrCreateLearnerProfile(learnerId);
  const concepts = extractConceptsFromScenes(scenes);
  const engagementScore = computeEngagementScore(session);
  const interactionCount = session.transcript?.length ?? 0;
  const questionsAsked = session.transcript?.filter((m) => m.role === 'student').length ?? 0;
  const supportSignals = session.runs?.filter((r) => r.status === 'failed').length ?? 0;

  const sessionRecord = {
    sessionId: `session-${Date.now()}`,
    classroomId,
    timestamp: Date.now(),
    interactionCount,
    conceptsCovered: concepts,
    engagementScore,
    questionsAsked,
    supportSignals,
  };

  const updatedConceptMastery = [...profile.conceptMastery];
  for (const concept of concepts) {
    const existing = updatedConceptMastery.find((c) => c.concept === concept);
    // Heuristic: high engagement + low questions = mastery increase; many questions = weaker
    const delta = engagementScore > 60 && questionsAsked < 3 ? 8 : questionsAsked > 5 ? -5 : 2;
    if (existing) {
      existing.score = Math.max(0, Math.min(100, existing.score + delta));
      existing.lastUpdated = Date.now();
      existing.sessionCount += 1;
    } else {
      updatedConceptMastery.push({
        concept,
        score: Math.max(10, Math.min(60, engagementScore - questionsAsked * 3)),
        lastUpdated: Date.now(),
        sessionCount: 1,
      });
    }
  }

  const engagementTrend = [...profile.engagementTrend, engagementScore].slice(-10);
  const totalSessions = profile.sessions.length + 1;
  const avgSessionDurationMin = Math.round(
    ((profile.avgSessionDurationMin * profile.sessions.length) + Math.max(1, Math.round(interactionCount / 4))) / totalSessions,
  );

  const masteredConcepts = updatedConceptMastery.filter((c) => c.score >= 75).map((c) => c.concept);
  const weakConcepts = updatedConceptMastery.filter((c) => c.score <= 40).map((c) => c.concept);

  const updated: LearnerProfile = {
    ...profile,
    sessions: [...profile.sessions, sessionRecord],
    conceptMastery: updatedConceptMastery,
    engagementTrend,
    totalInteractions: profile.totalInteractions + interactionCount,
    lastSessionAt: Date.now(),
    avgSessionDurationMin,
    totalClassroomsCompleted: profile.totalClassroomsCompleted + 1,
    masteredConcepts,
    weakConcepts,
    updatedAt: Date.now(),
  };

  await saveLearnerProfile(updated);
  return updated;
}
