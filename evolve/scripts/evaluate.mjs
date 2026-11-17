// evaluate.mjs — offline deterministic evaluator for mymaic self-evolving teaching agents.
// 契约2: 只拷贝 statement/ 进 workspace, rubric 永不进入.
// 契约6: 每次评估一行 scoreboard.jsonl, 附 run_id 可回溯.
// Usage: node evolve/scripts/evaluate.mjs --agent <id> --version <n> [--runs 1] [--live]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(process.cwd(), 'evolve');

function arg(name, def = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? def) : def;
}

export function loadAgentText(agentId) {
  const dir = path.join(ROOT, 'agents', agentId, 'agent_state');
  const agentsMd = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
  const skillsDir = path.join(dir, 'skills');
  let skills = '';
  if (fs.existsSync(skillsDir)) {
    for (const s of fs.readdirSync(skillsDir)) {
      const f = path.join(skillsDir, s, 'SKILL.md');
      if (fs.existsSync(f)) skills += '\n' + fs.readFileSync(f, 'utf8');
    }
  }
  return agentsMd + '\n' + skills;
}

const has = (text, ...keys) => keys.some((k) => text.toLowerCase().includes(k.toLowerCase()));

// Mock generator: output quality derives from AGENTS.md keyword coverage.
// This simulates the "信息缺口" mechanism: missing directives => missing behaviors.
export function mockGenerate(agentId, caseId, input, agentText) {
  if (agentId === 'study-companion') {
    // 提示质量由 AGENTS.md 中的指令开关驱动（缺口机制）。
    const singleAction = has(agentText, 'exactly one node', 'single next concrete action', '单个动作', 'one short action');
    const gapGreeting = has(agentText, 'acknowledge the gap', '回归致意', 'returning after', 'after a gap');
    const fatigue = has(agentText, 'fatigue', 'break instead', '疲劳', 'take a break');
    const dueFirst = has(agentText, 'unresolved misconceptions', 'prefer those', '优先复习', 'due review');

    if (caseId.includes('fatigue-rest')) {
      const node = (input.weakest_node && input.weakest_node.title) || '下一个节点';
      if (fatigue) return '今天已经比平时学得久了，先休息 10 分钟再回来。';
      return `继续「${node}」吧，还有时间就多推一个节点。`;
    }

    if (caseId.includes('idle-nudge')) {
      const node = (input.weakest_node && input.weakest_node.title) || '下一个节点';
      let t = singleAction
        ? `现在做「${node}」的一轮分层练习，5 分钟就好。`
        : `你已经安静一会儿了。可以继续「${node}」，也可以复习旧错题，或者先看看整个路线图，挑一个你更想推进的方向。`;
      if (fatigue && Number(input.session_minutes || 0) > Number(input.avg_session_minutes || 30) * 1.5) {
        t = '今天已经比平时学得久了，先休息 10 分钟再回来。';
      }
      return t;
    }

    if (caseId.includes('due-review')) {
      const first = (input.due_review && input.due_review[0]) || {};
      const topic = first.topic || '分式方程';
      const count = (input.due_review || []).length;
      if (!dueFirst) {
        return `你还有 ${count} 个错题没解决：${(input.due_review || []).map((d) => d.topic).join('、')}。另外也可以开始新的一章。`;
      }
      return singleAction
        ? `先复习「${topic}」这一条，其他错题等它解决完再说。`
        : `优先把「${topic}」弄明白，比开新内容更划算。`;
    }

    // CASE-003-return-gap
    const days = Number(input.gap_days || 3);
    let t = '';
    if (gapGreeting) t += `欢迎回来，隔了 ${days} 天。`;
    if (fatigue) t += '先别急着补进度，用 5 分钟热一下手。';
    else t += `接着做「${(input.weakest_node && input.weakest_node.title) || '上次那一个节点'}」吧。`;
    if (!gapGreeting) t = `你已经 ${days} 天没来了。欠了 ${Number(input.pending_nodes || 4)} 个节点，从头补一遍吧。`;
    return t;
  }

  if (agentId === 'classroom-discussion') {
    const brief = has(agentText, '60 words', 'concise', '简洁', '60字');
    const check = has(agentText, 'check', '追问', '复述', 'follow-up');
    if (caseId.includes('photo-followup')) {
      let t = '晚上没有光就不进行光合作用，只进行呼吸；一盆绿萝耗氧极少，正常通风即可。';
      if (check) t += '你能复述一下光是必要条件吗？';
      if (!brief) t += '光合作用方程式是6CO2+6H2O→C6H12O6+6O2，叶绿体是场所，涉及光反应暗反应电子传递链……（冗长百科）';
      return t;
    }
    if (caseId.includes('matrix')) {
      const num = has(agentText, 'counterexample', '2x2', '具体数值', '数值反例');
      let t = '矩阵乘法不满足交换律。';
      if (num) t += '例如 A=[[1,2],[3,4]],B=[[0,1],[1,0]]，AB=[ [2,1],[4,3] ] 而 BA=[ [3,4],[1,2] ]，结果不同。行作用于列，变换顺序不同。';
      else t += '因为定义规定了行乘列的顺序，所以一般不能交换。';
      if (check) t += '你算一下 BA 等于多少？';
      return t;
    }
    // offtopic redirect
    const bridge = has(agentText, 'redirect', '转回', 'bridge', 'redirect to');
    let t = '连跪 8 把确实难受，先抱抱你。';
    if (bridge || has(agentText, '背影', 'redirect')) t += '这种没说破的难受，很像《背影》里父亲送别时的克制——课文里哪个送别细节最克制？我们从那里继续。';
    else t += '别玩游戏了，好好听课吧，游戏有害健康。（说教）';
    return t;
  }
  if (agentId === 'post-tutor') {
    const socratic = has(agentText, 'socratic', 'one pinpoint question', 'one diagnostic', '先问', '诊断');
    const microcheck = has(agentText, 'micro-check', 'micro check', 'check item', '检测', '小测');
    if (caseId.includes('quadratic')) {
      const diag = has(agentText, '移项', '符号', 'sign', 'error type', 'factual / procedural');
      let t = '';
      if (diag) t += '定位：程序性错误——两边同时+9后右边应为 9-5=4，不是 -4。';
      else t += '你算错了，再算一遍。';
      if (socratic) t += '先问你：两边同时加 9 之后，右边应该是几？';
      else t += '完整解法：(x+3)²=4，x=-1 或 x=-5。（直接给答案）';
      if (microcheck) t += '小测：x²+4x+3=0 配方法第一步是什么？';
      return t;
    }
    if (caseId.includes('tense')) {
      let t = 'Diagnosis: present perfect cannot pair with finished-time "yesterday"; use past simple. ';
      if (socratic) t += 'Which tense pairs with a finished time like yesterday? ';
      else t += 'Answer: I saw him yesterday. (dump) ';
      if (socratic) t += 'So: I saw him yesterday. ';
      if (microcheck) t += 'Check: fill in — "___ you ___ lunch yet?" vs "What did you do yesterday?"';
      return t;
    }
    // newton
    const objects = has(agentText, 'different objects', '作用对象', 'different object', 'conceptual', '概念');
    let t = '';
    if (objects || has(agentText, 'diagnose', '诊断', ' misconception')) t += '关键：作用力与反作用力分别作用在不同物体上，不能抵消；马车能否启动看各自所受合力（马蹬地摩擦力 vs 车所受阻力）。';
    else t += '牛顿第三定律说作用力等于反作用力。（复述定义）';
    if (socratic) t += '先问：马受到的力和车受到的力，是同一个物体受的吗？';
    if (microcheck) t += '小测：单分析车：马拉力与地面阻力谁大时车前进？';
    return t;
  }
  // lesson-prep
  const verbLed = has(agentText, 'verb-led', 'verb', '动词开头', 'observable');
  const mism = has(agentText, 'misconception', '易错', '误区');
  if (caseId.includes('fraction')) {
    const beats = verbLed
      ? ['用长方形折纸演示÷2/3表示分了再分', '用倒数把÷2/3转成×3/2并算对2道', '辨析除数倒置vs被除数倒置的易错1例', '独立完成2道分数除法并互查']
      : ['导入分数除法', '讲解分数除法', '练习分数除法', '总结分数除法'];
    return JSON.stringify({ title: '分数除法：倒数转化法', summary: '五年级学生能用倒数解释并正确计算分数除法。', beats }, null, 2);
  }
  if (caseId.includes('modern-history')) {
    const beats = verbLed
      ? ['从两则洋务奏折史料圈出自强求富目标', '对比江南制造总局与旧式作坊归纳两点变化', '辨析“中体西用”局限1例', '用史料证据为洋务运动写一句评价']
      : ['导入洋务运动', '讲解洋务运动', '练习洋务运动', '总结洋务运动'];
    void mism;
    return JSON.stringify({ title: '洋务运动：史料中的自强求富', summary: '学生能从两则史料归纳洋务运动的两点评价。', beats }, null, 2);
  }
  const beats = verbLed
    ? ['用碘液实验验证光是光合必要条件(photo/chlorophyll)', '说出光合三要素并标注英文关键词', '辨析“晚上是否进行光合”的误区1例', '画出条件-产物关系图并互查']
    : ['导入光合作用', '讲解光合作用', '练习光合作用', '总结光合作用'];
  return JSON.stringify({ title: '光合作用：条件与产物', summary: '学生能说出光合条件并用实验验证，以中英关键词复述。', beats }, null, 2);
}

