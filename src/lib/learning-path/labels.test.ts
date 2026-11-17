/**
 * Learning Path — label seam tests
 *
 * This file exists to make a specific upstream failure mode impossible.
 * Study-Mate wrote enum values in Chinese directly into its schemas, templates
 * and CSS class names, which made translating the product a rewrite. Here the
 * enum and the label are separate, so the only drift possible is adding an enum
 * member without labels — and `assertLabelsComplete()` catches exactly that.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MISCONCEPTION_IMPORTANCE_LABELS,
  NODE_KIND_LABELS,
  NODE_KIND_SURFACE,
  NODE_STATUS_LABELS,
  NODE_STATUS_TONE,
  PRACTICE_KIND_LABELS,
  PRACTICE_TIER_LABELS,
  PRACTICE_VERDICT_LABELS,
  RESOURCE_TYPE_LABELS,
  SUBJECT_SOURCE_LABELS,
  SUBJECT_STATUS_LABELS,
  assertLabelsComplete,
  misconceptionImportanceLabel,
  nodeKindLabel,
  nodeStatusLabel,
  nodeStatusTone,
  practiceKindLabel,
  practiceTierLabel,
  practiceVerdictLabel,
  resourceTypeLabel,
  subjectSourceLabel,
  subjectStatusLabel,
} from './labels.ts';
import {
  MISCONCEPTION_IMPORTANCE,
  NODE_KINDS,
  NODE_STATUSES,
  PRACTICE_KINDS,
  PRACTICE_TIERS,
  PRACTICE_VERDICTS,
  RESOURCE_TYPES,
  SUBJECT_SOURCES,
  SUBJECT_STATUSES,
} from './schema.ts';
import type { UiLanguage } from '@/lib/i18n';
import { assertCopyComplete, guidedLearningCopy } from './copy.ts';

const LANGUAGES: UiLanguage[] = ['zh-CN', 'en-US', 'es-ES'];

// ============================================================
// Completeness
// ============================================================

test('every enum member has a label in all three languages', () => {
  const problems = assertLabelsComplete();
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('all label tables cover exactly the declared enum members', () => {
  assert.deepEqual(Object.keys(NODE_STATUS_LABELS['en-US']).sort(), [...NODE_STATUSES].sort());
  assert.deepEqual(Object.keys(NODE_KIND_LABELS['en-US']).sort(), [...NODE_KINDS].sort());
  assert.deepEqual(Object.keys(PRACTICE_TIER_LABELS['en-US']).sort(), [...PRACTICE_TIERS].sort());
  assert.deepEqual(Object.keys(PRACTICE_KIND_LABELS['en-US']).sort(), [...PRACTICE_KINDS].sort());
  assert.deepEqual(Object.keys(PRACTICE_VERDICT_LABELS['en-US']).sort(), [...PRACTICE_VERDICTS].sort());
  assert.deepEqual(
    Object.keys(MISCONCEPTION_IMPORTANCE_LABELS['en-US']).sort(),
    [...MISCONCEPTION_IMPORTANCE].sort(),
  );
  assert.deepEqual(Object.keys(SUBJECT_STATUS_LABELS['en-US']).sort(), [...SUBJECT_STATUSES].sort());
  assert.deepEqual(Object.keys(SUBJECT_SOURCE_LABELS['en-US']).sort(), [...SUBJECT_SOURCES].sort());
  assert.deepEqual(Object.keys(RESOURCE_TYPE_LABELS['en-US']).sort(), [...RESOURCE_TYPES].sort());
});

test('no label is blank in any language', () => {
  const tables = [
    NODE_STATUS_LABELS, NODE_KIND_LABELS, PRACTICE_TIER_LABELS, PRACTICE_KIND_LABELS,
    PRACTICE_VERDICT_LABELS, MISCONCEPTION_IMPORTANCE_LABELS, SUBJECT_STATUS_LABELS,
    SUBJECT_SOURCE_LABELS, RESOURCE_TYPE_LABELS,
  ] as Array<Record<string, Record<string, string>>>;

  for (const table of tables) {
    for (const language of Object.keys(table)) {
      for (const [key, value] of Object.entries(table[language])) {
        assert.ok(value.trim().length > 0, `${language}/${key} is blank`);
      }
    }
  }
});

test('every status and kind has a tone and a surface token', () => {
  for (const status of NODE_STATUSES) assert.ok(NODE_STATUS_TONE[status], status);
  for (const kind of NODE_KINDS) assert.ok(NODE_KIND_SURFACE[kind], kind);
});

test('tone tokens are distinct so the UI can style them independently', () => {
  const tones = new Set(NODE_STATUSES.map((s) => NODE_STATUS_TONE[s]));
  assert.equal(tones.size, NODE_STATUSES.length);
});

test('every tone token is a lp-tone- class', () => {
  for (const status of NODE_STATUSES) {
    assert.match(NODE_STATUS_TONE[status], /^lp-tone-[a-z-]+$/);
  }
});

// ============================================================
// Porting rule: enums stay English
// ============================================================

test('canonical enum values are ascii only', () => {
  const allEnums = [
    ...NODE_STATUSES, ...NODE_KINDS, ...PRACTICE_TIERS, ...PRACTICE_KINDS,
    ...PRACTICE_VERDICTS, ...MISCONCEPTION_IMPORTANCE, ...SUBJECT_STATUSES,
    ...SUBJECT_SOURCES, ...RESOURCE_TYPES,
  ];
  for (const value of allEnums) {
    assert.ok(!/[^\x20-\x7E]/.test(value), `non-ascii enum value: ${value}`);
  }
});

test('only the zh-CN tables contain CJK', () => {
  const hasCjk = (value: string) => /[\u3400-\u9fff]/.test(value);
  const tables = [NODE_STATUS_LABELS, PRACTICE_VERDICT_LABELS, NODE_KIND_LABELS] as Array<
    Record<string, Record<string, string>>
  >;

  for (const table of tables) {
    for (const [language, entries] of Object.entries(table)) {
      for (const [key, value] of Object.entries(entries)) {
        if (language === 'zh-CN') continue;
        assert.equal(hasCjk(value), false, `${language}/${key} leaks CJK: ${value}`);
      }
    }
  }
});

// ============================================================
// Accessors
// ============================================================

test('accessors resolve per language', () => {
  assert.equal(nodeStatusLabel('zh-CN', 'not_started'), '未开始');
  assert.equal(nodeStatusLabel('en-US', 'not_started'), 'Not started');
  assert.equal(nodeStatusLabel('es-ES', 'needs_review'), 'Necesita repaso');
});

test('accessors fall back to english for an unknown language', () => {
  assert.equal(nodeStatusLabel('fr-FR' as UiLanguage, 'learning'), 'Learning');
  assert.equal(nodeKindLabel('fr-FR' as UiLanguage, 'lab'), 'Lab');
  assert.equal(practiceVerdictLabel('fr-FR' as UiLanguage, 'pass'), 'Pass');
});

test('every accessor resolves for every enum member', () => {
  for (const language of LANGUAGES) {
    for (const status of NODE_STATUSES) assert.ok(nodeStatusLabel(language, status));
    for (const kind of NODE_KINDS) assert.ok(nodeKindLabel(language, kind));
    for (const tier of PRACTICE_TIERS) assert.ok(practiceTierLabel(language, tier));
    for (const kind of PRACTICE_KINDS) assert.ok(practiceKindLabel(language, kind));
    for (const verdict of PRACTICE_VERDICTS) assert.ok(practiceVerdictLabel(language, verdict));
    for (const value of MISCONCEPTION_IMPORTANCE) assert.ok(misconceptionImportanceLabel(language, value));
    for (const value of SUBJECT_STATUSES) assert.ok(subjectStatusLabel(language, value));
    for (const value of SUBJECT_SOURCES) assert.ok(subjectSourceLabel(language, value));
    for (const value of RESOURCE_TYPES) assert.ok(resourceTypeLabel(language, value));
    assert.ok(nodeStatusTone('learning'));
  }
});

test('tier labels carry the cognitive level, not just the number', () => {
  for (const language of LANGUAGES) {
    assert.notEqual(practiceTierLabel(language, 'L1'), 'L1');
    assert.notEqual(practiceTierLabel(language, 'L4'), 'L4');
  }
});

test('node kind surfaces map to existing MyMAIC surfaces', () => {
  assert.deepEqual(NODE_KIND_SURFACE, { concept: 'scene', practice: 'quiz', lab: 'pbl' });
});
// ============================================================
// UI copy completeness
// ============================================================

test('every UI string is translated in all three languages', () => {
  const problems = assertCopyComplete();
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('guidedLearningCopy resolves per language and falls back to english', () => {
  assert.equal(guidedLearningCopy('zh-CN').panelTitle, '学习路径');
  assert.equal(guidedLearningCopy('es-ES').panelTitle, 'Ruta de aprendizaje');
  assert.equal(guidedLearningCopy('fr-FR' as UiLanguage).panelTitle, 'Learning path');
});

test('depthValue pluralises in every language', () => {
  for (const language of LANGUAGES) {
    const { depthValue } = guidedLearningCopy(language);
    assert.notEqual(depthValue(1, 1), depthValue(3, 4), `no pluralisation in ${language}`);
  }
});

test('the three languages are genuinely different, not copies', () => {
  const zh = guidedLearningCopy('zh-CN');
  const en = guidedLearningCopy('en-US');
  const es = guidedLearningCopy('es-ES');
  assert.notEqual(zh.panelBody, en.panelBody);
  assert.notEqual(es.panelBody, en.panelBody);
  assert.notEqual(zh.ledgerLabel, es.ledgerLabel);
});

test('no UI string leaks a Study-Mate enum key', () => {
  // The canonical enums are internal identifiers. If one appears in user-facing
  // copy it means a label lookup was bypassed.
  const leaks: string[] = [];
  for (const language of LANGUAGES) {
    const table = guidedLearningCopy(language) as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(table)) {
      if (typeof value !== 'string') continue;
      for (const enumValue of [
        'not_started', 'initial_understanding', 'can_apply_independently',
        'needs_review', 'project_verified', 'partial_pass', 'evidence_check',
      ]) {
        if (value.includes(enumValue)) leaks.push(`${language}.${key} -> ${enumValue}`);
      }
    }
  }
  assert.deepEqual(leaks, []);
});
