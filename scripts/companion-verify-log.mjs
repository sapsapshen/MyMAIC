#!/usr/bin/env node
/**
 * companion-verify-log.mjs — 校验学习伴侣运行日志的"不间断"性。
 *
 * 校验两件事（对应用户要求：显式、持久、不间断）：
 *   1. seq 连续性：同一 learner 内 seq 必须严格 +1，缺口即报
 *   2. 哈希链完整性：每行 prev_hash 必须等于上一行 hash
 *
 * 已知断点清单（--known-breaks）：
 *   部署回滚等历史事故留下的断点会永久存在。清单文件声明"哪条 learner 的哪个 seq
 *   是可解释的已知断点"，校验时跳过这些点、其余链路仍严格校验。清单里声明了却
 *   实际不存在的条目会作为 conflict 报出并判 FAIL —— 不允许用它掩盖新问题。
 *
 * Usage:
 *   node scripts/companion-verify-log.mjs                 # 校验系统级 + 所有 learner
 *   node scripts/companion-verify-log.mjs --learner <id>
 *   node scripts/companion-verify-log.mjs --since 2026-10-01
 *   node scripts/companion-verify-log.mjs --since 2026-11-17 \
 *        --known-breaks data/companion/known-breaks-2026-11-17.json
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const LEDGER_DIR = path.join(process.cwd(), 'data', 'companion', 'ledger');

function arg(name, def = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? def) : def;
}

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const entries = Object.entries(value)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
}

function expectedHash(event) {
  const material = [
    event.prevHash ?? '',
    String(event.seq),
    String(event.at),
    event.kind,
    canonical(event.payload ?? {}),
  ].join('|');
  return createHash('sha256').update(material).digest('hex');
}

async function listLearnerKeys() {
  try {
    return await fs.readdir(LEDGER_DIR);
  } catch {
    return [];
  }
}

/** Load the declared known-breaks list. Every entry is {id, learnerId, type, seq|got+expected, reason, evidence}. */
async function loadKnownBreaks(file) {
  if (!file) return null;
  const doc = JSON.parse(await fs.readFile(file, 'utf-8'));
  const entries = (doc.entries || []).map((entry) => ({ ...entry, used: false }));
  return entries;
}

async function verifyLearner(key, since, known) {
  const dir = path.join(LEDGER_DIR, key);
  let files;
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith('.jsonl')).sort();
  } catch {
    return null;
  }

  const report = {
    key, learnerId: null, events: 0, firstSeq: null, lastSeq: null,
    gaps: [], broken: [], hashMismatch: [], known: [],
    firstAt: null, lastAt: null,
  };
  let prevHash = null;
  let expectedSeq = null;

  // A --since window that starts mid-chain must verify its first event against the last event
  // BEFORE the window. Without this, every UTC day's first event is compared against null and
  // reported as a broken link — a guaranteed false red at each day boundary.
  let windowChainFrom = null;
  if (since) {
    try {
      const priorFiles = (await fs.readdir(dir))
        .filter((f) => f.endsWith('.jsonl') && f < `${since}.jsonl`)
        .sort();
      if (priorFiles.length > 0) {
        const priorFile = priorFiles[priorFiles.length - 1];
        const priorRaw = await fs.readFile(path.join(dir, priorFile), 'utf-8');
        const priorLines = priorRaw.split('\n').filter(Boolean);
        if (priorLines.length > 0) {
          const priorLast = JSON.parse(priorLines[priorLines.length - 1]);
          if (priorLast && typeof priorLast.hash === 'string') {
            prevHash = priorLast.hash;
            windowChainFrom = { file: priorFile, seq: priorLast.seq, hash: priorLast.hash };
          }
        }
      }
    } catch {
      /* no usable predecessor: leave prevHash null, so the first event reads as a chain start */
    }
  }

  const takeKnown = (match) => {
    if (!known) return null;
    const hit = known.find((entry) => !entry.used && match(entry));
    if (hit) hit.used = true;
    return hit || null;
  };

  for (const file of files) {
    if (since && file < `${since}.jsonl`) continue;
    let raw;
    try {
      raw = await fs.readFile(path.join(dir, file), 'utf-8');
    } catch {
      continue;
    }
    for (const line of raw.split('\n')) {
      if (!line) continue;
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        continue;
      }
      report.events += 1;
      report.learnerId = event.learnerId;
      if (report.firstSeq === null) {
        report.firstSeq = event.seq;
        report.firstPrevHash = event.prevHash ?? null;
      }
      if (report.firstAt === null) report.firstAt = event.at;
      report.lastSeq = event.seq;
      report.lastAt = event.at;

      if (expectedSeq !== null && event.seq !== expectedSeq) {
        const declared = takeKnown(
          (entry) => entry.type === 'seq-gap'
            && entry.learnerId === event.learnerId
            && entry.expected === expectedSeq
            && entry.got === event.seq,
        );
        if (declared) {
          report.known.push({ kind: 'seq-gap', id: declared.id, expected: expectedSeq, got: event.seq, at: event.at });
        } else {
          report.gaps.push({ expected: expectedSeq, got: event.seq, at: event.at });
        }
      }
      expectedSeq = event.seq + 1;

      if ((event.prevHash ?? null) !== (prevHash ?? null)) {
        const declared = takeKnown(
          (entry) => entry.type === 'broken-link'
            && entry.learnerId === event.learnerId
            && entry.seq === event.seq,
        );
        if (declared) {
          report.known.push({ kind: 'broken-link', id: declared.id, seq: event.seq, at: event.at });
        } else {
          report.broken.push({ seq: event.seq, at: event.at });
        }
      }
      if (expectedHash(event) !== event.hash) {
        report.hashMismatch.push({ seq: event.seq, at: event.at });
      }
      prevHash = event.hash;
    }
  }

  report.chainFrom = windowChainFrom;
  return report;
}

