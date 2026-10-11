#!/usr/bin/env node
/**
 * companion-verify-log.mjs — 校验学习伴侣运行日志的"不间断"性。
 *
 * 校验两件事（对应用户要求：显式、持久、不间断）：
 *   1. seq 连续性：同一 learner 内 seq 必须严格 +1，缺口即报
 *   2. 哈希链完整性：每行 prev_hash 必须等于上一行 hash
 *
 * Usage:
 *   node scripts/companion-verify-log.mjs                 # 校验系统级 + 所有 learner
 *   node scripts/companion-verify-log.mjs --learner <id>
 *   node scripts/companion-verify-log.mjs --since 2026-10-01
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

async function verifyLearner(key, since) {
  const dir = path.join(LEDGER_DIR, key);
  let files;
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith('.jsonl')).sort();
  } catch {
    return null;
  }

  const report = { key, learnerId: null, events: 0, firstSeq: null, lastSeq: null, gaps: [], broken: [], hashMismatch: [], firstAt: null, lastAt: null };
  let prevHash = null;
  let expectedSeq = null;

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
      if (report.firstSeq === null) report.firstSeq = event.seq;
      if (report.firstAt === null) report.firstAt = event.at;
      report.lastSeq = event.seq;
      report.lastAt = event.at;

      if (expectedSeq !== null && event.seq !== expectedSeq) {
        report.gaps.push({ expected: expectedSeq, got: event.seq, at: event.at });
      }
      expectedSeq = event.seq + 1;

      if ((event.prevHash ?? null) !== (prevHash ?? null)) {
        report.broken.push({ seq: event.seq, at: event.at });
      }
      if (expectedHash(event) !== event.hash) {
        report.hashMismatch.push({ seq: event.seq, at: event.at });
      }
      prevHash = event.hash;
    }
  }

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
  for (const key of targets) {
    const report = await verifyLearner(key, since);
    if (!report) continue;
    const clean = report.gaps.length === 0 && report.broken.length === 0 && report.hashMismatch.length === 0;
    ok = ok && clean;

    console.log(`\n[verify] learner=${report.learnerId ?? decodeKey(key)} (${key})`);
    console.log(`  events         : ${report.events}`);
    console.log(`  seq range      : ${report.firstSeq} .. ${report.lastSeq}`);
    if (report.firstAt) {
      console.log(`  time range     : ${new Date(report.firstAt).toISOString()} .. ${new Date(report.lastAt).toISOString()}`);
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
    console.log(`  verdict        : ${clean ? 'OK (uninterrupted, untampered)' : 'FAIL'}`);
  }

  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error('[verify] failed', error);
  process.exit(1);
});
