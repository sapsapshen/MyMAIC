import { createRequestId, jsonSuccess } from '@/lib/server/api-utils';
import { query } from '@/modules/kernel';
import type { ClassroomPayload } from '@/lib/types';

interface ClassroomRow {
  payload: ClassroomPayload;
}

export async function GET() {
  const requestId = createRequestId();
  const result = await query<ClassroomRow>(
    `
      SELECT payload
      FROM classrooms
      WHERE payload->'generatedVideo' IS NOT NULL
        AND COALESCE(payload->'generatedVideo'->>'outputUrl', '') <> ''
      ORDER BY updated_at DESC
      LIMIT 12
    `,
  );

  const videos = result.rows
    .map(({ payload }) => {
      const generatedVideo = payload.generatedVideo;
      if (!generatedVideo?.outputUrl) return null;
      return {
        ...generatedVideo,
        displayTitle: payload.title || generatedVideo.classroomTitle,
        subject: payload.subject,
        previewText: payload.scenes?.[0]?.summary,
        sceneCount: payload.sceneCount,
      };
    })
    .filter(Boolean);

  return jsonSuccess(requestId, { videos }, 200);
}
