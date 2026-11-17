/**
 * /api/learning-paths/[subjectId] — one subject's full prerequisite graph.
 *
 * Read-only. Mutating a curriculum goes through the teacher-side designer
 * (Phase 2), not from the student workspace, because replacing the prerequisite
 * map underneath a learner mid-progress is a teacher decision.
 */

import { NextRequest } from 'next/server';
import { createRequestId, jsonError, jsonSuccess } from '@/lib/server/api-utils';
import { getRequestSession } from '@/modules/identity';
import { getCurriculumGraph } from '@/lib/server/learning-paths-repo';
import {
  localizeCurriculumGraph,
  resolveContentLanguage,
} from '@/lib/server/i18n/localize-learning-content';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ subjectId: string }> },
) {
  const startMs = Date.now();
  const requestId = createRequestId();
  const logContext = { request, routeKey: 'learning-path-graph', startMs } as const;

  const session = await getRequestSession(request);
  if (!session) {
    return jsonError(requestId, 'Authentication required', 401, 'AUTH_REQUIRED', undefined, logContext);
  }

  const { subjectId } = await context.params;
  if (!subjectId) {
    return jsonError(requestId, 'subjectId is required', 400, 'SUBJECT_ID_REQUIRED', undefined, logContext);
  }

  try {
    const graph = await getCurriculumGraph(subjectId, session.uid);
    if (!graph) {
      // A subject owned by someone else and one that does not exist are
      // deliberately indistinguishable, so the endpoint cannot be used to probe
      // for valid subject ids.
      return jsonError(requestId, 'Subject not found', 404, 'SUBJECT_NOT_FOUND', undefined, logContext);
    }

    // 课程名 + 节点标题是用户内容：按页面语言翻译后再出网。
    const language = resolveContentLanguage(request, session.uid, session.language);
    const localizedGraph = await localizeCurriculumGraph(graph, language);

    return jsonSuccess(requestId, { graph: localizedGraph }, 200, logContext);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load curriculum';
    return jsonError(requestId, message, 500, 'LEARNING_PATH_GRAPH_FAILED', undefined, logContext);
  }
}