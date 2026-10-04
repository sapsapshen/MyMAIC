/**
 * Backfill learning paths from existing classrooms.
 *
 *   npm run db:backfill-learning-paths           # dry run, changes nothing
 *   npm run db:backfill-learning-paths -- --apply
 *
 * Populates `learning_subjects` + `curriculum_nodes` + `curriculum_edges` for
 * classrooms that were generated before the Study-Mate integration existed.
 *
 * ---------------------------------------------------------------------------
 * Why this is a script and not SQL
 * ---------------------------------------------------------------------------
 * A learning subject is only meaningful together with its curriculum, and the
 * curriculum is derived by `curriculumFromClassroom()`. An earlier revision of
 * migration 002 inserted subject rows in SQL on the theory the curriculum could
 * be filled in later; it could not, so it shipped subjects with zero nodes and
 * an invalid slug. Deriving the curriculum is application logic, so the backfill
 * has to be too.
 *
 * ---------------------------------------------------------------------------
 * Idempotency
 * ---------------------------------------------------------------------------
 * Subject and node ids are derived from `(learner_id, slug, node_key)`, and every
 * write is an upsert. Running this twice produces the same rows, so it is safe to
 * re-run after a classroom is regenerated.
 */

import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { curriculumFromClassroom, subjectFromClassroom } from '../src/lib/learning-path/bootstrap.ts';
import { materializeCurriculum, subjectId as deriveSubjectId } from '../src/lib/learning-path/curriculum.ts';
import { validateCurriculum } from '../src/lib/learning-path/validate.ts';
import { SLUG_PATTERN } from '../src/lib/learning-path/schema.ts';

const APPLY = process.argv.includes('--apply');

