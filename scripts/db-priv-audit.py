#!/usr/bin/env python3
# DB account privilege audit, scoped to shenmian-owned directories only.
# Fixes the original's runaway glob("/data/**", recursive=True):
#   - os.scandir stack walk, prune heavy dirs BEFORE entering
#   - never follow symlinks (stops the explosion and stops hopping into
#     other tenants' trees via shenmian's symlinks)
#   - only descend into dirs still owned by shenmian
#   - only connect to localhost DBs, with his own creds; never print passwords
import os, re, subprocess, pwd

SM = pwd.getpwnam('shenmian').pw_uid
LOCAL_HOSTS = {'127.0.0.1', 'localhost', '::1'}
PRUNE = {'node_modules', '.git', '.venv', 'venv', '__pycache__', '.cache',
         '.next', 'dist', 'build', '.pnpm-store', 'site-packages', '.turbo',
         '.pm2', '.docker', '.npm', '.bun', '.conda'}
MAXFILES = 20000

roots = []
try:
    for e in os.scandir('/data'):
        try:
            st = e.stat(follow_symlinks=False)
        except OSError:
            continue
        if e.is_dir(follow_symlinks=False) and st.st_uid == SM:
            roots.append(e.path)
except OSError:
    pass
if os.path.isdir('/home/shenmian'):
    roots.append('/home/shenmian')

def walk(root):
    stack = [root]
    while stack:
        d = stack.pop()
        try:
            it = os.scandir(d)
        except OSError:
            continue
        with it:
            for e in it:
                name = e.name
                try:
                    if e.is_symlink():
                        continue
                    if e.is_dir(follow_symlinks=False):
                        if name in PRUNE or name.startswith('.cache'):
                            continue
                        try:
                            if e.stat(follow_symlinks=False).st_uid != SM:
                                continue
                        except OSError:
                            continue
                        stack.append(e.path)
                    elif e.is_file(follow_symlinks=False):
                        if name == '.env' or name.startswith('.env'):
                            yield e.path
                except OSError:
                    continue

seen = set()
rows = []
count = 0
truncated = False
for root in roots:
    for f in walk(root):
        count += 1
        if count > MAXFILES:
            truncated = True
            break
        try:
            text = open(f, errors='ignore').read()
        except OSError:
            continue

        def val(k):
            m = re.search(rf'^{k}\s*=\s*(.+)$', text, re.M)
            return m.group(1).strip().strip('"\'') if m else ''

        cands = []
        u = val('POSTGRES_USER'); p = val('POSTGRES_PASSWORD')
        h = val('POSTGRES_HOST') or '127.0.0.1'; po = val('POSTGRES_PORT') or '5432'
        if u and p:
            cands.append((u, p, h, po, val('POSTGRES_DB') or 'postgres'))
        m = re.search(r'^DATABASE_URL\s*=\s*postgres(?:ql)?://([^:\s]+):([^@\s]+)@([^:/\s]+):?(\d+)?/(\w+)', text, re.M)
        if m:
            uu, pp, hh, poo, db = m.groups()
            cands.append((uu, pp, hh, poo or '5432', db))

        for u, p, h, po, db in cands:
            if h not in LOCAL_HOSTS:
                rows.append((f, f'{u}@{h}:{po}/{db}', 'SKIP remote host (not audited)'))
                continue
            key = (u, h, po, db)
            if key in seen:
                continue
            seen.add(key)
            env = dict(PGPASSWORD=p, PGCONNECT_TIMEOUT='5',
                       PATH=os.environ.get('PATH', '/usr/bin:/bin'))
            q = ("select current_user||' super='||rolsuper||' createdb='||rolcreatedb"
                 "||' createrole='||rolcreaterole from pg_roles where rolname=current_user")
            try:
                r = subprocess.run(['psql', '-h', h, '-p', po, '-U', u, '-d', db,
                                    '-w', '-tAc', q],
                                   env=env, capture_output=True, text=True, timeout=8)
                out = (r.stdout or r.stderr).strip().replace('\n', ' ')[:160]
            except Exception as ex:
                out = 'ERR ' + str(ex)[:80]
            rows.append((f, f'{u}@{h}:{po}/{db}', out))
    if truncated:
        break

print(f'roots scanned ({len(roots)}):')
for r in roots:
    print('  ', r)
print(f'env files examined: {count}' + (f'  (TRUNCATED at {MAXFILES})' if truncated else ''))
print('--- findings (password never printed) ---')
for f, conn, res in rows:
    proj = os.path.basename(os.path.dirname(f))
    print(f'{proj:26} {conn:42} -> {res}')
if not rows:
    print('(no local postgres credentials found in shenmian-owned dirs)')
