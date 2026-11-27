/**
 * PPTX skill 深集保护：生成代码里必须真实调用 skill 脚本、使用结构化主题，
 * 并保留《人工智能生成合成内容标识办法》要求的封面 AI 标识。
 * 这里只做源码断言，避免测试依赖 python3/lxml 等运行环境。
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

function read(relativePath: string) {
  return readFileSync(`${ROOT}${relativePath}`, 'utf-8');
}

const videoPpt = read('src/lib/server/video-ppt.ts');
const llmPrompt = read('src/lib/server/ppt-llm-generator.ts');
const taskStatus = read('src/lib/server/ppt-task-status.ts');

test('generation calls the pptx skill theme writer and OOXML validator', () => {
  assert.match(videoPpt, /execFileSync\('node', \[script, deckPath, themeFile\]/, 'skill apply_theme.js must run as a CLI process');
  assert.match(videoPpt, /writeFileSync\(themeFile, JSON\.stringify\(THEME\)/, 'theme must be written before the CLI call');
  assert.match(videoPpt, /'apply_theme\.js'/, 'the vendored apply_theme.js must be invoked');
  assert.match(videoPpt, /execFileSync\('python3', \[validator, deckPath\]/, 'validate.py must run on the generated deck');
  assert.match(videoPpt, /'scripts', 'office', 'validate\.py'/, 'validator path must point at the skill script');
});

test('structured THEME has all twelve six-digit hex color slots', () => {
  assert.match(videoPpt, /interface PptxThemeDefinition/);
  assert.match(videoPpt, /const THEME: PptxThemeDefinition/);
  for (const slot of [
    'dk1', 'lt1', 'dk2', 'lt2',
    'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6',
    'hlink', 'folHlink',
  ]) {
    assert.match(videoPpt, new RegExp(`\\b${slot}: '[0-9A-F]{6}'`), `THEME.colors.${slot} must be six hex digits`);
  }
  assert.doesNotMatch(videoPpt, /gradient/i, 'gradient fills are not used');
});

test('decks use scheme colors, multiple masters, and native charts', () => {
  assert.match(videoPpt, /SchemeColor/);
  assert.ok(
    (videoPpt.match(/defineSlideMaster\(/g) || []).length >= 4,
    'at least four slide layouts (title/section/title-only/chart/table) must be defined',
  );
  assert.match(videoPpt, /addSlide\(\{[\s\S]*?masterName/);
  assert.match(videoPpt, /addChart\(/, 'native charts are required');
  assert.match(videoPpt, /isTextBox: true/);
  assert.match(videoPpt, /charSpacing:/);
  assert.match(videoPpt, /objectName:/);
  assert.match(videoPpt, /image\/png;base64/, 'icon cards rasterize SVG to PNG');
});

test('compliance AI label and lively-layout prompt are preserved', () => {
  assert.match(videoPpt, /aiContentCoverLabel\(input\.language\)/, 'video PPT cover must be labeled');
  assert.match(llmPrompt, /生动版式|lively layout|diseno vivo/);
});

test('pipeline version invalidates legacy decks', () => {
  assert.match(taskStatus, /const PPT_GENERATION_PIPELINE_VERSION = 'anthropic-pptx-skill-v1'/);
  assert.match(taskStatus, /generateVideoPptDeck\(structuredDeck\)/);
});

test('NOTICE records the upstream skill and its Apache-2.0 license', () => {
  const notice = read('NOTICE');
  assert.match(notice, /anthropics\/skills/);
  assert.match(notice, /Apache License, Version 2\.0/);
  assert.match(notice, /pptx-skill\/LICENSE\.txt/);
});
