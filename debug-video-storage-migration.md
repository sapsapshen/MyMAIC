# Debug Session: video-storage-migration
- **Status**: [RESOLVED]
- **Issue**: User wants project video outputs to live under `/data/mymaic/video`, keeping only the newest 3 videos on disk, and stopping use of `/home` for video storage.

## Reproduction Steps (original behavior)
1. A user submits a video generation task.
2. The task is processed by `local-ppt-video.ts`.
3. The rendered mp4 is written to `os.tmpdir() + '/mymaic/video-generation/outputs/<id>.mp4'` (i.e. `/tmp/mymaic/...`).
4. State JSON is written to `os.tmpdir() + '/mymaic/video-generation/state/<id>.json'`.

## Hypotheses & Verification
| ID | Hypothesis | Verdict |
|----|------------|---------|
| A | `VIDEO_OUTPUT_DIR` only lived on the 50G `/` volume (under `os.tmpdir()`) | Confirmed (`/tmp/mymaic/...`) |
| B | `/home` never actually stored mymaic videos — no need to delete from there | Confirmed (no mymaic mp4s in /home) |
| C | `/data` has 131G free — safe target for video storage | Confirmed |
| D | State JSON can also move to `/data` to keep all video artefacts co-located | Adopted |
| E | API URL `/api/video-generation/output/<id>` must stay (frontend `<video src=...>`) | Confirmed, kept |

## Fix
### Code change
- [src/lib/server/video-task-state.ts](file:///data/mymaic/src/lib/server/video-task-state.ts)
  - Replace `os.tmpdir()` with `/data/mymaic/video`:
    - `VIDEO_BASE_DIR` = `/data/mymaic/video` (env override `MYMAIC_VIDEO_DIR`)
    - `VIDEO_OUTPUT_DIR` = `/data/mymaic/video/outputs`
    - `VIDEO_STATE_DIR` = `/data/mymaic/video/state`
    - `VIDEO_WORK_DIR` = `/data/mymaic/video/work`
  - New `VIDEO_RETENTION` = 3 (env override `MYMAIC_VIDEO_RETENTION`)
  - New `ensureVideoDirectories()` and `pruneOldVideoOutputs({ retain, log })`
- [src/lib/server/local-ppt-video.ts](file:///data/mymaic/src/lib/server/local-ppt-video.ts)
  - `workDir = path.join(VIDEO_WORK_DIR, task.id)` (replaces `VIDEO_TMP_DIR`)
  - On render complete, after `updateTask(...)` call `pruneOldVideoOutputs()` (best-effort).
- [src/lib/server/video-task-status.ts](file:///data/mymaic/src/lib/server/video-task-status.ts)
  - On cold start reconcile, also call `pruneOldVideoOutputs()` (fire-and-forget).

### Directory layout
```
/data/mymaic/video/
├── outputs/   # final mp4 files (oldest pruned when >3)
├── state/     # task state JSON
└── work/      # intermediate per-task scratch (wav, scene folders, remotion bundle)
```

### Retention
- After every successful render: list `*.mp4` in `outputs/`, sort `b.localeCompare(a)` (newest first by lex order of `ppt-<ts>-<rand>` taskId), keep newest 3, `unlink` the rest.
- On cold start, when a recovered task is re-attached, prune is also triggered (so manually restored old videos get cleaned up the next time anyone finishes a new render).

## Validation
### Pre-fix
- 4 fake mp4s created in `/data/mymaic/video/outputs/`:
  - `ppt-1781364000000-aaaa-oldest.mp4`
  - `ppt-1781364100000-bbbb-older.mp4`
  - `ppt-1781364200000-cccc-newer.mp4`
  - `ppt-1781364300000-dddd-newest.mp4`
- `pruneOldVideoOutputs()` run, `RETAIN=3`:
  - REMOVED: `[ 'ppt-1781364000000-aaaa-oldest.mp4' ]`
  - KEPT (3 newest): `newest, newer, older`
  - AFTER: 3 files remain
- Second run on the same 3 files: REMOVED `[]`, KEPT `[]` (idempotent)

### Post-fix
- `npm run build` passes, no TS diagnostics.
- 50G root: `Used 46G 95%` (was 100% before release of temp files).
- `/data`: 132G free, plenty of room for new video dir.
- All mymaic video artefacts now live under `/data/mymaic/video/...`.

## Note
- The 50G root is still tight (95% used) after temp cleanup. The user should consider expanding the disk (e.g. `growpart /dev/vda 1` + `resize2fs /dev/vda1`) before running many video generations.
