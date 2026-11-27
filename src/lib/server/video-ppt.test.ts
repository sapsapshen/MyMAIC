/**
 * PPTX skill 深集保护：生成代码里必须真实调用 skill 脚本、使用结构化主题，
 * 并保留《人工智能生成合成内容标识办法》要求的封面 AI 标识。
 * 这里只做源码断言，避免测试依赖 python3/lxml 等运行环境。
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildTeachingIllustrationSvg } from './ppt-illustration.ts';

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

test('SKILL.md design rules are injected into all three prompt languages', () => {
  const skill = read('src/lib/server/pptx-skill/SKILL.md');
  assert.match(skill, /## Structured decks/, 'SKILL.md must keep the structured-decks rules');
  assert.match(skill, /## Design Ideas/);
  assert.match(skill, /showTitle/);
  assert.match(skill, /dataLabelPosition/);
  assert.match(llmPrompt, /structured decks/);
  assert.match(llmPrompt, /原生图表必须有标题和数据标签/);
  assert.match(llmPrompt, /Native charts need a title and data labels/);
  assert.match(llmPrompt, /Los graficos nativos deben llevar titulo y etiquetas de datos/);
  assert.match(llmPrompt, /每页至少一种视觉元素|at least one visual element/);
  assert.match(llmPrompt, /cards\/timeline\/compare\/chart-table/);
});

test('normalizeSlide keeps layoutHint and highlightStat end to end', () => {
  assert.match(llmPrompt, /layoutHint: normalizeLayoutHint\(/);
  assert.match(llmPrompt, /highlightStat: normalizeHighlightStat\(/);
  assert.match(llmPrompt, /VALID_LAYOUT_HINTS/);
  assert.match(llmPrompt, /layoutHint: slide\.layoutHint/);
  assert.match(llmPrompt, /highlightStat: slide\.highlightStat/);
  const types = read('src/lib/types.ts');
  assert.match(types, /export type SlideLayoutHint = 'cards' \| 'timeline' \| 'compare' \| 'chart-table'/);
  assert.match(types, /layoutHint\?: SlideLayoutHint;/);
  assert.match(types, /highlightStat\?: string;/);
  assert.match(videoPpt, /highlightStat\?: string;/);
  assert.match(videoPpt, /sanitizePptText\(slideData\.highlightStat \|\| ''\)/);
  assert.match(videoPpt, /pickHighlightStat\(contentBullets\)/, 'LLM stat must fall back to the old picker');
});

test('teaching illustrations are rasterized and inserted into the visual box', () => {
  const illustration = read('src/lib/server/ppt-illustration.ts');
  assert.match(illustration, /export async function renderTeachingIllustration/);
  assert.match(illustration, /render_illustration\.cjs/, 'rasterisation must run in a standalone process, not bundled require');
  assert.match(
    read('src/lib/server/pptx-skill/scripts/render_illustration.cjs'),
    /require\('sharp'\)/,
    'must use the installed sharp, not an image API',
  );
  assert.match(illustration, /image\/png;base64,/);
  assert.match(videoPpt, /renderTeachingIllustration\(\{/);
  assert.match(
    videoPpt,
    /addImage\(\{[\s\S]*?data: illustrationPng[\s\S]*?objectName: `teaching-illustration-\$\{index\}`/,
    'illustration PNG must be added with addImage and an objectName',
  );
  assert.match(videoPpt, /if \(hasIllustration\)[\s\S]*?renderFallbackVisualComposition/, 'sharp-less fallback must remain');
  for (const renderer of [
    'renderContentCards',
    'renderContentTimeline',
    'renderContentCompare',
    'renderContentCompactBullets',
  ]) {
    assert.match(videoPpt, new RegExp(renderer), `${renderer} layout must be wired`);
  }
});

test('illustration SVG has a distinct composition per layout hint', () => {
  const base = {
    title: '关键概念',
    bullets: ['35% 增长', '4 个阶段', '对比方案', '执行步骤'],
    visualDirection: '专业蓝',
    language: 'zh-CN' as const,
  };
  const cards = buildTeachingIllustrationSvg({ ...base, layoutHint: 'cards' });
  const timeline = buildTeachingIllustrationSvg({ ...base, layoutHint: 'timeline' });
  const compare = buildTeachingIllustrationSvg({ ...base, layoutHint: 'compare' });
  const bars = buildTeachingIllustrationSvg({ ...base, layoutHint: 'chart-table' });
  assert.match(cards, /^<svg/);
  assert.match(cards, /rx="20"/);
  const escaped = buildTeachingIllustrationSvg({ ...base, title: 'A & B <C>' });
  assert.match(escaped, /A &amp; B &lt;C&gt;/, 'SVG text must be XML-escaped');
  assert.match(timeline, /STEP 1/);
  assert.match(compare, />VS</);
  assert.match(bars, /stroke-width="2"/);
  assert.notEqual(cards, timeline);
  assert.notEqual(timeline, compare);
  assert.notEqual(compare, bars);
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
