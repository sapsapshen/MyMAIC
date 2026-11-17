import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { generatedCurriculumSchema, NODE_KEY_PATTERN } from '../learning-path/schema.ts';
import { validateCurriculum } from '../learning-path/validate.ts';
import {
  courseSummaries,
  courseToCurriculum,
  courseToSubjectDraft,
  coursesForProject,
  coursesToCurriculum,
} from './adapter.ts';
import { findCourse, OPEN_COURSES, OPEN_COURSE_IDS } from './catalog.ts';

/** The schema consumes `key`; drafts use `nodeKey`. This is the only mapping. */
function toGenerated(draft: ReturnType<typeof courseToCurriculum>) {
  return {
    nodes: draft.nodes.map(({ nodeKey, sceneId, ...rest }) => ({
      key: nodeKey,
      ...rest,
      // generatedNodeSchema accepts an omitted sceneId, not an explicit null.
      ...(sceneId ? { sceneId } : {}),
    })),
    edges: draft.edges.map(({ fromKey, toKey, reason }) => ({
      from: fromKey,
      to: toKey,
      reason,
    })),
  };
}

describe('open course catalogue', () => {
  it('keeps the eight verified ids aligned with the SILS catalogue', () => {
    assert.deepEqual([...OPEN_COURSE_IDS].sort(), [
      'dair-prompt-guide',
      'datawhale-hello-agents',
      'datawhale-self-llm',
      'hf-agents-course',
      'mlabonne-llm-course',
      'ms-agents-beginners',
      'ms-genai-beginners',
      'ms-mcp-beginners',
    ]);
  });

  it('only references GitHub https repositories and declares a license', () => {
    for (const course of OPEN_COURSES) {
      assert.match(course.url, /^https:\/\/github\.com\//, course.id);
      assert.ok(course.license.trim().length > 0, `${course.id} has no license`);
      assert.ok(course.topics.length >= 2, `${course.id} needs at least two topics`);
      assert.ok(course.relevance.sils >= 1 && course.relevance.sils <= 5);
      assert.ok(course.relevance.mymaic >= 1 && course.relevance.mymaic <= 5);
    }
  });

  it('gives every topic a valid key and a runnable practice step', () => {
    for (const course of OPEN_COURSES) {
      for (const topic of course.topics) {
        assert.match(topic.key, NODE_KEY_PATTERN, `${course.id}/${topic.key}`);
        assert.ok(topic.objective.trim().length >= 8, `${course.id}/${topic.key} objective too short`);
        assert.ok(topic.practice.trim().length > 0, `${course.id}/${topic.key} has no practice`);
        assert.ok(topic.concepts.length > 0, `${course.id}/${topic.key} has no concepts`);
      }
    }
  });

  it('finds a course by id and returns undefined for unknowns', () => {
    assert.equal(findCourse('ms-agents-beginners')?.repo, 'microsoft/ai-agents-for-beginners');
    assert.equal(findCourse('does-not-exist'), undefined);
  });
});

describe('courseToCurriculum', () => {
  it('produces a curriculum that passes full validation for every course', () => {
    for (const course of OPEN_COURSES) {
      const draft = courseToCurriculum(course);
      const result = validateCurriculum(draft.nodes, draft.edges);
      assert.ok(result.ok, `${course.id}: ${JSON.stringify(result.issues)}`);
      assert.equal(draft.nodes.length, course.topics.length);
      assert.equal(result.order.length, draft.nodes.length);
      assert.ok(result.depth >= 1, `${course.id} has no prerequisite depth`);
    }
  });

  it('passes the LLM-boundary zod schema', () => {
    for (const course of OPEN_COURSES) {
      const parsed = generatedCurriculumSchema.safeParse(toGenerated(courseToCurriculum(course)));
      assert.ok(parsed.success, `${course.id}: ${parsed.success ? '' : parsed.error.message}`);
    }
  });

  it('carries repository and license attribution on every node', () => {
    for (const course of OPEN_COURSES) {
      for (const node of courseToCurriculum(course).nodes) {
        assert.equal(node.resources.length, 1);
        const resource = node.resources[0];
        assert.equal(resource.url, course.url);
        assert.ok(resource.title.includes(course.repo));
        assert.ok(resource.title.includes(course.license));
        assert.equal(resource.type, 'official_doc');
      }
    }
  });

  it('prefixes keys by course id by default and keeps raw keys on request', () => {
    const course = findCourse('ms-agents-beginners');
    assert.ok(course);

    const prefixed = courseToCurriculum(course).nodes.map((node) => node.nodeKey);
    assert.ok(prefixed.every((key) => key.startsWith('ms-agents-beginners.')));
    assert.match(prefixed[0], NODE_KEY_PATTERN);

    const raw = courseToCurriculum(course, { keyPrefix: 'none' }).nodes.map((node) => node.nodeKey);
    assert.deepEqual(raw, course.topics.map((topic) => topic.key));
  });

  it('keeps every edge justified in a full sentence', () => {
    for (const edge of coursesToCurriculum().edges) {
      assert.ok(edge.reason.trim().length >= 8, `${edge.fromKey}->${edge.toKey}`);
      assert.notEqual(edge.fromKey, edge.toKey);
    }
  });

  it('rejects a catalogue with an unknown dependency', () => {
    const course = findCourse('ms-genai-beginners');
    assert.ok(course);
    const broken = {
      ...course,
      topics: [
        { ...course.topics[0], dependsOn: ['missing-topic'] },
        course.topics[1],
      ],
    };
    assert.throws(() => courseToCurriculum(broken), /unknown topic/);
  });

  it('rejects duplicate topic keys', () => {
    const course = findCourse('mlabonne-llm-course');
    assert.ok(course);
    const broken = {
      ...course,
      topics: [course.topics[0], { ...course.topics[1], key: course.topics[0].key }],
    };
    assert.throws(() => courseToCurriculum(broken), /duplicate topic key/);
  });
});

describe('coursesToCurriculum', () => {
  it('merges the whole catalogue into one valid, acyclic curriculum', () => {
    const merged = coursesToCurriculum();
    const result = validateCurriculum(merged.nodes, merged.edges);
    assert.ok(result.ok, JSON.stringify(result.issues));
    assert.equal(merged.nodes.length, OPEN_COURSES.reduce((sum, c) => sum + c.topics.length, 0));
    assert.equal(new Set(merged.nodes.map((n) => n.nodeKey)).size, merged.nodes.length);
    assert.equal(new Set(merged.nodes.map((n) => n.ordinal)).size, merged.nodes.length);
    assert.ok(merged.nodes.length <= 60, 'generatedCurriculumSchema caps nodes at 60');
  });

  it('keeps the merged draft inside the zod node cap', () => {
    const parsed = generatedCurriculumSchema.safeParse(toGenerated(coursesToCurriculum()));
    assert.ok(parsed.success, parsed.success ? '' : parsed.error.message);
  });
});

describe('subject and selection helpers', () => {
  it('derives a slug that matches the project SLUG_PATTERN', () => {
    for (const course of OPEN_COURSES) {
      const subject = courseToSubjectDraft(course);
      assert.match(subject.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
      assert.equal(subject.slug, course.id);
      assert.equal(subject.sourceClassroomId, null);
      assert.ok(subject.goal.includes(course.repo));
    }
  });

  it('ranks courses for each project by relevance', () => {
    const sils = coursesForProject('sils', 4);
    const mymaic = coursesForProject('mymaic', 4);
    assert.ok(sils.length >= 5);
    assert.ok(mymaic.length >= 4);
    for (const list of [sils, mymaic]) {
      const scores = list.map((course) => course.relevance[list === sils ? 'sils' : 'mymaic']);
      assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
    }
    assert.ok(sils.some((course) => course.id === 'ms-mcp-beginners'));
    assert.ok(mymaic.some((course) => course.id === 'dair-prompt-guide'));
  });

  it('summarises without leaking topic prose', () => {
    const summaries = courseSummaries();
    assert.equal(summaries.length, OPEN_COURSES.length);
    const first = summaries[0];
    assert.ok(first.topicCount >= 2);
    assert.equal('topics' in first, false);
  });
});
