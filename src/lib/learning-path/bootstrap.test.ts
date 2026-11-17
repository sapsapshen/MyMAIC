/**
 * Learning Path — classroom bootstrap tests
 *
 * The bootstrap is deterministic on purpose: it is the cold-start path for the
 * student-first integration order, it runs with no LLM available, and it must be
 * re-runnable without churning rows. These tests pin that determinism as well
 * as the structural guarantees the validator relies on.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import type { ClassroomPayload, GeneratedScene } from '@/lib/types';
import {
  curriculumFromClassroom,
  extractConcepts,
  inferNodeKind,
  slugifyNodeKey,
  slugifySubjectSlug,
  stableHash,
  subjectFromClassroom,
} from './bootstrap.ts';
import { validateCurriculum } from './validate.ts';
import type { DraftCurriculumNode } from './schema.ts';

function scene(overrides: Partial<GeneratedScene> = {}): GeneratedScene {
  return {
    id: 'scene_1',
    title: 'Vectors and coordinates',
    summary: 'A vector points somewhere in space.',
    beats: ['A vector has magnitude', 'A vector has direction'],
    ...overrides,
  };
}

function classroom(overrides: Partial<ClassroomPayload> = {}): ClassroomPayload {
  return {
    id: 'cls_1',
    title: 'Linear algebra basics',
    subject: 'Linear Algebra',
    updatedAt: 0,
    sceneCount: 0,
    scenes: [],
    agents: [],
    sources: [],
    ...overrides,
  };
}

// ============================================================
// Slug helpers
// ============================================================

test('slugifyNodeKey lowercases and hyphenates latin titles', () => {
  assert.equal(slugifyNodeKey('Vectors and Coordinates', 's1'), 'vectors-and-coordinates');
});

test('slugifyNodeKey collapses repeated separators and trims edges', () => {
  assert.equal(slugifyNodeKey('  A -- B __ C  ', 's1'), 'a-b-c');
});

test('slugifyNodeKey falls back to the scene id when the title is entirely CJK', () => {
  const key = slugifyNodeKey('向量与坐标', 'scene_42');
  assert.equal(key, 'scene-42');
  assert.match(key, /^[a-z0-9-]+$/);
});

test('slugifyNodeKey falls back to a stable hash when the id carries no digits', () => {
  const key = slugifyNodeKey('向量', 'scene_abc');
  assert.match(key, /^scene-[a-z0-9]+$/);
});

test('slugifyNodeKey output matches the node key pattern in every case', () => {
  const pattern = /^[a-z0-9]+([.-][a-z0-9]+)*$/;
  for (const title of ['A', 'Vectors', '向量与坐标', '!!!', '', 'Row Reduction (RREF)']) {
    assert.match(slugifyNodeKey(title, 'scene_7'), pattern, `failed for: ${title}`);
  }
});

test('slugifyNodeKey truncates very long titles', () => {
  assert.ok(slugifyNodeKey('x'.repeat(500), 's1').length <= 80);
});

test('slugifySubjectSlug handles CJK subject names', () => {
  assert.match(slugifySubjectSlug('线性代数', 'cls_9'), /^subject-9$/);
  assert.equal(slugifySubjectSlug('Linear Algebra', 'cls_9'), 'linear-algebra');
});

test('stableHash is deterministic and differs between inputs', () => {
  assert.equal(stableHash('abc'), stableHash('abc'));
  assert.notEqual(stableHash('abc'), stableHash('abd'));
  assert.match(stableHash('abc'), /^[0-9a-z]+$/);
});

// ============================================================
// Concept extraction
// ============================================================

test('extractConcepts finds latin technical terms and drops stopwords', () => {
  const terms = extractConcepts('A matrix is a rectangular array of the and numbers');
  assert.ok(terms.includes('matrix'));
  assert.ok(terms.includes('rectangular'));
  assert.ok(!terms.includes('the'));
  assert.ok(!terms.includes('and'));
});

test('extractConcepts returns CJK windows when the text has no latin', () => {
  const terms = extractConcepts('向量具有大小和方向两个属性');
  assert.ok(terms.length > 0);
  assert.match(terms[0], /^[\u3400-\u9fff]+$/);
});

test('extractConcepts handles mixed scripts', () => {
  const terms = extractConcepts('线性代数 linear algebra 基础');
  assert.ok(terms.some((t) => /[\u3400-\u9fff]/.test(t)));
  assert.ok(terms.some((t) => /[a-z]/i.test(t)));
});

test('extractConcepts deduplicates case-insensitively', () => {
  const terms = extractConcepts('matrix matrix Matrix');
  assert.equal(terms.filter((t) => t.toLowerCase() === 'matrix').length, 1);
});

test('extractConcepts respects the limit', () => {
  const terms = extractConcepts('alpha beta gamma delta epsilon zeta', 3);
  assert.ok(terms.length <= 3);
});

test('extractConcepts drops single characters and bare numbers', () => {
  const terms = extractConcepts('a b c x 42 123');
  assert.equal(terms.length, 0);
});

test('extractConcepts on empty text returns nothing', () => {
  assert.deepEqual(extractConcepts(''), []);
  assert.deepEqual(extractConcepts('    '), []);
});

// ============================================================
// Node kind inference
// ============================================================

test('inferNodeKind reads exposure as a concept', () => {
  assert.equal(inferNodeKind(scene({ title: 'Definitions', summary: 'Core terminology.' })), 'concept');
});

test('inferNodeKind reads applied examples as practice', () => {
  assert.equal(inferNodeKind(scene({ title: 'Practice: worked example', summary: 'Try this example.' })), 'practice');
});

test('inferNodeKind reads building tasks as lab', () => {
  assert.equal(inferNodeKind(scene({ title: 'Build a matrix library', summary: 'Implement it.' })), 'lab');
});

test('inferNodeKind prefers lab over practice when both signals appear', () => {
  assert.equal(inferNodeKind(scene({ title: 'Project: implement and practice a solver' })), 'lab');
});

test('inferNodeKind reads an explore visual pack as practice', () => {
  assert.equal(
    inferNodeKind(scene({
      title: 'Eigenvalues in the wild',
      summary: 'A scenario walkthrough.',
      visual: { mode: 'explore', headline: '', artDirection: '', atmosphere: '', imagePrompt: '', palette: [], cards: [], exploreQuestions: [] },
    })),
    'practice',
  );
});

test('inferNodeKind recognises Chinese hints', () => {
  assert.equal(inferNodeKind(scene({ title: '实验：实现一个矩阵库' })), 'lab');
  assert.equal(inferNodeKind(scene({ title: '练习：例题讲解' })), 'practice');
});

// ============================================================
// curriculumFromClassroom
// ============================================================

test('an empty classroom degrades with an explanation', () => {
  const result = curriculumFromClassroom(classroom());
  assert.equal(result.degraded, true);
  assert.equal(result.order.length, 0);
  assert.equal(result.depth, 0);
  assert.match(result.notes[0], /no scenes/);
});

test('a single-scene classroom produces one node and degrades', () => {
  const result = curriculumFromClassroom(classroom({ scenes: [scene()], sceneCount: 1 }));
  assert.equal(result.degraded, true);
  assert.equal(result.curriculum.nodes.length, 1);
  assert.equal(result.curriculum.edges.length, 0);
  assert.equal(result.depth, 1);
});

test('a multi-scene classroom produces a connected, valid DAG', () => {
  const scenes = [
    scene({ id: 's1', title: 'Vectors', summary: 'Magnitude and direction.' }),
    scene({ id: 's2', title: 'Matrices', summary: 'Rectangular arrays of numbers.' }),
    scene({ id: 's3', title: 'Determinants', summary: 'A scalar computed from a square matrix.' }),
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 3 }));

  assert.equal(result.degraded, false);
  assert.equal(result.curriculum.nodes.length, 3);
  assert.equal(result.curriculum.edges.length, 2, 'sequential backbone only');
  assert.equal(result.depth, 3);

  const validated = validateCurriculum(result.curriculum.nodes, result.curriculum.edges);
  assert.equal(validated.ok, true, JSON.stringify(validated.issues));
});

test('every bootstrap curriculum passes validation', () => {
  const scenes = [
    scene({ id: 's1', title: 'Vectors', summary: 'Magnitude and direction.', beats: ['Magnitude'] }),
    scene({ id: 's2', title: 'Matrices', summary: 'Arrays of numbers.', beats: ['Rows'] }),
    scene({ id: 's3', title: 'Build a solver', summary: 'Implement Gaussian elimination.', beats: ['Run it'] }),
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 3 }));
  const validated = validateCurriculum(result.curriculum.nodes, result.curriculum.edges);
  assert.equal(validated.ok, true, JSON.stringify(validated.issues));
});

test('a lab node inferred from the classroom always has a practice step', () => {
  const scenes = [
    scene({ id: 's1', title: 'Vectors', summary: 'Magnitude.' }),
    scene({ id: 's2', title: 'Build a matrix solver', summary: 'Implement it.', beats: [] }),
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 2 }));
  const lab = result.curriculum.nodes.find((n) => n.kind === 'lab');
  assert.ok(lab, 'expected a lab node');
  assert.ok(lab!.practice.trim().length > 0);
});

test('lab practice derives from beats when they exist', () => {
  const scenes = [
    scene({ id: 's1', title: 'Vectors', summary: 'Magnitude.' }),
    scene({ id: 's2', title: 'Build a solver', summary: 'Implement.', beats: ['Set up the matrix', 'Run elimination'] }),
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 2 }));
  const lab = result.curriculum.nodes.find((n) => n.kind === 'lab');
  assert.match(lab!.practice, /Set up the matrix/);
});

test('co-reference adds an edge beyond the sequential backbone', () => {
  const scenes = [
    scene({ id: 's1', title: 'Matrix', summary: 'A matrix is a rectangular array of numbers.' }),
    scene({ id: 's2', title: 'Row operations', summary: 'Elementary operations on a matrix.' }),
    scene({ id: 's3', title: 'Gaussian elimination', summary: 'Reduce a matrix using elementary operations.' }),
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 3 }));

  assert.ok(
    result.curriculum.edges.length > 2,
    `expected a co-reference edge, got ${result.curriculum.edges.length}`,
  );

  const validated = validateCurriculum(result.curriculum.nodes, result.curriculum.edges);
  assert.equal(validated.ok, true, JSON.stringify(validated.issues));
});

test('notes explain when no co-reference edges were found', () => {
  const scenes = [
    scene({ id: 's1', title: 'Alpha', summary: 'Completely unrelated content.', beats: [] }),
    scene({ id: 's2', title: 'Beta', summary: 'Nothing in common at all.', beats: [] }),
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 2 }));
  assert.equal(result.degraded, false);
  assert.match(result.notes.join(' '), /linear sequence/);
});

test('the bootstrap is deterministic', () => {
  const scenes = [
    scene({ id: 's1', title: 'Vectors', summary: 'Magnitude and direction.' }),
    scene({ id: 's2', title: 'Matrices', summary: 'Rectangular arrays.' }),
    scene({ id: 's3', title: 'Determinants', summary: 'From a square matrix.' }),
  ];
  const payload = classroom({ scenes, sceneCount: 3 });

  const first = curriculumFromClassroom(payload);
  const second = curriculumFromClassroom(payload);

  assert.deepEqual(first.curriculum, second.curriculum);
  assert.deepEqual(first.order, second.order);
  assert.equal(first.depth, second.depth);
});

test('colliding slugs are disambiguated', () => {
  // Both titles are CJK, so both fall back to a digit-only slug.
  const scenes = [
    scene({ id: 'scene_7', title: '向量' }),
    scene({ id: 'scene_7', title: '坐标' }),
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 2 }));
  const keys = result.curriculum.nodes.map((n) => n.nodeKey);
  assert.equal(new Set(keys).size, keys.length, `keys collided: ${keys}`);
});

test('scene ids are carried onto nodes for classroom linkage', () => {
  const scenes = [
    scene({ id: 's1', title: 'Vectors' }),
    scene({ id: 's2', title: 'Matrices' }),
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 2 }));
  assert.deepEqual(result.curriculum.nodes.map((n) => n.sceneId), ['s1', 's2']);
});

test('research sources become resources of a matching type', () => {
  const payload = classroom({
    scenes: [scene({ id: 's1', title: 'Vectors' }), scene({ id: 's2', title: 'Matrices' })],
    sceneCount: 2,
    sources: [
      { id: 'a', title: '3Blue1Brown', url: 'https://example.com/la', kind: 'video' },
      { id: 'b', title: 'Notes', url: 'https://example.com/notes', kind: 'web' },
      { id: 'c', title: '', url: '', kind: 'web' },
    ],
  });
  const result = curriculumFromClassroom(payload);
  const resources = result.curriculum.nodes[0].resources;
  assert.equal(resources.length, 2);
  assert.equal(resources[0].type, 'video');
  assert.equal(resources[1].type, 'article');
});

test('resources do not break validation when the classroom has none', () => {
  const result = curriculumFromClassroom(classroom({
    scenes: [scene({ id: 's1', title: 'Vectors' }), scene({ id: 's2', title: 'Matrices' })],
    sceneCount: 2,
  }));
  assert.deepEqual(result.curriculum.nodes[0].resources, []);
  const validated = validateCurriculum(result.curriculum.nodes, result.curriculum.edges);
  assert.equal(validated.ok, true, JSON.stringify(validated.issues));
});

test('ordinals follow scene order', () => {
  const scenes = [
    scene({ id: 's1', title: 'One' }),
    scene({ id: 's2', title: 'Two' }),
    scene({ id: 's3', title: 'Three' }),
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 3 }));
  assert.deepEqual(result.curriculum.nodes.map((n: DraftCurriculumNode) => n.ordinal), [0, 1, 2]);
});

test('a classroom with a non-array scenes field degrades instead of throwing', () => {
  const payload = classroom();
  (payload as unknown as { scenes: unknown }).scenes = null;
  const result = curriculumFromClassroom(payload);
  assert.equal(result.degraded, true);
});

// ============================================================
// subjectFromClassroom
// ============================================================

test('subjectFromClassroom derives a slug, name and goal', () => {
  const subject = subjectFromClassroom(classroom({ subject: 'Linear Algebra', title: 'LA basics' }));
  assert.equal(subject.slug, 'linear-algebra');
  assert.equal(subject.name, 'Linear Algebra');
  assert.equal(subject.sourceClassroomId, 'cls_1');
  assert.match(subject.goal, /apply each of them independently/);
});

test('subjectFromClassroom falls back to the title when subject is blank', () => {
  const subject = subjectFromClassroom(classroom({ subject: '   ', title: 'Number theory' }));
  assert.equal(subject.name, 'Number theory');
});

test('subjectFromClassroom always produces a slug matching the subject pattern', () => {
  for (const name of ['线性代数', '!!!', 'A', 'Machine Learning 101', '']) {
    const subject = subjectFromClassroom(classroom({ subject: name }));
    assert.match(subject.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, `bad slug for "${name}": ${subject.slug}`);
  }
});
// ============================================================
// Co-reference term quality
//
// The prerequisite reason is the headline of the Study-Mate contract, so the
// terms quoted in it must be real shared vocabulary. A term that appears in only
// one scene is a fragment of that scene's own title (Chinese extraction works on
// character windows, so "文本任务" yields fragments like "文本任") and cannot
// justify a cross-scene dependency.
// ============================================================

test('a term appearing in only one scene produces no co-reference edge', () => {
  const scenes = [
    { id: 's1', title: 'Introduction to widgets', summary: 'A widget is a part.', beats: [] },
    { id: 's2', title: 'Widgets in practice', summary: 'Assembling widgets.', beats: [] },
    { id: 's3', title: 'Sprocket calibration', summary: 'Sprocket only.', beats: [] },
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 3 }));
  const coRef = result.curriculum.edges.filter((e) => e.reason.includes('relies on'));

  for (const edge of coRef) {
    const term = edge.reason.match(/"relies on "([^"]+)"/)?.[1];
    assert.ok(term, `unparseable reason: ${edge.reason}`);
    const shared = scenes.filter((s) =>
      `${s.title} ${s.summary}`.toLowerCase().includes(term!.toLowerCase()),
    );
    assert.ok(shared.length >= 2, `term "${term}" appears in only ${shared.length} scene`);
  }
});

test('a term genuinely shared across scenes still yields a co-reference edge', () => {
  const scenes = [
    { id: 's1', title: 'Eigenvalues basics', summary: 'An eigenvector is a direction that survives multiplication.', beats: [] },
    { id: 's2', title: 'Diagonalisation', summary: 'Using eigenvectors to change basis.', beats: [] },
    { id: 's3', title: 'Spectral methods', summary: 'Applying the eigenvalue decomposition.', beats: [] },
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 3 }));
  const coRef = result.curriculum.edges.filter((e) => e.reason.includes('relies on'));
  assert.ok(coRef.length > 0, 'expected at least one co-reference edge for shared vocabulary');
});

test('every produced curriculum still passes validation after the filter', () => {
  const scenes = [
    { id: 's1', title: 'Vectors', summary: 'Magnitude and direction of a vector.', beats: [] },
    { id: 's2', title: 'Matrices', summary: 'A rectangular array used to transform a vector.', beats: [] },
    { id: 's3', title: 'Determinants', summary: 'A scalar computed from a matrix.', beats: [] },
  ];
  const result = curriculumFromClassroom(classroom({ scenes, sceneCount: 3 }));
  const validated = validateCurriculum(result.curriculum.nodes, result.curriculum.edges);
  assert.equal(validated.ok, true, JSON.stringify(validated.issues));
});
