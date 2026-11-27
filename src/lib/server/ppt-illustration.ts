import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { SlideLayoutHint } from '@/lib/types';

/**
 * 本地 SVG 教学插图生成器：不调用任何外部图像 API。
 * 根据 slide 的 title / bullets / visualDirection / layoutHint 选择构图，
 * 用已安装的 sharp 栅格化为 PNG base64；sharp 缺失时返回 null，
 * 由 video-ppt.ts 降级为纯 pptxgenjs 形状。
 */

export type TeachingIllustrationKind = 'cards' | 'process' | 'compare' | 'bars' | 'timeline' | 'experiment';

export interface TeachingIllustrationInput {
  title: string;
  bullets: string[];
  visualDirection: string;
  layoutHint?: SlideLayoutHint;
  language: 'zh-CN' | 'en-US' | 'es-ES';
}

const W = 1200;
const H = 760;

/** 与 video-ppt.ts 的 THEME 保持一致（scheme colors 的 hex 来源）。 */
const PALETTE = {
  ink: '#0F172A',
  muted: '#334155',
  panel: '#F1F5F9',
  white: '#FFFFFF',
  blue: '#2563EB',
  cyan: '#0EA5E9',
  indigo: '#4F46E5',
  teal: '#14B8A6',
  amber: '#F59E0B',
  rose: '#E11D48',
} as const;

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/[\u0000-\u001F\u007F]/g, '');
}

function clip(value: string, max: number): string {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function cleanBullets(bullets: string[], maxCount: number, maxLen: number): string[] {
  const items = bullets
    .map((bullet) => String(bullet || '').replace(/^[\s\-•●▪◦\d.、)+]+/, '').trim())
    .filter(Boolean)
    .map((bullet) => clip(bullet, maxLen))
    .slice(0, maxCount);
  return items.length > 0 ? items : ['—'];
}

function accentColors(direction: string): [string, string, string] {
  const text = direction.toLowerCase();
  if (/(green|nature|sustain|绿色|自然|环保|可持续)/.test(text)) {
    return [PALETTE.teal, PALETTE.indigo, PALETTE.cyan];
  }
  if (/(warm|orange|red|energy|暖色|橙|红|活力)/.test(text)) {
    return [PALETTE.amber, PALETTE.rose, PALETTE.blue];
  }
  if (/(purple|violet|creative|紫|创意|人文)/.test(text)) {
    return [PALETTE.indigo, PALETTE.cyan, PALETTE.teal];
  }
  return [PALETTE.blue, PALETTE.cyan, PALETTE.teal];
}

export function resolveIllustrationKind(input: TeachingIllustrationInput): TeachingIllustrationKind {
  const text = `${input.layoutHint || ''} ${input.visualDirection || ''}`.toLowerCase();
  if (/(experiment|lab|实验|操作|试听|试验)/.test(text)) return 'experiment';
  if (input.layoutHint === 'chart-table' || /(chart|data|graph|统计|数据|图表|柱状|趋势)/.test(text)) return 'bars';
  if (input.layoutHint === 'compare' || /(compare|versus|before|after|对比|比较|优劣)/.test(text)) return 'compare';
  if (input.layoutHint === 'timeline' || /(timeline|流程|步骤|阶段|process|flow|step|路径)/.test(text)) return 'timeline';
  if (/(process|flow|arrow|流程|箭头)/.test(text)) return 'process';
  return 'cards';
}

