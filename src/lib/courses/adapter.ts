/**
 * Adapter: GitHub open courses -> MyMAIC learning-path drafts.
 *
 * The adapter is deliberately pure and deterministic: same catalogue in, same
 * curriculum out. No network, no LLM, no database. Callers persist the result
 * through the existing `saveCurriculum` / `materializeCurriculum` path, which
 * keeps this integration outside the generation critical path.
 *
 * Attribution is structural, not cosmetic: every node carries a resource whose
 * title includes the repository and its SPDX license, so a curriculum exported
 * or copied to another surface still names its upstream.
 */

import {
  NODE_KEY_PATTERN,
  type CurriculumResource,
  type DraftCurriculum,
  type DraftCurriculumEdge,
  type DraftCurriculumNode,
} from '../learning-path/schema.ts';
import { OPEN_COURSES, type CourseTopic, type OpenCourse } from './catalog.ts';

/** Used when a topic does not declare its own pitfalls. */
export const DEFAULT_PITFALLS: readonly string[] = [
  'Copying the upstream example without replacing its data with your own',
  'Skipping verification because the demo output looked correct',
];

export interface CourseImportOptions {
  /**
   * `course` (default) prefixes node keys with the course id, making keys
   * collision-free when several courses are imported into one subject.
   * `none` keeps the raw topic keys, which is what a single-course subject
   * wants for readable URLs.
   */
  keyPrefix?: 'course' | 'none';
}

export interface CourseSubjectDraft {
  slug: string;
  name: string;
  goal: string;
  sourceClassroomId: null;
}

function prefixKey(course: OpenCourse, key: string, mode: CourseImportOptions['keyPrefix']): string {
  return mode === 'none' ? key : `${course.id}.${key}`;
}

function resourceFor(course: OpenCourse): CurriculumResource {
  return {
    title: `${course.name} — ${course.repo} (${course.license})`,
    url: course.url,
    type: 'official_doc',
  };
}

function topicTitle(course: OpenCourse, key: string): string {
  const topic = course.topics.find((candidate) => candidate.key === key);
  return topic?.title ?? key;
}

function edgesFor(
  course: OpenCourse,
  mode: CourseImportOptions['keyPrefix'],
): DraftCurriculumEdge[] {
  const edges: DraftCurriculumEdge[] = [];
  for (const topic of course.topics) {
    for (const dependency of topic.dependsOn ?? []) {
      edges.push({
        fromKey: prefixKey(course, dependency, mode),
        toKey: prefixKey(course, topic.key, mode),
        reason:
          `"${topicTitle(course, dependency)}" supplies the prerequisite concepts that ` +
          `"${topic.title}" builds on in ${course.name}.`,
      });
    }
  }
  return edges;
}

/**
 * Convert one course into a draft curriculum.
 *
 * Throws on catalogue defects (bad key, duplicate key, unknown dependency)
 * instead of emitting a curriculum that would fail validation later: a silent
 * bad draft is harder to diagnose than a loud catalogue error.
 */
export function courseToCurriculum(
  course: OpenCourse,
  options: CourseImportOptions = {},
): DraftCurriculum {
  const mode = options.keyPrefix ?? 'course';
  const seen = new Set<string>();

  for (const topic of course.topics) {
    if (!NODE_KEY_PATTERN.test(topic.key)) {
      throw new Error(`course ${course.id}: topic key "${topic.key}" is not a valid node key`);
    }
    if (seen.has(topic.key)) {
      throw new Error(`course ${course.id}: duplicate topic key "${topic.key}"`);
    }
    seen.add(topic.key);
  }

  for (const topic of course.topics) {
    for (const dependency of topic.dependsOn ?? []) {
      if (!seen.has(dependency)) {
        throw new Error(
          `course ${course.id}: topic "${topic.key}" depends on unknown topic "${dependency}"`,
        );
      }
    }
  }

  const sharedResource = resourceFor(course);

  const nodes: DraftCurriculumNode[] = course.topics.map((topic, index) => ({
    nodeKey: prefixKey(course, topic.key, mode),
    ordinal: index,
    title: topic.title,
    kind: topic.kind,
    objective: topic.objective,
    problem: `Apply "${topic.title}" to a real classroom: ${topic.objective}`,
    concepts: topic.concepts,
    practice: topic.practice,
    pitfalls: topic.pitfalls ?? [...DEFAULT_PITFALLS],
    realWorld:
      `Used when building ${course.name} based classrooms. ` +
      `Upstream: ${course.repo} (${course.license}).`,
    // Each node repeats the attribution resource so no node is orphaned from
    // its source after a partial export.
    resources: [sharedResource],
    sceneId: null,
  }));

  return { nodes, edges: edgesFor(course, mode) };
}

/**
 * Merge several courses into one draft curriculum.
 *
 * Cross-course edges are intentionally NOT invented: relevance scores are an
 * editorial signal, not a prerequisite proof, and the validator rejects edges
 * that cannot be justified in one sentence. Each course therefore contributes a
 * connected subgraph.
 */
export function coursesToCurriculum(
  courses: readonly OpenCourse[] = OPEN_COURSES,
): DraftCurriculum {
  const nodes: DraftCurriculumNode[] = [];
  const edges: DraftCurriculumEdge[] = [];

  courses.forEach((course, courseIndex) => {
    const draft = courseToCurriculum(course, { keyPrefix: 'course' });
    // Keep ordinals globally unique and in catalogue order.
    const offset = nodes.length;
    nodes.push(
      ...draft.nodes.map((node, index) => ({
        ...node,
        ordinal: offset + index,
      })),
    );
    edges.push(...draft.edges);
    // courseIndex is deliberately unused today; keeping it documents that the
    // merge order is the catalogue order.
    void courseIndex;
  });

  return { nodes, edges };
}

/** Subject metadata for a single-course import. */
export function courseToSubjectDraft(course: OpenCourse): CourseSubjectDraft {
  return {
    slug: course.id,
    name: course.name,
    goal:
      `Work through ${course.name} (${course.repo}, ${course.license}) and be able to ` +
      'apply each topic independently in a classroom.',
    sourceClassroomId: null,
  };
}

/** Compact view for catalogue UIs; no topic prose. */
export interface CourseSummary {
  id: string;
  name: string;
  repo: string;
  url: string;
  license: string;
  lessons: string;
  languages: string;
  relevance: { sils: number; mymaic: number };
  audience: OpenCourse['audience'];
  silsChapters: number[];
  topicCount: number;
}

export function courseSummaries(courses: readonly OpenCourse[] = OPEN_COURSES): CourseSummary[] {
  return courses.map((course) => ({
    id: course.id,
    name: course.name,
    repo: course.repo,
    url: course.url,
    license: course.license,
    lessons: course.lessons,
    languages: course.languages,
    relevance: course.relevance,
    audience: course.audience,
    silsChapters: course.silsChapters,
    topicCount: course.topics.length,
  }));
}

/** Highest-relevance courses for one project, used by import pickers. */
export function coursesForProject(
  project: 'sils' | 'mymaic',
  minimum = 4,
  courses: readonly OpenCourse[] = OPEN_COURSES,
): OpenCourse[] {
  return courses
    .filter((course) => course.relevance[project] >= minimum)
    .toSorted((a, b) => b.relevance[project] - a.relevance[project]);
}

export type { CourseTopic, OpenCourse };
