#!/bin/bash
# Build with a runtime-data guard.
#
# History: runtime JSON state (sessions, profiles, tutor sessions, the companion ledger)
# used to live in .next/standalone/data, which `next build` regenerates. A rebuild on
# 2026-11-17 rolled the day's companion ledger back to the previous day's copy.
# The live store is now .runtime/data (MYMAIC_DATA_DIR, see src/lib/server/runtime-paths.ts),
# and this guard keeps the legacy location intact across builds as a second line of defence.
#
# Usage: bash deploy-build.sh
set -euo pipefail
cd /data/mymaic

TS=$(date +%Y%m%d-%H%M%S)
SNAP="/tmp/mymaic-data-$TS"

if [ -d .next/standalone/data ]; then
  cp -a .next/standalone/data "$SNAP"
  echo "[guard] pre-build snapshot: $SNAP ($(du -sh "$SNAP" | cut -f1))"
else
  echo "[guard] no .next/standalone/data to snapshot"
fi

npm run build

if [ -d "$SNAP" ]; then
  rm -rf .next/standalone/data
  cp -a "$SNAP" .next/standalone/data
  echo "[guard] restored .next/standalone/data from $SNAP"
  rm -rf "$SNAP"
fi

echo "[guard] live data dir should be: ${MYMAIC_DATA_DIR:-/data/mymaic/.runtime/data}"
echo "[guard] done $(date '+%F %T')"