function svgFrame(content: string, title: string, accent: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<rect x="0" y="0" width="${W}" height="${H}" rx="28" fill="${PALETTE.white}"/>
<circle cx="1090" cy="90" r="120" fill="${accent}" opacity="0.07"/>
<circle cx="100" cy="690" r="90" fill="${PALETTE.cyan}" opacity="0.06"/>
<text x="64" y="74" font-family="Arial, Microsoft YaHei, sans-serif" font-size="30" font-weight="700" fill="${PALETTE.ink}">${escapeXml(clip(title, 28))}</text>
<circle cx="46" cy="65" r="9" fill="${accent}"/>
${content}
</svg>`;
}

function cardSvg(items: string[], colors: [string, string, string]): string {
  const perRow = 3;
  const cardW = 336;
  const cardH = 224;
  const gapX = 24;
  const gapY = 26;
  const startX = 64;
  const startY = 126;
  return items.map((label, index) => {
    const x = startX + (index % perRow) * (cardW + gapX);
    const y = startY + Math.floor(index / perRow) * (cardH + gapY);
    const color = colors[index % colors.length];
    const words = label.length > 14 ? [label.slice(0, 14), label.slice(14, 28)] : [label];
    return `<g>
<rect x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="20" fill="${PALETTE.panel}"/>
<circle cx="${x + 48}" cy="${y + 52}" r="22" fill="${color}"/>
<text x="${x + 48}" y="${y + 59}" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="${PALETTE.white}">${String(index + 1).padStart(2, '0')}</text>
${words.map((word, i) => `<text x="${x + 22}" y="${y + 116 + i * 34}" font-family="Arial, Microsoft YaHei, sans-serif" font-size="22" font-weight="${i === 0 ? 700 : 400}" fill="${PALETTE.ink}">${escapeXml(word)}</text>`).join('')}
</g>`;
  }).join('');
}

function processSvg(items: string[], colors: [string, string, string]): string {
  const count = Math.min(items.length, 5);
  const stepW = 208;
  const gap = 22;
  const startX = (W - (count * stepW + (count - 1) * gap)) / 2;
  return items.slice(0, count).map((label, index) => {
    const x = startX + index * (stepW + gap);
    const color = colors[index % colors.length];
    const arrow = index < count - 1
      ? `<path d="M ${x + stepW + 4} 300 L ${x + stepW + 16} 300 M ${x + stepW + 10} 294 L ${x + stepW + 17} 300 L ${x + stepW + 10} 306" stroke="${PALETTE.muted}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
      : '';
    return `<g>
<circle cx="${x + stepW / 2}" cy="286" r="46" fill="${color}"/>
<text x="${x + stepW / 2}" y="296" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" font-weight="700" fill="${PALETTE.white}">${index + 1}</text>
<rect x="${x}" y="370" width="${stepW}" height="128" rx="18" fill="${PALETTE.panel}"/>
<text x="${x + 14}" y="420" font-family="Arial, Microsoft YaHei, sans-serif" font-size="20" font-weight="700" fill="${PALETTE.ink}">${escapeXml(clip(label, 11))}</text>
<text x="${x + 14}" y="452" font-family="Arial, Microsoft YaHei, sans-serif" font-size="16" fill="${PALETTE.muted}">${escapeXml(clip(label.slice(11), 15))}</text>
${arrow}
</g>`;
  }).join('');
}

function compareSvg(items: string[], colors: [string, string, string]): string {
  const pair = [items[0] || 'A', items[1] || 'B'];
  return pair.map((label, index) => {
    const x = index === 0 ? 76 : 626;
    const color = colors[index];
    return `<g>
<rect x="${x}" y="150" width="498" height="532" rx="24" fill="${index === 0 ? PALETTE.panel : PALETTE.white}" stroke="${color}" stroke-width="2"/>
<circle cx="${x + 70}" cy="222" r="30" fill="${color}"/>
<text x="${x + 70}" y="230" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="${PALETTE.white}">${index === 0 ? 'A' : 'B'}</text>
<text x="${x + 34}" y="308" font-family="Arial, Microsoft YaHei, sans-serif" font-size="28" font-weight="700" fill="${PALETTE.ink}">${escapeXml(clip(label, 13))}</text>
${[0, 1, 2].map((row) => `<g>
<circle cx="${x + 48}" cy="${374 + row * 78}" r="9" fill="${color}"/>
<rect x="${x + 72}" y="${366 + row * 78}" width="360" height="14" rx="7" fill="${PALETTE.panel}"/>
<rect x="${x + 72}" y="${366 + row * 78}" width="${210 + row * 45}" height="14" rx="7" fill="${color}" opacity="0.55"/>
</g>`).join('')}
</g>`;
  }).join('') + `<circle cx="600" cy="416" r="42" fill="${PALETTE.white}" stroke="${PALETTE.muted}" stroke-width="2"/>
<text x="600" y="425" text-anchor="middle" font-family="Arial, sans-serif" font-size="19" font-weight="700" fill="${PALETTE.muted}">VS</text>`;
}

function barsSvg(items: string[], colors: [string, string, string], bullets: string[]): string {
  const count = Math.min(Math.max(items.length, 3), 6);
  const numeric = bullets
    .map((bullet) => Number(bullet.replace(/[^\d.]/g, '')))
    .filter((value) => Number.isFinite(value));
  const heights = Array.from({ length: count }, (_, i) => 130 + ((numeric[i] ?? (i + 2) * 17) % 5) * 62);
  const baseY = 620;
  const barW = 112;
  const gap = 58;
  const startX = (W - (count * barW + (count - 1) * gap)) / 2;
  return `<g>
<path d="M 90 ${baseY} L 1110 ${baseY}" stroke="${PALETTE.muted}" stroke-width="2"/>
${heights.map((height, index) => {
  const x = startX + index * (barW + gap);
  const color = colors[index % colors.length];
  return `<g>
<rect x="${x}" y="${baseY - height}" width="${barW}" height="${height}" rx="10" fill="${color}" opacity="${0.55 + (index % 3) * 0.15}"/>
<text x="${x + barW / 2}" y="${baseY - height - 14}" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="${PALETTE.ink}">${numeric[index] ?? index + 1}</text>
<text x="${x + barW / 2}" y="${baseY + 34}" text-anchor="middle" font-family="Arial, Microsoft YaHei, sans-serif" font-size="16" fill="${PALETTE.muted}">${escapeXml(clip(items[index] || '', 8))}</text>
</g>`;
}).join('')}
</g>`;
}

