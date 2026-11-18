// 独立核对 GitHub 仓库的分支合并与删除（不依赖交付方自述）。
//   node qa/verify-branches.mjs baseline <owner/repo>   # 合并前抓基线
//   node qa/verify-branches.mjs verify   <owner/repo>   # 合并+删分支后核对
// 退出码 0 = 全过；1 = 有失败。
import fs from 'node:fs';
import path from 'node:path';

const [, , mode, repo] = process.argv;
if (!mode || !repo) { console.error('usage: node qa/verify-branches.mjs <baseline|verify> <owner/repo>'); process.exit(2); }
const API = 'https://api.github.com';
const H = { 'User-Agent': 'qa-verify', Accept: 'application/vnd.github+json' };
const slug = repo.replace('/', '__');
const BASE_FILE = path.join('qa', `branches-baseline-${slug}.json`);
const dir = 'qa';
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

const get = async (p) => {
  const r = await fetch(API + p, { headers: H });
  if (!r.ok) throw new Error(`${p} -> ${r.status} ${await r.text()}`);
  return r.json();
};

async function snapshot() {
  const branches = [];
  for (let page = 1; ; page++) {
    const chunk = await get(`/repos/${repo}/branches?per_page=100&page=${page}`);
    for (const b of chunk) branches.push({ name: b.name, sha: b.commit.sha });
    if (chunk.length < 100) break;
  }
  const repoInfo = await get(`/repos/${repo}`);
  const main = branches.find(b => b.name === repoInfo.default_branch) || null;
  const tree = await get(`/repos/${repo}/git/trees/${main.sha}?recursive=1`);
  const files = tree.tree.filter(t => t.type === 'blob').length;
  return { at: new Date().toISOString(), repo, defaultBranch: repoInfo.default_branch, branches, mainSha: main ? main.sha : null, files, treeTruncated: !!tree.truncated };
}

const results = [];
const rec = (id, desc, ok, expected, actual) => {
  results.push({ id, desc, ok, expected, actual });
  console.log(`${ok ? '✓' : '✗'} ${id} ${ok ? 'PASS' : 'FAIL'}  ${desc}`);
  if (!ok) console.log(`    expected: ${expected}\n    actual  : ${actual}`);
};

if (mode === 'baseline') {
  const snap = await snapshot();
  fs.writeFileSync(BASE_FILE, JSON.stringify(snap, null, 2));
  console.log(`baseline saved: ${BASE_FILE}`);
  console.log(`repo=${snap.repo} default=${snap.defaultBranch} main=${snap.mainSha} files=${snap.files} truncated=${snap.treeTruncated}`);
  for (const b of snap.branches) console.log(`  ${b.sha}  ${b.name}`);
  process.exit(0);
}

// verify
const base = JSON.parse(fs.readFileSync(BASE_FILE, 'utf8'));
const now = await snapshot();
console.log(`repo=${now.repo} default=${now.defaultBranch} main=${now.mainSha} files=${now.files}`);

const remaining = now.branches.map(b => b.name);
const expectedRemaining = [base.defaultBranch];
rec('BR-01', `只剩 main（${base.defaultBranch}）`,
  remaining.length === 1 && remaining[0] === base.defaultBranch,
  JSON.stringify(expectedRemaining), JSON.stringify(remaining));

// 每个原分支 SHA 都是 main 的祖先：compare(base...main) 的 status 为 behind/identical 即可
const nonMain = base.branches.filter(b => b.name !== base.defaultBranch);
const ancestors = [];
for (const b of nonMain) {
  try {
    const cmp = await get(`/repos/${repo}/compare/${b.sha}...${now.mainSha}`);
    ancestors.push({ name: b.name, sha: b.sha, status: cmp.status, ahead: cmp.ahead_by, behind: cmp.behind_by });
  } catch (e) {
    ancestors.push({ name: b.name, sha: b.sha, status: 'ERROR', err: String(e.message).slice(0, 120) });
  }
}
const badAncestors = ancestors.filter(a => a.status !== 'behind' && a.status !== 'identical');
rec('BR-02', '每个原分支的 SHA 都是 main 的祖先', badAncestors.length === 0, 'status=behind|identical 全部',
  JSON.stringify(ancestors.map(a => `${a.name}:${a.status}`)));

const fileDelta = now.files - base.files;
rec('BR-03', 'main 文件数不减少（合并只能加不能丢）', fileDelta >= 0,
  `>= ${base.files}`, `${now.files} (delta ${fileDelta >= 0 ? '+' : ''}${fileDelta})`);

// 内容层面：原分支树里的每个路径是否都存在于 main（blob sha 相同或更新）
const treeCompare = [];
for (const b of nonMain) {
  try {
    const bt = await get(`/repos/${repo}/git/trees/${b.sha}?recursive=1`);
    const mt = await get(`/repos/${repo}/git/trees/${now.mainSha}?recursive=1`);
    const bFiles = new Map(bt.tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha]));
    const mFiles = new Map(mt.tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha]));
    const onlyInBranch = [...bFiles.keys()].filter(p => !mFiles.has(p));
    const differing = [...bFiles.keys()].filter(p => mFiles.has(p) && mFiles.get(p) !== bFiles.get(p));
    treeCompare.push({ branch: b.name, sha: b.sha, branchFiles: bFiles.size, mainFiles: mFiles.size, onlyInBranchCount: onlyInBranch.length, onlyInBranch: onlyInBranch.slice(0, 20), differingCount: differing.length, differingSample: differing.slice(0, 10) });
  } catch (e) { treeCompare.push({ branch: b.name, sha: b.sha, error: String(e.message).slice(0, 160) }); }
}
const lost = treeCompare.filter(c => c.onlyInBranchCount > 0);
rec('BR-04', '原分支树里的文件在 main 中都存在（内容不丢）', lost.length === 0, 'onlyInBranch=0', JSON.stringify(treeCompare.map(c => `${c.branch}: only=${c.onlyInBranchCount} diff=${c.differingCount} files=${c.branchFiles}`)));for (const a of ancestors) console.log(`  ${a.name} ${a.sha} -> ${a.status} (ahead ${a.ahead ?? '?'} / behind ${a.behind ?? '?'})`);

fs.writeFileSync(path.join('qa', 'branches-verify-' + slug + '.json'), JSON.stringify({ base, now, ancestors, treeCompare, results }, null, 2));
const failed = results.filter(r => !r.ok).length;
console.log(`\n=== ${results.length - failed}/${results.length} 通过 ===`);
process.exit(failed ? 1 : 0);