function decodeKey(key) {
  try {
    return Buffer.from(key, 'base64url').toString('utf8');
  } catch {
    return key;
  }
}

async function main() {
  const since = arg('since');
  const learnerFilter = arg('learner');
  const explicitKnownBreaks = arg('known-breaks');
  const allowEmpty = process.argv.includes('--allow-empty');
  const autoKnownBreaksPath = since
    ? path.join(process.cwd(), 'data', 'companion', `known-breaks-${since}.json`)
    : null;
  const autoKnownBreaksAvailable = autoKnownBreaksPath
    ? await fs.access(autoKnownBreaksPath).then(() => true).catch(() => false)
    : false;
  const knownBreaksPath = explicitKnownBreaks || (autoKnownBreaksAvailable ? autoKnownBreaksPath : null);
  const known = await loadKnownBreaks(knownBreaksPath);
  if (knownBreaksPath) {
    const how = explicitKnownBreaks ? 'explicit' : `auto-selected for --since ${since}`;
    console.log(`[verify] known-breaks: ${knownBreaksPath} (${how}; ${known.length} entr${known.length === 1 ? 'y' : 'ies'} declared)`);
  } else if (since) {
    console.log(`[verify] known-breaks: none for --since ${since} — strict verification, no exemptions declared`);
  }

  const keys = await listLearnerKeys();
  if (keys.length === 0) {
    console.log('[verify] no companion ledger found at data/companion/ledger');
    process.exit(0);
  }

  const targets = learnerFilter
    ? keys.filter((k) => decodeKey(k) === learnerFilter || k === learnerFilter)
    : keys;

  if (targets.length === 0) {
    console.log(`[verify] no ledger for learner ${learnerFilter}`);
    process.exit(1);
  }

  let ok = true;
  let windowEvents = 0;
  const firstInfoByLearner = new Map();
  for (const key of targets) {
    const report = await verifyLearner(key, since, known);
    if (!report) continue;
    windowEvents += report.events;
    if (report.learnerId && !firstInfoByLearner.has(report.learnerId)) {
      firstInfoByLearner.set(report.learnerId, {
        key,
        firstSeq: report.firstSeq,
        firstPrevHash: report.firstPrevHash ?? null,
      });
    }
    const clean = report.gaps.length === 0 && report.broken.length === 0 && report.hashMismatch.length === 0;
    ok = ok && clean;

    console.log(`\n[verify] learner=${report.learnerId ?? decodeKey(key)} (${key})`);
    console.log(`  events         : ${report.events}`);
    console.log(`  seq range      : ${report.firstSeq} .. ${report.lastSeq}`);
    if (report.firstAt) {
      console.log(`  time range     : ${new Date(report.firstAt).toISOString()} .. ${new Date(report.lastAt).toISOString()}`);
    }
    if (report.chainFrom) {
      console.log(`  chain start    : linked to ${report.chainFrom.file} seq ${report.chainFrom.seq} (prevHash verified, not a broken link)`);
    }
    console.log(`  seq gaps       : ${report.gaps.length}`);
    if (report.gaps.length > 0) {
      for (const g of report.gaps.slice(0, 10)) {
        console.log(`      expected ${g.expected}, got ${g.got} @ ${new Date(g.at).toISOString()}`);
      }
    }
    console.log(`  broken links   : ${report.broken.length}`);
    if (report.broken.length > 0) {
      for (const b of report.broken.slice(0, 10)) console.log(`      seq ${b.seq} @ ${new Date(b.at).toISOString()}`);
    }
    console.log(`  hash mismatches: ${report.hashMismatch.length}`);
    if (known) {
      console.log(`  known breaks   : ${report.known.length}`);
      for (const k of report.known) {
        console.log(`      [declared] ${k.kind} ${k.id}${k.seq ? ` seq ${k.seq}` : ` ${k.expected} -> ${k.got}`} @ ${new Date(k.at).toISOString()}`);
      }
    }
    console.log(`  verdict        : ${clean ? 'OK (uninterrupted, untampered)' : 'FAIL'}`);
  }

  // Every declared entry must be *observed* to count as matched — no window back door.
  // A boundary gap (the window starts exactly at the missing seq) cannot be seen inline, so it is
  // verified from the last ledger file BEFORE the window: its seq must be expected-1 and its hash
  // must differ from the first in-window event's prevHash (proving the cross-chain break is real).
  const boundaryVerified = [];
  const conflicts = [];
  const skipped = [];
  if (known) {
    for (const entry of known) {
      if (entry.used) continue;
      const info = firstInfoByLearner.get(entry.learnerId);
      if (!info) { skipped.push(entry); continue; }
      let verified = false;
      if (entry.type === 'seq-gap' && since && entry.got === info.firstSeq && entry.expected < entry.got) {
        verified = await verifyBoundaryGap(entry, info, since);
      }
      if (verified) {
        entry.used = true;
        boundaryVerified.push(entry);
      } else {
        conflicts.push({ entry, reason: conflictReason(entry, info, since) });
      }
    }
  }
  if (known) {
    for (const entry of boundaryVerified) {
      console.log(`[verify] KNOWN-BREAK VERIFIED AT WINDOW EDGE: id=${entry.id} learner=${entry.learnerId} type=${entry.type} ${entry.expected} -> ${entry.got} (b equals the window's first seq; previous file ends at seq ${entry.expected - 1}, its hash differs from the window's first prevHash)`);
    }
    const matched = known.length - conflicts.length - skipped.length;
    console.log(`\n[verify] known-breaks declared=${known.length} matched=${matched} unobserved=${conflicts.length} skipped-learner-not-checked=${skipped.length}`);
    for (const entry of skipped) {
      console.log(`[verify] WARNING: known-break SKIPPED because its learner was not checked in this run: id=${entry.id} learner=${entry.learnerId} — a run that cannot observe declared entries cannot pass`);
    }
    if (skipped.length > 0) {
      console.log('[verify] WARNING: skipped declared entries counted as unsatisfied; verdict is FAIL');
      ok = false;
    }
    for (const { entry, reason } of conflicts) {
      console.log(`[verify] KNOWN-BREAK NOT OBSERVED: id=${entry.id} learner=${entry.learnerId} type=${entry.type} ${entry.type === 'seq-gap' ? `${entry.expected} -> ${entry.got}` : `seq ${entry.seq}`} — ${reason}`);
    }
    if (conflicts.length > 0) ok = false;
  }

  // "Nothing was observed" must never look like "everything is fine": the ledger switches
  // files on the UTC date, so a local-date --since (UTC+8) between 00:00 and 08:00 points at
  // a window that is still empty. Empty windows fail unless --allow-empty is passed.
  if (since && windowEvents === 0) {
    if (allowEmpty) {
      console.log(`\n[verify] WARNING: 0 events in window ${since}.. (allowed by --allow-empty); nothing was verified`);
    } else {
      console.log(`\n[verify] WARNING: 0 events in window ${since}.. — nothing was observed, so this is NOT a pass`);
      console.log('[verify] WARNING: the ledger switches files on the UTC date; use --since "$(date -u +%F)" or pass --allow-empty for a genuinely empty day');
      ok = false;
    }
  }

  process.exit(ok ? 0 : 1);
}