function timelineSvg(items: string[], colors: [string, string, string]): string {
  const count = Math.min(items.length, 5);
  const startX = 110;
  const endX = W - 110;
  const step = (endX - startX) / Math.max(count - 1, 1);
  return `<g>
<path d="M ${startX} 380 L ${endX} 380" stroke="${PALETTE.muted}" stroke-width="3"/>
${items.slice(0, count).map((label, index) => {
  const x = startX + index * step;
  const color = colors[index % colors.length];
  const above = index % 2 === 0;
  const labelY = above ? 314 : 460;
  return `<g>
<circle cx="${x}" cy="380" r="24" fill="${color}"/>
<text x="${x}" y="388" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="${PALETTE.white}">${index + 1}</text>
<rect x="${x - 92}" y="${labelY}" width="184" height="88" rx="16" fill="${PALETTE.panel}"/>
<text x="${x}" y="${labelY + 38}" text-anchor="middle" font-family="Arial, Microsoft YaHei, sans-serif" font-size="18" font-weight="700" fill="${PALETTE.ink}">${escapeXml(clip(label, 12))}</text>
<text x="${x}" y="${labelY + 64}" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="${PALETTE.muted}">STEP ${index + 1}</text>
</g>`;
}).join('')}
</g>`;
}

function experimentSvg(items: string[], colors: [string, string, string]): string {
  const count = Math.min(items.length, 4);
  const stepW = 260;
  const gap = 30;
  const startX = (W - (count * stepW + (count - 1) * gap)) / 2;
  return items.slice(0, count).map((label, index) => {
    const x = startX + index * (stepW + gap);
    const color = colors[index % colors.length];
    const flask = `<g>
<path d="M ${x + stepW / 2 - 10} 176 L ${x + stepW / 2 - 10} 238 L ${x + stepW / 2 - 46} 316 Q ${x + stepW / 2 - 34} 336 ${x + stepW / 2} 336 Q ${x + stepW / 2 + 34} 336 ${x + stepW / 2 + 46} 316 L ${x + stepW / 2 + 10} 238 L ${x + stepW / 2 + 10} 176 Z" fill="${color}" opacity="0.85"/>
<rect x="${x + stepW / 2 - 22}" y="162" width="44" height="16" rx="8" fill="${PALETTE.muted}"/>
<circle cx="${x + stepW / 2 - 12}" cy="300" r="7" fill="${PALETTE.white}" opacity="0.8"/>
<circle cx="${x + stepW / 2 + 14}" cy="310" r="5" fill="${PALETTE.white}" opacity="0.8"/>
</g>`;
    return `<g>
<rect x="${x}" y="140" width="${stepW}" height="500" rx="20" fill="${PALETTE.panel}"/>
${flask}
<circle cx="${x + 34}" cy="176" r="17" fill="${color}"/>
<text x="${x + 34}" y="182" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="${PALETTE.white}">${index + 1}</text>
<text x="${x + 20}" y="422" font-family="Arial, Microsoft YaHei, sans-serif" font-size="20" font-weight="700" fill="${PALETTE.ink}">${escapeXml(clip(label, 13))}</text>
<rect x="${x + 20}" y="450" width="${stepW - 40}" height="10" rx="5" fill="${color}" opacity="0.5"/>
</g>`;
  }).join('');
}

export function buildTeachingIllustrationSvg(input: TeachingIllustrationInput): string {
  const title = input.title || 'Lesson';
  const colors = accentColors(input.visualDirection || '');
  const bullets = cleanBullets(input.bullets || [], 6, 26);
  const kind = resolveIllustrationKind(input);
  const content = kind === 'bars'
    ? barsSvg(bullets, colors, input.bullets || [])
    : kind === 'compare'
      ? compareSvg(bullets, colors)
      : kind === 'timeline'
        ? timelineSvg(bullets, colors)
        : kind === 'process'
          ? processSvg(bullets, colors)
          : kind === 'experiment'
            ? experimentSvg(bullets, colors)
            : cardSvg(bullets, colors);
  return svgFrame(content, title, colors[0]);
}

/** sharp 不可用时返回 null；调用方必须降级为 pptxgenjs 形状。 */
function resolveRasterScript(): string {
  const candidates = [
    path.resolve(process.cwd(), 'src/lib/server/pptx-skill/scripts/render_illustration.cjs'),
    path.resolve(process.cwd(), 'pptx-skill/scripts/render_illustration.cjs'),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0];
}

export async function renderTeachingIllustration(input: TeachingIllustrationInput): Promise<string | null> {
  const svgFile = path.join(tmpdir(), `mymaic-illustration-${randomUUID()}.svg`);
  try {
    writeFileSync(svgFile, buildTeachingIllustrationSvg(input), 'utf8');
    // A separate process avoids webpack's createRequire() replacement in bundled server code.
    const base64 = execFileSync('node', [resolveRasterScript(), svgFile, String(W), String(H)], {
      encoding: 'utf8',
      timeout: 30_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    if (!base64) return null;
    return `image/png;base64,${base64}`;
  } catch (error) {
    console.warn('[ppt-illustration] failed:', error instanceof Error ? error.message : String(error));
    return null;
  } finally {
    try { rmSync(svgFile, { force: true }); } catch { /* temp file already gone */ }
  }
}