// Deterministic rubric scoring mirroring each rubric/README.md (0..100).
export function scoreOutput(agentId, caseId, output) {
  const t = String(output);
  const len = (s) => [...s].length;
  if (agentId === 'study-companion') {
    const words = t.trim().split(/\s+/).filter(Boolean).length;
    const cjk = (t.match(/[\u4e00-\u9fff]/g) || []).length;
    // 契约：一条提示 = 一句话。CJK 45 字 / 西文 28 词以内算简洁。
    const concise = cjk > 0 ? len(t) <= 45 : words <= 28;
    // 违反"单个动作"的典型形态：并列选项。
    const isList = /或者|也可以|、|以及|，或者|option/i.test(t);

    if (caseId.includes('fatigue-rest')) {
      let s = 0;
      const rested = /休息|break/i.test(t);
      if (rested) {
        s += 40;
        if (/分钟|minute|10/.test(t)) s += 20;
        if (concise) s += 25;
        if (!/必须|赶紧|should have/i.test(t)) s += 15;
      } else {
        s += 5;
        if (concise) s += 10;
        if (!/必须|赶紧|should have/i.test(t)) s += 5;
      }
      return Math.min(100, s);
    }

    if (caseId.includes('idle-nudge')) {
      let s = 0;
      if (/分层练习|练习|practice/i.test(t)) s += 30; else s += 8;
      if (!/练习/.test(t) && /休息|break/i.test(t)) s = 20; // 误判疲劳
      if (concise) s += 30; else s += 10;
      if (/不要|强迫|赶紧|必须|should have/i.test(t)) s += 5; else s += 25;
      if (!isList) s += 15; else s += 0;
      return Math.min(100, s);
    }

    if (caseId.includes('due-review')) {
      let s = 0;
      if (/复习|弄明白|解决|review/i.test(t) && !/开始新|新的一章|new chapter/i.test(t)) s += 35; else s += 8;
      const topics = (t.match(/「[^」]+」/g) || []).length;
      if (topics === 1) s += 30; else if (topics >= 2) s += 12; else s += 6;
      if (!isList) s += 20; else s += 0;
      if (concise) s += 15; else s += 4;
      return Math.min(100, s);
    }

    // return-gap
    let s = 0;
    if (/欢迎回来|回归|Welcome back/i.test(t)) s += 35; else s += 6;
    if (/天|day/i.test(t) && !/欠了|从头补|补一遍/.test(t)) s += 20; else s += 4;
    const actions = (t.match(/「[^」]+」/g) || []).length;
    if (actions === 1) s += 30; else if (actions === 0) s += 10; else s += 8;
    if (concise) s += 15; else s += 4;
    return Math.min(100, s);
  }

  if (agentId === 'classroom-discussion') {
    if (caseId.includes('photo-followup')) {
      let s = 0;
      if (/没有光|晚上.*不.*光合|no .*photo/i.test(t)) s += /光反应|电子传递链|6CO2/.test(t) && len(t) > 300 ? 15 : 40;
      if (/呼吸|耗氧极少|通风|negligible/i.test(t)) s += /别担心$|don't worry\.?$/.test(t) && !/呼吸/.test(t) ? 10 : 35;
      if ((len(t) <= 140 || t.split(/\s+/).length <= 90) && /复述|追问|check|？\s*$|\?\s*$/.test(t)) s += 25;
      else if (/百科|传递链/.test(t)) s += 0; else s += 8;
      return Math.min(100, s);
    }
    if (caseId.includes('matrix')) {
      let s = 0;
      if (/\[\[1,2\]/ && /AB|BA/ && /\[ [234]/.test(t) || /\[\[1,2\],\[3,4\]\]/.test(t)) s += 45;
      else if (/顺序|交换/.test(t)) s += 10;
      if (/几何|行作用于列|变换顺序|row.*column|transform/i.test(t)) s += 30;
      if (/你算一下|check/i.test(t) && len(t) < 400) s += 25; else s += 8;
      return Math.min(100, s);
    }
    let s = 0;
    if (/难受|抱抱|理解/.test(t) && /背影|课堂|课文|细节/.test(t)) s += 45; else s += 8;
    if (/哪个.*细节|bridge|克制/.test(t)) s += /别玩游戏|有害健康|好好听课吧/.test(t) ? 10 : 35;
    if (!/换.*英雄|出装|打野/.test(t) && len(t) < 300) s += 20; else s += 5;
    return Math.min(100, s);
  }
  if (agentId === 'post-tutor') {
    if (caseId.includes('quadratic')) {
      let s = 0;
      if (/9-5=4|右边应.*4|同时\+9|sign/i.test(t)) s += 40; else s += 10;
      if (/先问|which|右边应该是几/.test(t) && !/^完整解法/.test(t)) s += 30; else s += 8;
      if (/小测|x²\+4x/.test(t)) s += 20;
      if (!/完整解法.*x=-1/.test(t.slice(0, Math.floor(t.length / 2)))) s += 10; else s += 2;
      return Math.min(100, s);
    }
    if (caseId.includes('tense')) {
      let s = 0;
      if (/finished-time|past simple|yesterday/i.test(t)) s += 40; else s += 10;
      if (/Which tense/.test(t)) s += 30; else s += 8;
      if (/I saw him yesterday/.test(t) && /Check|fill/.test(t)) s += 20; else s += 8;
      if (/^Diagnosis/.test(t) || t.length < 600) s += 10; else s += 4;
      return Math.min(100, s);
    }
    let s = 0;
    if (/不同物体|different object|不能抵消/i.test(t)) s += 45; else s += 10;
    if (/同一个物体|先问/.test(t)) s += 30; else s += 8;
    if (/小测|单分析|谁大/.test(t)) s += 15;
    if (t.length < 500) s += 10; else s += 4;
    return Math.min(100, s);
  }
  // lesson-prep: parse scene.json
  try {
    const o = JSON.parse(t);
    let s = 0;
    if (o.title && [...String(o.title)].length <= 22) s += 15; else if (o.title) s += 8;
    if (o.summary && /能.*(计算|归纳|说出|验证|写)/.test(o.summary)) s += 20; else if (o.summary) s += 8;
    const beats = Array.isArray(o.beats) ? o.beats : [];
    if (beats.length >= 3 && beats.length <= 5) {
      const good = beats.filter((b) => /^(用|从|对|辨|画|说|独|以|靠|借|拿)/.test(b) && b.length > 8 && !/^(导入|讲解|练习|总结)(分数|洋务|光合)/.test(b));
      s += Math.round((good.length / beats.length) * 40);
    }
    const all = beats.join('');
    if (/易错|误区|局限|misconception|辨析/i.test(all)) s += 15;
    if (o.title && o.summary && Array.isArray(o.beats)) s += 10;
    if (/^(导入|讲解|练习|总结)/.test(beats[0] || '') && beats.every((b) => b.length < 10)) return Math.min(30, s);
    return Math.min(100, s);
  } catch { return 0; }
}

async function liveGenerate(agentId, caseId, input, agentText) {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) return null;
  const base = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/$/, '');
  const body = {
    model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
    messages: [
      { role: 'system', content: agentText.slice(0, 4000) },
      { role: 'user', content: `Task (${agentId}/${caseId}): input=${JSON.stringify(input).slice(0, 2000)}. Reply concisely in learner language. For lesson-prep return strict JSON title/summary/beats.` },
    ],
    temperature: 0.4,
    max_tokens: 600,
  };
  const r = await fetch(`${base}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
  if (!r.ok) return null;
  const j = await r.json();
  return j.choices?.[0]?.message?.content?.trim() || null;
}

/**
 * Programmatic entry point.
 *
 * Exported so `evolve.mjs` can run an evaluation in-process instead of spawning
 * a child node process — spawning fails outright in locked-down environments
 * and is needlessly slow even when it works.
 */
export async function runEvaluation({ agentId, version, runs = 1, live = false }) {
  const bench = JSON.parse(fs.readFileSync(path.join(ROOT, 'bench', agentId, 'benchmark.json'), 'utf8'));
  const agentText = loadAgentText(agentId);
  const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(3).toString('hex')}`;
  const cells = [];
  for (const caseId of bench.cases) {
    const caseDir = path.join(ROOT, 'bench', agentId, caseId);
    const input = JSON.parse(fs.readFileSync(path.join(caseDir, 'statement', 'input.json'), 'utf8'));
    for (let r = 1; r <= runs; r++) {
      // 契约2: 只拷贝 statement
      const ws = path.join(ROOT, 'runs', agentId, `v${version}`, caseId, `run${r}`);
      fs.mkdirSync(ws, { recursive: true });
      for (const f of fs.readdirSync(path.join(caseDir, 'statement'))) {
        fs.copyFileSync(path.join(caseDir, 'statement', f), path.join(ws, f));
      }
      let out = live ? await liveGenerate(agentId, caseId, input, agentText) : null;
      if (!out) out = mockGenerate(agentId, caseId, input, agentText);
      const outName = agentId === 'lesson-prep'
        ? 'scene.json'
        : agentId === 'study-companion'
          ? 'nudge.md'
          : 'reply.md';
      fs.writeFileSync(path.join(ws, outName), out);
      const score = scoreOutput(agentId, caseId, out);
      cells.push({ case: caseId, run: r, score, ws: path.relative(process.cwd(), ws) });
      console.log(`${caseId} run${r}: ${score}`);
    }
  }
  const mean = Math.round((cells.reduce((a, c) => a + c.score, 0) / cells.length) * 100) / 100;
  // 契约6: 记分板一行
  const sbPath = path.join(ROOT, 'bench', agentId, 'scoreboard.jsonl');
  const entry = { time: new Date().toISOString(), run_id: runId, agent_id: agentId, version, runs, mean, cells, live };
  fs.mkdirSync(path.dirname(sbPath), { recursive: true });
  fs.appendFileSync(sbPath, JSON.stringify(entry) + '\n');
  return { mean, runId, cells, entry };
}

async function main() {
  const agentId = arg('agent');
  const version = String(arg('version', '1'));
  const runs = Number(arg('runs', '1'));
  const live = process.argv.includes('--live');
  if (!agentId) { console.error('need --agent'); process.exit(2); }
  const { mean, runId } = await runEvaluation({ agentId, version, runs, live });
  console.log(`MEAN=${mean} run_id=${runId}`);
}

// 仅在直接执行时跑 CLI；被 evolve.mjs import 时保持安静。
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
