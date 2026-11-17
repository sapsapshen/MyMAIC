#!/bin/bash
set -x
TS=$(date +%Y%m%d-%H%M%S)
REL=/data/mymaic/rel-$TS
cd /data/mymaic

echo "=== extract ==="
mkdir -p $REL
tar -xzf mymaic-deploy.tar.gz -C $REL
echo "TAR_EXIT=$?"

echo "=== verify file counts ==="
LISTED=$(tar -tzf mymaic-deploy.tar.gz | grep -vc '/$')
ACTUAL=$(find $REL -type f | wc -l)
echo "listed=$LISTED actual=$ACTUAL"

if [ "$LISTED" != "$ACTUAL" ]; then
  echo "MISMATCH — diffing:"
  tar -tzf mymaic-deploy.tar.gz | grep -v '/$' | sort > /tmp/listed.txt
  find $REL -type f | sed "s|^$REL/||" | sort > /tmp/actual.txt
  comm -23 /tmp/listed.txt /tmp/actual.txt | head -20
fi
echo "REL=$REL" > /tmp/rel-path.txt
cat /tmp/rel-path.txt
