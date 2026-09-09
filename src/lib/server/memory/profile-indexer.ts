import type { LearnerProfile } from '@/lib/types';

/**
 * Lightweight keyword indexer for learner profiles.
 * No vector database required — simple string matching for local-first deployment.
 */

export function indexProfileKeywords(profile: LearnerProfile): string[] {
  const keywords = new Set<string>();
  profile.masteredConcepts.forEach((c) => keywords.add(c.toLowerCase()));
  profile.weakConcepts.forEach((c) => keywords.add(c.toLowerCase()));
  return Array.from(keywords);
}

export function profileMatchesTopic(profile: LearnerProfile, topic: string): boolean {
  const terms = topic.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return false;
  const keywords = indexProfileKeywords(profile);
  return terms.some((term) =>
    keywords.some((k) => k.includes(term) || term.includes(k)),
  );
}

export function formatProfileForPrompt(profile: LearnerProfile): string {
  const lines: string[] = [];

  if (profile.memorySummary) {
    lines.push(`Learner summary: ${profile.memorySummary}`);
  }

  if (profile.weakConcepts.length > 0) {
    lines.push(`Needs reinforcement: ${profile.weakConcepts.join(', ')}`);
  }

  if (profile.masteredConcepts.length > 0) {
    lines.push(`Already comfortable with: ${profile.masteredConcepts.join(', ')}`);
  }

  lines.push(`Preferred style: ${profile.preferredStyle}`);

  return lines.join('\n');
}

export function formatAgentMemoryForPrompt(memory: {
  observations: Array<{ category: string; content: string }>;
  personalizationSnippet: string;
}): string {
  const lines: string[] = [];

  if (memory.personalizationSnippet) {
    lines.push(`Personalization note: ${memory.personalizationSnippet}`);
  }

  const recent = memory.observations.slice(-5);
  if (recent.length > 0) {
    lines.push('Recent observations:');
    recent.forEach((obs) => {
      lines.push(`- [${obs.category}] ${obs.content}`);
    });
  }

  return lines.join('\n');
}