/**
 * Why a declared entry could not be observed. The message states the failed condition,
 * so a reviewer can tell a fabricated entry from a ledger that changed underneath.
 */
function conflictReason(entry, info, since) {
  if (entry.type === 'seq-gap') {
    if (since && entry.got !== info.firstSeq) {
      return `b (${entry.got}) is not the window's first seq (${info.firstSeq}); a boundary exemption must end exactly at the window start`;
    }
    return 'the ledger does not show this gap; drop the entry or investigate';
  }
  return 'the ledger does not show a broken link at this seq; drop the entry or investigate';
}

/**
 * A gap entry at the window edge is checked against the last file before the window:
 * its last seq must be expected-1, its last hash must differ from the first in-window
 * event's prevHash (cross-chain proof), and the gap must end exactly at the window's
 * first seq (b === firstSeq) so it cannot claim an arbitrary range of missing events.
 */
async function verifyBoundaryGap(entry, info, since) {
  if (entry.got !== info.firstSeq) return false;
  const dir = path.join(LEDGER_DIR, info.key);
  let files;
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith('.jsonl') && f < `${since}.jsonl`).sort();
  } catch {
    return false;
  }
  if (files.length === 0) return false;
  const previous = files[files.length - 1];
  let raw;
  try {
    raw = await fs.readFile(path.join(dir, previous), 'utf-8');
  } catch {
    return false;
  }
  const lines = raw.split('\n').filter(Boolean);
  if (lines.length === 0) return false;
  let last;
  try {
    last = JSON.parse(lines[lines.length - 1]);
  } catch {
    return false;
  }
  return last.seq === entry.expected - 1 && (info.firstPrevHash ?? null) !== last.hash;
}

main().catch((error) => {
  console.error('[verify] failed', error);
  process.exit(1);
});
