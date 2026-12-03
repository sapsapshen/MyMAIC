#!/bin/bash
# Deploy: swap code in-place, install, build, pm2 restart. Logs to /data/mymaic/deploy.log
exec >> /data/mymaic/deploy.log 2>&1
LOCK=/tmp/mymaic-deploy.lock
[ -f $LOCK ] && { echo "deploy already running"; exit 1; }
touch $LOCK
trap "rm -f $LOCK" EXIT

set -e
TS=$(date +%Y%m%d-%H%M%S)
REL=/data/mymaic/rel-$TS
cd /data/mymaic

echo "===== DEPLOY $TS ====="

echo "--- 1. extract"
mkdir -p $REL
tar -xzf /data/mymaic/mymaic-deploy.tar.gz -C $REL
LISTED=$(tar -tzf /data/mymaic/mymaic-deploy.tar.gz | grep -vc '/$')
ACTUAL=$(find $REL -type f | wc -l)
echo "extract listed=$LISTED actual=$ACTUAL"
[ "$LISTED" = "$ACTUAL" ] || { echo "FATAL: extraction incomplete"; exit 1; }

echo "--- 2. move runtime into new release"
# NOTE: `db/` is intentionally NOT moved. It holds only versioned SQL migrations
# (source), and moving it here would rm -rf the freshly-extracted $REL/db and
# silently drop any new migration file added in this release.
for d in node_modules data .uploads logs .pm2 .runtime; do
  if [ -d "$d" ]; then rm -rf "$REL/$d"; mv "$d" $REL/; fi
done
# runtime tmp dirs must exist even on a fresh box (TMPDIR points here)
mkdir -p "$REL/.runtime/system-tmp" "$REL/.runtime/video-generation"
for f in .env.local .env.production; do
  [ -f "$f" ] && rm -f "$REL/$f" && mv "$f" $REL/
done
ls -d $REL/node_modules $REL/data $REL/db $REL/.env.local $REL/.env.production

echo "--- 3. stop pm2 app"
pm2 stop mymaic 2>/dev/null || true

echo "--- 4. remove old code (in place) and promote release"
find . -maxdepth 1 -mindepth 1 \
  ! -name "rel-$TS" \
  ! -name 'mymaic-deploy.tar.gz' \
  ! -name 'deploy-run.sh' \
  ! -name 'deploy-extract.sh' \
  ! -name 'deploy-step1.sh' \
  ! -name 'deploy.log' \
  -exec rm -rf {} +
for f in $REL/* $REL/.[!.]*; do mv "$f" .; done
rmdir $REL

echo "--- 5. npm install"
cd /data/mymaic
npm install --no-audit --no-fund 2>&1 | tail -3

echo "--- 5b. db migrate"
ls db/migrations/
node --env-file=.env.local scripts/db-migrate.mjs 2>&1 | tail -10 || {
  echo "FATAL: db:migrate failed"; exit 1;
}

echo "--- 6. build (via deploy-build.sh data guard)"
bash /data/mymaic/deploy-build.sh

echo "--- 7. pm2 start"
pm2 delete mymaic 2>/dev/null || true
pm2 start /data/mymaic/ecosystem.config.js
sleep 6

echo "--- 8. health check"
sleep 4
CODE=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8881/ || echo fail)
echo "HTTP / -> $CODE"
grep -c 'icon.png' /data/mymaic/src/components/site-logo.tsx
grep '"build"' /data/mymaic/package.json | head -1

echo "===== DONE $TS ====="