// Named `databaseUrl`, not `URL`: a `const URL = ...` would shadow the global and
// make the `new URL(...)` below hit the temporal dead zone.
const databaseUrl = readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
  .match(/^DATABASE_URL=(.*)$/m)[1]
  .trim()
  .replace(/^["']|["']$/g, '');

const client = new Client({ connectionString: databaseUrl });
await client.connect();

/**
 * One subject per learner, built from their most recently updated classroom.
 *
 * Matches what the runtime does: `ensureSubject` keys on (learner_id, slug), and
 * all of a learner's classrooms for the same subject share a slug, so the newest
 * classroom wins — which is also the one the UI selects by default.
 */
const { rows: classrooms } = await client.query(`
  SELECT DISTINCT ON (owner_user_id) id, owner_user_id, payload, updated_at
  FROM classrooms
  ORDER BY owner_user_id, updated_at DESC
`);

console.log(
  `scanning ${classrooms.length} learner(s) with classrooms — mode: ${APPLY ? 'APPLY' : 'DRY RUN'}\n`,
);

let applied = 0;

for (const row of classrooms) {
  const payload = row.payload;
  const learnerId = row.owner_user_id;
  const label = `${learnerId.slice(0, 12)}… / ${payload?.subject ?? '(no subject)'}`;

  if (!payload || !Array.isArray(payload.scenes) || payload.scenes.length === 0) {
    console.log(`  SKIP  ${label} — classroom ${row.id} has no scenes`);
    continue;
  }

  const draft = subjectFromClassroom(payload);
  if (!SLUG_PATTERN.test(draft.slug)) {
    console.log(`  SKIP  ${label} — derived slug "${draft.slug}" is not valid`);
    continue;
  }

  const bootstrap = curriculumFromClassroom(payload);
  if (bootstrap.curriculum.nodes.length === 0) {
    console.log(`  SKIP  ${label} — no nodes derivable`);
    continue;
  }

  // Validate the DRAFT, before materializeCurriculum() assigns database ids.
  //
  // validateCurriculum() keys edges on `fromKey`/`toKey`; materialized edges use
  // `fromNodeId`/`toNodeId`. Passing the persisted shape makes every edge look
  // like a self-loop with dangling endpoints, which is exactly what it reported
  // before this was fixed. Validate first, then assign ids.
  const validation = validateCurriculum(
    bootstrap.curriculum.nodes,
    bootstrap.curriculum.edges,
  );

  console.log(
    `  ${validation.ok ? 'OK   ' : 'WARN '} ${label}`,
  );
  console.log(
    `         classroom=${row.id} slug=${draft.slug} ` +
      `nodes=${bootstrap.curriculum.nodes.length} edges=${bootstrap.curriculum.edges.length} depth=${validation.depth}`,
  );
  if (!validation.ok) {
    console.log(`         issues: ${validation.issues.map((i) => `${i.code}(${i.subject ?? '-'})`).join(', ')}`);
    continue;
  }
  for (const note of bootstrap.notes) console.log(`         note: ${note}`);

  if (!APPLY) continue;
  applied += 1;

  const subjectId = deriveSubjectId(learnerId, draft.slug).slice(0, 180);
  const { nodes, edges } = materializeCurriculum({ id: subjectId }, bootstrap.curriculum);

  await client.query(
    `
      INSERT INTO learning_subjects (id, learner_id, slug, name, goal, source, source_classroom_id, degraded)
      VALUES ($1,$2,$3,$4,$5,'classroom_bootstrap',$6,$7)
      ON CONFLICT (learner_id, slug) DO UPDATE SET
        name = EXCLUDED.name,
        goal = EXCLUDED.goal,
        source_classroom_id = EXCLUDED.source_classroom_id,
        degraded = EXCLUDED.degraded,
        updated_at = NOW()
      RETURNING id
    `,
    [subjectId, learnerId, draft.slug, draft.name, draft.goal, payload.id, bootstrap.degraded],
  );

  // Replace the curriculum wholesale: subject + node ids are derived, so learner
  // progress on surviving nodes is preserved by the upsert below.
  const nodeIds = nodes.map((n) => n.id);
  await client.query(
    `DELETE FROM curriculum_nodes WHERE subject_id = $1 AND NOT (id = ANY($2::text[]))`,
    [subjectId, nodeIds],
  );

  for (const node of nodes) {
    await client.query(
      `
        INSERT INTO curriculum_nodes
          (id, subject_id, ordinal, node_key, title, kind, objective, problem,
           concepts, practice, pitfalls, real_world, resources, scene_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::text[],$10,$11::text[],$12,$13::jsonb,$14)
        ON CONFLICT (id) DO UPDATE SET
          ordinal = EXCLUDED.ordinal, title = EXCLUDED.title, kind = EXCLUDED.kind,
          objective = EXCLUDED.objective, problem = EXCLUDED.problem,
          concepts = EXCLUDED.concepts, practice = EXCLUDED.practice,
          pitfalls = EXCLUDED.pitfalls, real_world = EXCLUDED.real_world,
          resources = EXCLUDED.resources, scene_id = EXCLUDED.scene_id,
          updated_at = NOW()
      `,
      [
        node.id, node.subjectId, node.ordinal, node.nodeKey, node.title, node.kind,
        node.objective, node.problem, node.concepts, node.practice, node.pitfalls,
        node.realWorld, JSON.stringify(node.resources), node.sceneId,
      ],
    );
  }

  const edgeIds = edges.map((e) => e.id);
  if (edgeIds.length > 0) {
    await client.query(
      `DELETE FROM curriculum_edges WHERE subject_id = $1 AND NOT (id = ANY($2::text[]))`,
      [subjectId, edgeIds],
    );
  } else {
    await client.query(`DELETE FROM curriculum_edges WHERE subject_id = $1`, [subjectId]);
  }

  for (const edge of edges) {
    await client.query(
      `
        INSERT INTO curriculum_edges (id, subject_id, from_node_id, to_node_id, reason)
        VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (id) DO UPDATE SET reason = EXCLUDED.reason
      `,
      [edge.id, edge.subjectId, edge.fromNodeId, edge.toNodeId, edge.reason],
    );
  }
}

console.log(
  APPLY
    ? `\ndone — populated ${applied} subject(s)`
    : `\ndry run complete — nothing written. Re-run with --apply to persist.`,
);

await client.end();