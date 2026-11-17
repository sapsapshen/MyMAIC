import { NextRequest } from 'next/server';

import {
  checkRateLimit,
  createRequestId,
  getClientIp,
  jsonError,
  jsonSuccess,
} from '@/lib/server/api-utils';
import {
  courseSummaries,
  coursesForProject,
  courseToCurriculum,
  courseToSubjectDraft,
} from '@/lib/courses/adapter';
import { CATALOG_VERIFIED_ON, OPEN_COURSES, findCourse } from '@/lib/courses/catalog';

/**
 * GET /api/courses/open-source
 *
 * Read-only catalogue of the verified GitHub open courses.
 *
 *   ?project=mymaic|sils  rank by that project's relevance
 *   ?min=4                minimum relevance when `project` is set
 *   ?id=<course-id>       return one course with its topic outline
 */
export async function GET(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'courses-open-source', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({
    key: 'courses-open-source',
    identifier: ip,
    limit: 60,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  const { searchParams } = new URL(request.url);
  const projectParam = searchParams.get('project');
  const id = searchParams.get('id');

  if (projectParam && projectParam !== 'sils' && projectParam !== 'mymaic') {
    return jsonError(requestId, 'project must be sils or mymaic', 400, 'INVALID_PROJECT', undefined, logContext);
  }
  // `string` cannot be narrowed by excluding literals, so pin the union explicitly.
  const project: 'sils' | 'mymaic' | null =
    projectParam === 'sils' || projectParam === 'mymaic' ? projectParam : null;

  if (id) {
    const course = findCourse(id);
    if (!course) {
      return jsonError(requestId, `unknown course: ${id}`, 404, 'COURSE_NOT_FOUND', undefined, logContext);
    }
    return jsonSuccess(
      requestId,
      {
        verifiedOn: CATALOG_VERIFIED_ON,
        course: {
          ...courseSummaries([course])[0],
          url: course.url,
          topics: course.topics.map((topic) => ({
            key: topic.key,
            title: topic.title,
            kind: topic.kind,
            objective: topic.objective,
          })),
        },
      },
      200,
      logContext,
    );
  }

  const minimum = Number.parseInt(searchParams.get('min') ?? '4', 10);
  const min = Number.isFinite(minimum) ? Math.min(5, Math.max(1, minimum)) : 4;
  const selected = project
    ? coursesForProject(project, min)
    : OPEN_COURSES;

  return jsonSuccess(
    requestId,
    {
      verifiedOn: CATALOG_VERIFIED_ON,
      project: project ?? 'all',
      min: project ? min : null,
      total: selected.length,
      courses: courseSummaries(selected),
    },
    200,
    logContext,
  );
}

/**
 * POST /api/courses/open-source
 *
 * Build a learning-path draft from one catalogue course WITHOUT persisting it.
 * The caller inspects the draft, then saves it through the existing learning
 * path repository. `mode: "preview"` is the only supported mode on purpose:
 * importing straight to the database would bypass subject ownership checks.
 *
 * Body: { courseId: string, keyPrefix?: "course" | "none" }
 */
export async function POST(request: NextRequest) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'courses-open-source', startMs } as const;
  const ip = getClientIp(request);
  const rate = checkRateLimit({
    key: 'courses-open-source-build',
    identifier: ip,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return jsonError(requestId, 'Too many requests', 429, 'RATE_LIMIT_EXCEEDED', {
      retryAfterSec: rate.retryAfterSec,
    }, logContext);
  }

  let body: { courseId?: unknown; keyPrefix?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonError(requestId, 'Invalid JSON body', 400, 'INVALID_BODY', undefined, logContext);
  }

  const courseId = typeof body.courseId === 'string' ? body.courseId : '';
  const keyPrefix = body.keyPrefix === 'none' ? 'none' : 'course';
  if (!courseId) {
    return jsonError(requestId, 'courseId is required', 400, 'MISSING_COURSE_ID', undefined, logContext);
  }

  const course = findCourse(courseId);
  if (!course) {
    return jsonError(requestId, `unknown course: ${courseId}`, 404, 'COURSE_NOT_FOUND', undefined, logContext);
  }

  const curriculum = courseToCurriculum(course, { keyPrefix });
  return jsonSuccess(
    requestId,
    {
      mode: 'preview',
      verifiedOn: CATALOG_VERIFIED_ON,
      course: courseSummaries([course])[0],
      subject: courseToSubjectDraft(course),
      curriculum,
      attribution: {
        repo: course.repo,
        url: course.url,
        license: course.license,
      },
    },
    200,
    logContext,
  );
}
