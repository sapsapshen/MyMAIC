// evolve.mjs — 自进化循环 (PenguinHarness §7 最小自建版).
// 不变量: 改前快照(契约4) / 只改AGENTS.md+自有Skill且每轮一处(契约1) /
// benchmark冻结(契约3) / 严格更高才接受(契约5) / 全程记分板+run_id(契约6).
// Usage: node evolve/scripts/evolve.mjs --agent <id> [--rounds 3] [--runs 3] [--target 90] [--live]
import fs from 'node:fs';
import path from 'node:path';
import { runEvaluation } from './evaluate.mjs';

const ROOT = process.cwd();
const args = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? (process.argv[i + 1] ?? d) : d; };

// 每智能体缺口库: 有序假设, 一次只加一条 (可证伪: 预测哪个可观察行为变化).
const GAPS = {
  'classroom-discussion': [
    { key: '数值反例', test: /2x2|counterexample/, edit: '\n7. Matrix questions: always give one concrete numeric 2x2 counterexample with AB and BA computed, then one geometric line.\n' },
    { key: '转回课堂桥', test: /redirect|转回/, edit: '\n8. Off-topic warmth: acknowledge in one sentence, then bridge to the scene with one concrete detail question (redirect to class, never moralize, never give game advice).\n' },
    { key: ' breathing-neg', test: /呼吸|negligible/, edit: '\n9. Science follow-ups: name the missing condition (light) AND the continuing process (respiration); quantify negligibility instead of generic reassurance.\n' },
  ],
  'post-tutor': [
    { key: '错误类型标签', test: /error type|错误类型|factual \/ procedural/, edit: '\n6. Always label error type first (factual / procedural / conceptual) with the exact step that failed.\n' },
    { key: '单诊断问题', test: /exactly one diagnostic|单诊断|one diagnostic/, edit: '\n7. Ask exactly one diagnostic question before any re-explanation; full solution in the first half fails the turn.\n' },
    { key: '同链小测', test: /same-link|同链|micro-check/, edit: '\n8. End every reply with a same-link micro-check testing the identical skill link.\n' },
  ],
  'lesson-prep': [
    { key: '动词开头', test: /verb-led|动词开头/, edit: '\n6. Every beat must be verb-led with object + constraint; delete slogan beats ("understand deeply").\n' },
    { key: '易错beat', test: /misconception|易错/, edit: '\n7. One beat must target the classic misconception of the topic (fraction: invert-divisor error; history: 中体西用 limits; biology: night photosynthesis).\n' },
    { key: '史料/实验beat', test: /史料|实验|evidence/, edit: '\n8. One beat must demand observable evidence work (史料对比 / 实验验证 / 双语关键词复述).\n' },
  ],
  'study-companion': [
    // 每条假设必须可证伪：test 用于检测"该指令是否已在 AGENTS.md 中"，
    // 因此 test 命中串必须与 edit 写入的文本逐字一致（大小写不敏感）。
    // 只列在 benchmark 上可观测的假设 —— 不可观测的指令只会永远 rollback。
    { key: '单动作', test: /exactly one node|single next concrete action/i, edit: '\n7. Nudges must name exactly one node or misconception topic, quoted verbatim; never offer a list of options.\n' },
    { key: '回归致意', test: /acknowledge the gap|回归致意/i, edit: '\n8. When returning after a gap of 24h or more, acknowledge the gap in one short clause, then give exactly one action; never apologise twice.\n' },
    { key: '错题优先', test: /unresolved misconceptions|优先复习/i, edit: '\n9. If unresolved misconceptions exist, prefer those over new material; review beats novelty.\n' },
    { key: '疲劳休息', test: /take a break|疲劳/i, edit: '\n10. If this session already exceeds the learner typical average duration by 50%, take a break instead of new material.\n' },
  ],
};

function readAgentsMd(agent) {
  const p = path.join(ROOT, 'evolve', 'agents', agent, 'agent_state', 'AGENTS.md');
  return { p, text: fs.readFileSync(p, 'utf8') };
}

function snapshot(agent, version) {
  const dir = path.join(ROOT, 'evolve', 'agents', agent, 'snapshots');
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `v${version}.md`);
  if (!fs.existsSync(f)) fs.copyFileSync(readAgentsMd(agent).p, f); // 绝不覆盖
  return f;
}

async function evaluate(agent, version, runs, live) {
  // 进程内评估（不 spawn 子进程）：受限环境里 spawn 会 EBUSY，且更慢。
  const { mean } = await runEvaluation({ agentId: agent, version, runs, live });
  return mean;
}

async function main() {
  const agent = args('agent');
  const rounds = Number(args('rounds', '3'));
  const runs = Number(args('runs', '3'));
  const target = Number(args('target', '90'));
  const live = process.argv.includes('--live');
  if (!agent || !GAPS[agent]) { console.error('need --agent classroom-discussion|post-tutor|lesson-prep|study-companion'); process.exit(2); }

  let version = 1;
  let nextVersion = 2; // 落选版本号永不复用: 每次候选评估消耗一个新版本号
  const rejected = new Set(); // 落选假设本轮不再重试(每轮基于新诊断提不同假设)
  snapshot(agent, version);
  let best = await evaluate(agent, version, 1, live); // 基线 runs=1, 永不回填
  console.log(`[baseline] ${agent} v${version} mean=${best}`);
  if (best >= target) { console.log('already at target'); return; }

  for (let round = 1; round <= rounds; round++) {
    const { p, text } = readAgentsMd(agent);
    const gap = GAPS[agent].find((g) => !g.test.test(text) && !rejected.has(g.key));
    if (!gap) { console.log('no further safe fix; stop'); break; }
    console.log(`[round ${round}] hypothesis: add "${gap.key}"`);
    snapshot(agent, version);
    const orig = text;
    fs.writeFileSync(p, text + gap.edit); // 每轮只改一处
    const candVersion = nextVersion++; // 落选也消耗版本号, 永不复用
    // 用临时版本号评估: 把候选写到 v+1 的 runs 目录需同步 AGENTS 版本语义 — 这里 runs 目录独立, 直接评估当前文件
    const cand = await evaluate(agent, `${candVersion}-cand`, runs, live);
    if (cand > best) { // 契约5: 严格更高
      // 接受: 进位版本号
      version = candVersion;
      best = cand;
      snapshot(agent, version); // 固化被采纳版本快照
      console.log(`[accept] v${version} mean=${best}`);
      if (best >= target) { console.log('target reached'); break; }
    } else {
      fs.writeFileSync(p, orig); // 契约4: 落选回滚
      rejected.add(gap.key);
      console.log(`[rollback] cand mean=${cand} <= best ${best}; restored v${version}`);
    }
  }
  console.log(`FINAL ${agent} best=${best} (top version snapshot kept; see evolve/bench/${agent}/scoreboard.jsonl)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
