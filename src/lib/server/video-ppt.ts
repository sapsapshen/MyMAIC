import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PptxGenJS from 'pptxgenjs';
import { aiContentCoverLabel } from '@/lib/ai-content-label';
import { renderTeachingIllustration } from '@/lib/server/ppt-illustration';
import type { SlideLayoutHint, SlideVisual } from '@/lib/types';

export interface VideoPptSlide {
  kind?: 'cover' | 'chapter' | 'content' | 'recap';
  chapterTitle?: string;
  title: string;
  bullets: string[];
  narration: string;
  visualDirection?: string;
  /** LLM 提供的版式提示；决定内容页采用 cards/timeline/compare/chart-table 构图。 */
  layoutHint?: SlideLayoutHint;
  /** LLM 提供的大号强调数字；缺失时回退到 pickHighlightStat。 */
  highlightStat?: string;
  visual?: SlideVisual;
}

export interface VideoPptDocument {
  title: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  slides: VideoPptSlide[];
}

export interface GeneratedVideoPptDeck {
  deckId: string;
  filePath: string;
  outputUrl: string;
  slideCount: number;
}

const VIDEO_PPT_DIR = path.join(process.cwd(), '.tmp', 'video-generation', 'ppt');

/**
 * 结构化主题：颜色是 6 位 hex（无 #），由 apply_theme.js 写入 theme1.xml。
 * 生成幻灯片时用 pptx.SchemeColor 引用这些槽位，而不是散落的硬编码 hex。
 * 少数只接受 hex 的选项（chartColors / gridLine.color / shadow.color）从 THEME.colors 取值。
 */
interface PptxThemeColors {
  dk1: string;
  lt1: string;
  dk2: string;
  lt2: string;
  accent1: string;
  accent2: string;
  accent3: string;
  accent4: string;
  accent5: string;
  accent6: string;
  hlink: string;
  folHlink: string;
}

interface PptxThemeDefinition {
  name: string;
  headFontFace: string;
  bodyFontFace: string;
  colors: PptxThemeColors;
}

const THEME: PptxThemeDefinition = {
  name: 'MyMAIC Classroom',
  headFontFace: 'Microsoft YaHei',
  bodyFontFace: 'Microsoft YaHei',
  colors: {
    dk1: '0F172A',
    lt1: 'FFFFFF',
    dk2: '334155',
    lt2: 'F1F5F9',
    accent1: '2563EB',
    accent2: '0EA5E9',
    accent3: '4F46E5',
    accent4: '14B8A6',
    accent5: 'F59E0B',
    accent6: 'E11D48',
    hlink: '2563EB',
    folHlink: '4F46E5',
  },
};

type SchemeColor = PptxGenJS.SchemeColor;

// pptxgenjs 的 SchemeColor 只在实例上暴露（4.0.1），模块级静态属性不存在。
const SCHEME = new PptxGenJS().SchemeColor;

interface VisualTheme {
  accent: SchemeColor;
  accentSecondary: SchemeColor;
  panelFill: SchemeColor;
  panelLine: SchemeColor;
  cardFill: SchemeColor;
  /** 只给 hex-only 选项使用（chartColors、gridLine.color、shadow.color）。 */
  chartHex: string[];
  shadowHex: string;
}

const DEFAULT_VISUAL_THEME: VisualTheme = {
  accent: SCHEME.accent1,
  accentSecondary: SCHEME.accent2,
  panelFill: SCHEME.background2,
  panelLine: SCHEME.accent1,
  cardFill: SCHEME.background1,
  chartHex: [THEME.colors.accent1, THEME.colors.accent2, THEME.colors.accent4],
  shadowHex: THEME.colors.dk2,
};

function resolveVisualTheme(visualDirection: string): VisualTheme {
  const direction = visualDirection.toLowerCase();

  if (/(绿色|自然|环保|可持续|green|nature|sustain)/.test(direction)) {
    return {
      ...DEFAULT_VISUAL_THEME,
      accent: SCHEME.accent4,
      accentSecondary: SCHEME.accent3,
      chartHex: [THEME.colors.accent4, THEME.colors.accent3, THEME.colors.accent2],
    };
  }

  if (/(暖色|橙|红|活力|warm|orange|red|energy)/.test(direction)) {
    return {
      ...DEFAULT_VISUAL_THEME,
      accent: SCHEME.accent5,
      accentSecondary: SCHEME.accent6,
      chartHex: [THEME.colors.accent5, THEME.colors.accent6, THEME.colors.accent1],
    };
  }

  if (/(紫|创意|人文|purple|violet|creative)/.test(direction)) {
    return {
      ...DEFAULT_VISUAL_THEME,
      accent: SCHEME.accent3,
      accentSecondary: SCHEME.accent2,
      chartHex: [THEME.colors.accent3, THEME.colors.accent2, THEME.colors.accent4],
    };
  }

  return DEFAULT_VISUAL_THEME;
}

function includesVisualDirection(visualDirection: string, terms: RegExp) {
  return terms.test(visualDirection.toLowerCase());
}

function sanitizePptText(value: string) {
  return String(value || '')
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[•●▪◦]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .trim();
}

function sanitizeFileSegment(value: string) {
  return value
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
}

function deckIdFromTitle(title: string) {
  const base = sanitizeFileSegment(title) || 'deck';
  const timestamp = Date.now();
  const random = Math.random().toString(36).slice(2, 6);
  return `${timestamp}-${random}-${base}`;
}

/** 从要点里挑一个可大号强调的关键数字，避免空泛排版。 */
function pickHighlightStat(bullets: string[]): string | null {
  for (const bullet of bullets) {
    const withUnit = bullet.match(/(\d[\d,]*(?:\.\d+)?\s*(?:%|％|倍|小时|人|个|分|点|年|月|天|元|万|亿|px|ms))/);
    if (withUnit) return withUnit[1].replace(/\s+/g, '');
    const plain = bullet.match(/\b(\d[\d,]{1,}(?:\.\d+)?)\b/);
    if (plain) return plain[1];
  }
  return null;
}

/** layoutHint 缺失时从 visual/direction 推断；图表与表格始终走 chart-table 构图。 */
function resolveSlideLayoutHint(slide: VideoPptSlide): SlideLayoutHint {
  if (slide.visual?.type === 'chart' || slide.visual?.type === 'table') return 'chart-table';
  const hint = slide.layoutHint;
  if (hint === 'cards' || hint === 'timeline' || hint === 'compare' || hint === 'chart-table') return hint;
  const direction = (slide.visualDirection || '').toLowerCase();
  if (slide.visual?.type === 'diagram' && slide.visual.variant === 'compare') return 'compare';
  if (slide.visual?.type === 'diagram' && slide.visual.variant === 'process') return 'timeline';
  if (/(timeline|流程|步骤|时间线|process|flow|step|阶段)/.test(direction)) return 'timeline';
  if (/(compare|对比|比较|versus|vs\b)/.test(direction)) return 'compare';
  return 'cards';
}

function resolveSkillDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'src/lib/server/pptx-skill'),
    // Next.js standalone ships only runtime files; postbuild copies the skill here.
    path.resolve(process.cwd(), 'pptx-skill'),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'pptx-skill'),
  ];
  for (const candidate of candidates) {
    if (existsSync(path.join(candidate, 'scripts', 'apply_theme.js'))) return candidate;
  }
  return candidates[0];
}

async function applySkillTheme(deckPath: string, skillDir: string) {
  // Webpack replaces createRequire() in bundled server code, so run the vendored
  // skill as a CLI process instead. The script edits the deck in place.
  const script = path.join(skillDir, 'scripts', 'apply_theme.js');
  const themeFile = path.join(tmpdir(), `mymaic-pptx-theme-${randomUUID()}.json`);
  try {
    writeFileSync(themeFile, JSON.stringify(THEME), 'utf8');
    const output = execFileSync('node', [script, deckPath, themeFile], {
      cwd: skillDir,
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    console.log(`[pptx-skill] applied theme "${THEME.name}" to ${deckPath}:`, output.trim().slice(0, 200));
  } catch (error) {
    // 主题美化是增强项：失败时保留 pptxgenjs 原始 deck，不阻断生成。
    console.warn('[pptx-skill] applyTheme skipped:', error instanceof Error ? error.message : String(error));
  } finally {
    try { rmSync(themeFile, { force: true }); } catch { /* temp file already gone */ }
  }
}

function runSkillValidation(deckPath: string, skillDir: string) {
  const validator = path.join(skillDir, 'scripts', 'office', 'validate.py');
  try {
    const output = execFileSync('python3', [validator, deckPath], {
      cwd: skillDir,
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    console.log(`[pptx-skill] validate.py passed for ${deckPath}`, output.trim().slice(0, 800));
  } catch (error) {
    const failure = error as { code?: number | string; message?: string; stderr?: string };
    if (failure.code === 'ENOENT') {
      console.warn('[pptx-skill] python3 unavailable, skipped validate.py');
      return;
    }
    const detail = (failure.stderr || failure.message || String(error)).trim().slice(0, 1200);
    if (/ModuleNotFoundError|ImportError/.test(detail)) {
      console.warn(`[pptx-skill] validate.py skipped: missing Python validator dependency (e.g. lxml/defusedxml). ${detail}`);
      return;
    }
    console.warn(`[pptx-skill] validate.py warning for ${deckPath}:`, detail);
  }
}

/** 5 个 master：封面 / 章节 / 标题正文 / 图表 / 表格；页脚、logo、页码都在 layout 上。 */
function defineDeckMasters(pptx: PptxGenJS) {
  const C = pptx.SchemeColor;
  const commonSlideNumber = {
    x: 12.25,
    y: 7.16,
    w: 0.55,
    h: 0.24,
    fontFace: THEME.bodyFontFace,
    fontSize: 9,
    color: C.text2,
    align: 'right' as const,
    margin: 0,
  };
  const footerRule = (objectName: string) => ({
    rect: {
      x: 0.5,
      y: 7.08,
      w: 12.33,
      h: 0.012,
      fill: { color: C.background2 },
      line: { color: C.background2 },
      objectName,
    },
  });
  const logoText = (objectName: string) => ({
    text: {
      text: 'MyMAIC',
      options: {
        x: 0.55,
        y: 7.13,
        w: 2.2,
        h: 0.24,
        fontFace: THEME.bodyFontFace,
        fontSize: 9,
        bold: true,
        charSpacing: 1,
        color: C.text2,
        isTextBox: true,
        margin: 0,
        objectName,
      },
    },
  });
  const titlePlaceholder = (name: string): PptxGenJS.PlaceholderProps => ({
    name,
    type: 'title',
    x: 0.78,
    y: 0.62,
    w: 11.8,
    h: 0.78,
    fontFace: THEME.headFontFace,
    fontSize: 25,
    bold: true,
    color: C.text1,
    valign: 'middle',
    margin: 0,
  });

  pptx.defineSlideMaster({
    title: 'title',
    background: { color: C.accent1 },
    slideNumber: commonSlideNumber,
    objects: [
      { rect: { x: 10.4, y: 0.36, w: 2.6, h: 2.6, fill: { color: C.accent2, transparency: 32 }, line: { color: C.accent2, transparency: 100 }, objectName: 'cover-orb-right' } },
      { rect: { x: 0.15, y: 5.88, w: 1.55, h: 1.55, fill: { color: C.background1, transparency: 50 }, line: { color: C.background1, transparency: 100 }, objectName: 'cover-orb-left' } },
      { rect: { x: 0.72, y: 0.78, w: 12, h: 5.75, fill: { color: C.background1 }, line: { color: C.background1 }, objectName: 'cover-panel' } },
      { placeholder: { options: { name: 'coverLabel', type: 'body', x: 1.1, y: 1.0, w: 11.2, h: 0.35, fontFace: THEME.bodyFontFace, fontSize: 11, color: C.text2, margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'coverTitle', type: 'title', x: 1.1, y: 1.45, w: 11.2, h: 1.6, fontFace: THEME.headFontFace, fontSize: 38, bold: true, color: C.text1, valign: 'middle', margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'coverBody', type: 'body', x: 1.2, y: 3.35, w: 10.4, h: 2.2, fontFace: THEME.bodyFontFace, fontSize: 19, color: C.text2, breakLine: true, margin: 0 }, text: '' } },
      footerRule('cover-footer-rule'),
      logoText('cover-logo'),
    ],
  });

  pptx.defineSlideMaster({
    title: 'section',
    background: { color: C.background2 },
    slideNumber: commonSlideNumber,
    objects: [
      { rect: { x: 0.8, y: 1.4, w: 12, h: 4.8, fill: { color: C.background1 }, line: { color: C.accent1 }, objectName: 'section-panel' } },
      { rect: { x: 0.8, y: 1.4, w: 0.24, h: 4.8, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: 'section-accent-bar' } },
      { placeholder: { options: { name: 'sectionTitle', type: 'title', x: 1.3, y: 2.0, w: 10.8, h: 1.7, fontFace: THEME.headFontFace, fontSize: 34, bold: true, color: C.text1, valign: 'middle', margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'sectionBody', type: 'body', x: 1.35, y: 3.65, w: 10.6, h: 1.95, fontFace: THEME.bodyFontFace, fontSize: 18, color: C.text2, breakLine: true, margin: 0 }, text: '' } },
      footerRule('section-footer-rule'),
      logoText('section-logo'),
    ],
  });

  pptx.defineSlideMaster({
    title: 'title-only',
    background: { color: C.background2 },
    slideNumber: commonSlideNumber,
    objects: [
      { rect: { x: 0.42, y: 0.34, w: 12.45, h: 6.86, fill: { color: C.background1 }, line: { color: C.background2 }, objectName: 'content-card' } },
      { rect: { x: 0.42, y: 0.34, w: 12.45, h: 0.18, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: 'content-accent-bar' } },
      { placeholder: { options: titlePlaceholder('slideTitle'), text: '' } },
      footerRule('content-footer-rule'),
      logoText('content-logo'),
    ],
  });

  pptx.defineSlideMaster({
    title: 'chart',
    background: { color: C.background1 },
    slideNumber: commonSlideNumber,
    objects: [
      { rect: { x: 0.42, y: 0.34, w: 12.45, h: 6.86, fill: { color: C.background1 }, line: { color: C.background2 }, objectName: 'chart-card' } },
      { rect: { x: 0.42, y: 0.34, w: 12.45, h: 0.18, fill: { color: C.accent2 }, line: { color: C.accent2 }, objectName: 'chart-accent-bar' } },
      { placeholder: { options: titlePlaceholder('chartSlideTitle'), text: '' } },
      { placeholder: { options: { name: 'chartNote', type: 'body', x: 0.9, y: 6.25, w: 11.5, h: 0.7, fontFace: THEME.bodyFontFace, fontSize: 11, italic: true, color: C.text2, margin: 0 }, text: '' } },
      footerRule('chart-footer-rule'),
      logoText('chart-logo'),
    ],
  });

  pptx.defineSlideMaster({
    title: 'table',
    background: { color: C.background1 },
    slideNumber: commonSlideNumber,
    objects: [
      { rect: { x: 0.42, y: 0.34, w: 12.45, h: 6.86, fill: { color: C.background1 }, line: { color: C.background2 }, objectName: 'table-card' } },
      { rect: { x: 0.42, y: 0.34, w: 12.45, h: 0.18, fill: { color: C.accent4 }, line: { color: C.accent4 }, objectName: 'table-accent-bar' } },
      { placeholder: { options: titlePlaceholder('tableSlideTitle'), text: '' } },
      { placeholder: { options: { name: 'tableNote', type: 'body', x: 0.9, y: 6.25, w: 11.5, h: 0.7, fontFace: THEME.bodyFontFace, fontSize: 11, italic: true, color: C.text2, margin: 0 }, text: '' } },
      footerRule('table-footer-rule'),
      logoText('table-logo'),
    ],
  });
}

function renderDirectionCues(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  args: {
    x: number;
    y: number;
    w: number;
    h: number;
    direction: string;
    theme: VisualTheme;
  },
) {
  if (!includesVisualDirection(args.direction, /多模态|文本|语音|视频|multimodal|text|voice|audio|video/)) {
    return;
  }

  const cueY = args.y + args.h + 0.12;
  const cueW = (args.w - 0.16) / 3;
  const cueX = [args.x, args.x + cueW + 0.08, args.x + (cueW + 0.08) * 2];
  const C = pptx.SchemeColor;

  cueX.forEach((x, index) => {
    slide.addShape(pptx.ShapeType.roundRect, {
      x,
      y: cueY,
      w: cueW,
      h: 0.34,
      fill: { color: C.background1 },
      line: { color: C.accent1 },
      objectName: `direction-cue-${index}`,
    });

    if (index === 0) {
      slide.addShape(pptx.ShapeType.rect, {
        x: x + cueW / 2 - 0.08,
        y: cueY + 0.07,
        w: 0.16,
        h: 0.2,
        fill: { color: C.accent1 },
        line: { color: C.accent1 },
        objectName: 'direction-cue-text',
      });
      [0.1, 0.16].forEach((offset, lineIndex) => slide.addShape(pptx.ShapeType.rect, {
        x: x + cueW / 2 - 0.045,
        y: cueY + offset,
        w: 0.09,
        h: 0.012,
        fill: { color: C.background1 },
        line: { color: C.background1, transparency: 100 },
        objectName: `direction-cue-text-line-${lineIndex}`,
      }));
    } else if (index === 1) {
      [0.08, 0.14, 0.2].forEach((height, barIndex) => slide.addShape(pptx.ShapeType.roundRect, {
        x: x + cueW / 2 - 0.12 + barIndex * 0.08,
        y: cueY + (0.27 - height) / 2,
        w: 0.04,
        h: height,
        fill: { color: C.accent2 },
        line: { color: C.accent2 },
        objectName: `direction-cue-audio-bar-${barIndex}`,
      }));
    } else {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: x + cueW / 2 - 0.11,
        y: cueY + 0.08,
        w: 0.22,
        h: 0.18,
        fill: { color: C.accent1 },
        line: { color: C.accent1 },
        objectName: 'direction-cue-video',
      });
      slide.addText('▶', {
        x: x + cueW / 2 - 0.06,
        y: cueY + 0.085,
        w: 0.12,
        h: 0.14,
        fontFace: THEME.bodyFontFace,
        fontSize: 8,
        bold: true,
        color: C.background1,
        align: 'center',
        valign: 'middle',
        margin: 0,
        isTextBox: true,
        objectName: 'direction-cue-video-icon',
      });
    }
  });
}

let iconLoaderState: 'unknown' | 'ready' | 'unavailable' = 'unknown';

/**
 * react-icons -> SVG -> sharp 栅格化（>=256px）-> base64 PNG。
 * react-icons / sharp 任一缺失时静默降级为几何图形卡片，不安装依赖。
 */
async function renderIconPng(direction: string, index: number): Promise<string | null> {
  try {
    const nodeRequire = createRequire('/');
    if (iconLoaderState === 'unknown') {
      const icons = nodeRequire(['react-icons', 'fa'].join('/'));
      iconLoaderState = icons && typeof icons === 'object' ? 'ready' : 'unavailable';
    }
    if (iconLoaderState !== 'ready') return null;

    const React = nodeRequire('react');
    const ReactDOMServer = nodeRequire(['react-dom', 'server'].join('/'));
    const icons = nodeRequire(['react-icons', 'fa'].join('/'));
    const markers = /流程|步骤|process|flow|step/i.test(direction)
      ? ['FaProjectDiagram', 'FaListOl', 'FaRoute']
      : /对比|compare|versus|vs\b/i.test(direction)
        ? ['FaBalanceScale', 'FaColumns', 'FaExchangeAlt']
        : /多模态|文本|语音|视频|multimodal|text|voice|audio|video/i.test(direction)
          ? ['FaCommentDots', 'FaVolumeUp', 'FaVideo']
          : ['FaLightbulb', 'FaChartBar', 'FaCubes'];
    const Icon = markers.map((name) => icons[name]).find(Boolean) || icons.FaLightbulb;
    if (!Icon) return null;

    const svg = ReactDOMServer.renderToStaticMarkup(
      React.createElement(Icon, { size: 256, color: `#${THEME.colors.accent1}` }),
    );
    const sharp = nodeRequire('sharp');
    const png = await sharp(Buffer.from(svg)).resize(256, 256, { fit: 'contain' }).png().toBuffer();
    return `image/png;base64,${png.toString('base64')}`;
  } catch {
    iconLoaderState = 'unavailable';
    return null;
  }
}

function renderFallbackVisualComposition(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  args: {
    x: number;
    y: number;
    w: number;
    h: number;
    direction: string;
    theme: VisualTheme;
    iconPng?: string | null;
  },
) {
  const C = pptx.SchemeColor;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: args.x,
    y: args.y,
    w: args.w,
    h: args.h,
    fill: { color: args.theme.panelFill },
    line: { color: args.theme.panelLine },
    shadow: { type: 'outer', color: args.theme.shadowHex, blur: 6, offset: 2, angle: 45, opacity: 0.12 },
    objectName: 'fallback-panel',
  });

  const useComparison = includesVisualDirection(args.direction, /对比|比较|compare|versus|vs\b/);
  const useProcess = !useComparison && includesVisualDirection(args.direction, /流程|步骤|路径|process|flow|step/);

  if (useComparison) {
    [0, 1].forEach((column) => {
      const x = args.x + 0.24 + column * (args.w / 2 - 0.06);
      slide.addShape(pptx.ShapeType.roundRect, {
        x,
        y: args.y + 0.7,
        w: args.w / 2 - 0.42,
        h: args.h - 1.35,
        fill: { color: column === 0 ? C.background1 : C.background2 },
        line: { color: C.accent1 },
        objectName: `compare-card-${column}`,
      });
      if (args.iconPng) {
        slide.addImage({
          data: args.iconPng,
          x: x + (args.w / 2 - 0.42) / 2 - 0.22,
          y: args.y + 1.0,
          w: 0.44,
          h: 0.44,
          objectName: `compare-icon-${column}`,
        });
      } else {
        slide.addShape(pptx.ShapeType.ellipse, {
          x: x + (args.w / 2 - 0.42) / 2 - 0.18,
          y: args.y + 1.12,
          w: 0.36,
          h: 0.36,
          fill: { color: column === 0 ? C.accent1 : C.accent2 },
          line: { color: column === 0 ? C.accent1 : C.accent2 },
          objectName: `compare-geometric-icon-${column}`,
        });
      }
    });
  } else {
    const count = useProcess ? 4 : 3;
    const nodeW = (args.w - 0.62 - (count - 1) * 0.12) / count;
    for (let index = 0; index < count; index += 1) {
      const x = args.x + 0.28 + index * (nodeW + 0.12);
      const y = useProcess ? args.y + args.h / 2 - 0.32 : args.y + 1.05 + (index % 2) * 0.78;
      slide.addShape(pptx.ShapeType.roundRect, {
        x,
        y,
        w: nodeW,
        h: 0.64,
        fill: { color: index % 2 === 0 ? C.background1 : C.background2 },
        line: { color: C.accent1 },
        objectName: `process-card-${index}`,
      });
      if (args.iconPng) {
        slide.addImage({
          data: args.iconPng,
          x: x + nodeW / 2 - 0.14,
          y: y + 0.18,
          w: 0.28,
          h: 0.28,
          objectName: `process-icon-${index}`,
        });
      } else {
        slide.addShape(pptx.ShapeType.ellipse, {
          x: x + nodeW / 2 - 0.1,
          y: y + 0.22,
          w: 0.2,
          h: 0.2,
          fill: { color: index % 2 === 0 ? C.accent1 : C.accent2 },
          line: { color: index % 2 === 0 ? C.accent1 : C.accent2 },
          objectName: `process-geometric-icon-${index}`,
        });
      }
    }
  }

  renderDirectionCues(slide, pptx, args);
}

function renderChartVisual(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  visual: Extract<SlideVisual, { type: 'chart' }>,
  box: { x: number; y: number; w: number; h: number },
  theme: VisualTheme,
  visualDirection: string,
) {
  const C = pptx.SchemeColor;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: { color: C.background1 },
    line: { color: C.accent2 },
    shadow: { type: 'outer', color: theme.shadowHex, blur: 6, offset: 2, angle: 45, opacity: 0.12 },
    objectName: 'chart-panel',
  });

  const title = sanitizePptText(visual.title || 'Chart');
  slide.addText(title, {
    x: box.x + 0.18,
    y: box.y + 0.12,
    w: box.w - 0.36,
    h: 0.28,
    fontFace: THEME.headFontFace,
    fontSize: 11,
    bold: true,
    color: C.accent1,
    align: 'left',
    charSpacing: 1,
    margin: 0,
    isTextBox: true,
    objectName: 'chart-heading',
  });

  const chartType = visual.chartType === 'line'
    ? pptx.ChartType.line
    : visual.chartType === 'pie'
      ? pptx.ChartType.pie
      : pptx.ChartType.bar;

  const chartData = visual.series.map((entry) => ({
    name: sanitizePptText(entry.name) || 'Series',
    labels: visual.categories.map((category) => sanitizePptText(category)),
    values: entry.values,
  }));

  // chartColors / catGridLine.color 只接受 hex；使用主题槽位，避免 apply_theme.js 拒绝 scheme token。
  slide.addChart(chartType, chartData, {
    x: box.x + 0.14,
    y: box.y + 0.42,
    w: box.w - 0.28,
    h: box.h - 0.56,
    showTitle: true,
    title,
    titleFontFace: '+mn-lt',
    titleFontSize: 11,
    titleColor: THEME.colors.dk1,
    showValue: true,
    dataLabelPosition: visual.chartType === 'pie' ? 'ctr' : 'outEnd',
    dataLabelFontFace: '+mn-lt',
    dataLabelFontSize: 9,
    showLegend: visual.series.length > 1,
    legendPos: 'b',
    legendFontFace: '+mn-lt',
    chartColors: theme.chartHex,
    catGridLine: { style: 'none', color: THEME.colors.lt2 },
    valGridLine: { style: 'none', color: THEME.colors.lt2 },
    catAxisLabelFontFace: '+mn-lt',
    valAxisLabelFontFace: '+mn-lt',
    catAxisLineShow: false,
    valAxisLineShow: false,
    objectName: 'native-chart',
  });

  renderDirectionCues(slide, pptx, { ...box, direction: visualDirection, theme });
}

function renderTableVisual(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  visual: Extract<SlideVisual, { type: 'table' }>,
  box: { x: number; y: number; w: number; h: number },
  theme: VisualTheme,
  visualDirection: string,
) {
  const C = pptx.SchemeColor;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: { color: C.background1 },
    line: { color: C.accent4 },
    shadow: { type: 'outer', color: theme.shadowHex, blur: 6, offset: 2, angle: 45, opacity: 0.12 },
    objectName: 'table-panel',
  });

  const title = sanitizePptText(visual.title || 'Table');
  slide.addText(title, {
    x: box.x + 0.18,
    y: box.y + 0.12,
    w: box.w - 0.36,
    h: 0.28,
    fontFace: THEME.headFontFace,
    fontSize: 11,
    bold: true,
    color: C.accent1,
    align: 'left',
    charSpacing: 1,
    margin: 0,
    isTextBox: true,
    objectName: 'table-heading',
  });

  const headerRow = visual.headers.map((header) => ({
    text: sanitizePptText(header),
    options: {
      bold: true,
      color: C.background1,
      fill: { color: C.accent1 },
      align: 'center' as const,
      valign: 'middle' as const,
      fontFace: THEME.bodyFontFace,
      fontSize: 10,
    },
  }));

  const bodyRows = visual.rows.map((row, rowIndex) =>
    row.map((cell) => ({
      text: sanitizePptText(cell),
      options: {
        color: C.text1,
        fill: { color: rowIndex % 2 === 0 ? C.background1 : C.background2 },
        align: 'left' as const,
        valign: 'middle' as const,
        fontFace: THEME.bodyFontFace,
        fontSize: 10,
      },
    })),
  );

  slide.addTable([headerRow, ...bodyRows], {
    x: box.x + 0.16,
    y: box.y + 0.46,
    w: box.w - 0.32,
    h: box.h - 0.62,
    border: [
      { pt: 0.5, color: THEME.colors.lt2 },
      { pt: 0.5, color: THEME.colors.lt2 },
      { pt: 0.5, color: THEME.colors.lt2 },
      { pt: 0.5, color: THEME.colors.lt2 },
    ],
    colW: visual.headers.map(() => (box.w - 0.32) / Math.max(visual.headers.length, 1)),
    objectName: 'native-table',
  });

  renderDirectionCues(slide, pptx, { ...box, direction: visualDirection, theme });
}

function renderDiagramVisual(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  visual: Extract<SlideVisual, { type: 'diagram' }>,
  box: { x: number; y: number; w: number; h: number },
  theme: VisualTheme,
  visualDirection: string,
  iconPng?: string | null,
) {
  const C = pptx.SchemeColor;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: { color: C.background1 },
    line: { color: C.accent1 },
    shadow: { type: 'outer', color: theme.shadowHex, blur: 6, offset: 2, angle: 45, opacity: 0.12 },
    objectName: 'diagram-panel',
  });

  const title = sanitizePptText(visual.title || 'Diagram');
  slide.addText(title, {
    x: box.x + 0.18,
    y: box.y + 0.12,
    w: box.w - 0.36,
    h: 0.28,
    fontFace: THEME.headFontFace,
    fontSize: 11,
    bold: true,
    color: C.accent1,
    align: 'left',
    charSpacing: 1,
    margin: 0,
    isTextBox: true,
    objectName: 'diagram-heading',
  });

  const items = visual.items.slice(0, 5);
  const contentTop = box.y + 0.48;
  const contentHeight = box.h - 0.64;

  if (visual.variant === 'process') {
    const stepH = Math.min(0.72, contentHeight / Math.max(items.length, 1) - 0.08);
    items.forEach((item, index) => {
      const y = contentTop + index * (stepH + 0.1);
      slide.addShape(pptx.ShapeType.ellipse, {
        x: box.x + 0.2,
        y,
        w: 0.38,
        h: 0.38,
        fill: { color: C.accent1 },
        line: { color: C.accent1 },
        objectName: `process-step-badge-${index}`,
      });
      slide.addText(String(index + 1), {
        x: box.x + 0.2,
        y,
        w: 0.38,
        h: 0.38,
        fontFace: THEME.bodyFontFace,
        fontSize: 11,
        bold: true,
        color: C.background1,
        align: 'center',
        valign: 'middle',
        margin: 0,
        isTextBox: true,
        objectName: `process-step-number-${index}`,
      });
      slide.addShape(pptx.ShapeType.roundRect, {
        x: box.x + 0.7,
        y,
        w: box.w - 0.92,
        h: stepH,
        fill: { color: C.background1 },
        line: { color: C.accent1 },
        objectName: `process-step-card-${index}`,
      });
      slide.addText(sanitizePptText(item.label), {
        x: box.x + 0.84,
        y: y + 0.04,
        w: box.w - 1.16,
        h: 0.28,
        fontFace: THEME.bodyFontFace,
        fontSize: 11,
        bold: true,
        color: C.text1,
        margin: 0,
        isTextBox: true,
        objectName: `process-step-label-${index}`,
      });
      if (item.detail) {
        slide.addText(sanitizePptText(item.detail), {
          x: box.x + 0.84,
          y: y + 0.3,
          w: box.w - 1.16,
          h: Math.max(0.22, stepH - 0.34),
          fontFace: THEME.bodyFontFace,
          fontSize: 9,
          color: C.text2,
          margin: 0,
          isTextBox: true,
          objectName: `process-step-detail-${index}`,
        });
      }
    });
    renderDirectionCues(slide, pptx, { ...box, direction: visualDirection, theme });
    return;
  }

  if (visual.variant === 'compare') {
    const pair = items.slice(0, 2);
    const cardW = (box.w - 0.56) / Math.max(pair.length, 1);
    pair.forEach((item, index) => {
      const x = box.x + 0.2 + index * (cardW + 0.16);
      slide.addShape(pptx.ShapeType.roundRect, {
        x,
        y: contentTop,
        w: cardW,
        h: contentHeight - 0.08,
        fill: { color: index === 0 ? C.background2 : C.background1 },
        line: { color: index === 0 ? C.accent1 : C.accent2 },
        shadow: { type: 'outer', color: theme.shadowHex, blur: 6, offset: 2, angle: 45, opacity: 0.12 },
        objectName: `compare-card-${index}`,
      });
      if (iconPng) {
        slide.addImage({
          data: iconPng,
          x: x + cardW / 2 - 0.24,
          y: contentTop + 0.12,
          w: 0.48,
          h: 0.48,
          objectName: `compare-icon-${index}`,
        });
      } else {
        slide.addShape(pptx.ShapeType.ellipse, {
          x: x + cardW / 2 - 0.16,
          y: contentTop + 0.18,
          w: 0.32,
          h: 0.32,
          fill: { color: index === 0 ? C.accent1 : C.accent2 },
          line: { color: index === 0 ? C.accent1 : C.accent2 },
          objectName: `compare-geometric-icon-${index}`,
        });
      }
      slide.addText(sanitizePptText(item.label), {
        x: x + 0.12,
        y: contentTop + 0.62,
        w: cardW - 0.24,
        h: 0.7,
        fontFace: THEME.headFontFace,
        fontSize: 13,
        bold: true,
        color: C.text1,
        align: 'center',
        margin: 0,
        isTextBox: true,
        objectName: `compare-label-${index}`,
      });
      if (item.detail) {
        slide.addText(sanitizePptText(item.detail), {
          x: x + 0.12,
          y: contentTop + 1.32,
          w: cardW - 0.24,
          h: Math.max(0.3, contentHeight - 1.6),
          fontFace: THEME.bodyFontFace,
          fontSize: 11,
          color: C.text2,
          align: 'center',
          margin: 0,
          isTextBox: true,
          objectName: `compare-detail-${index}`,
        });
      }
    });
    renderDirectionCues(slide, pptx, { ...box, direction: visualDirection, theme });
    return;
  }

  // cards
  const cardH = Math.min(0.9, contentHeight / Math.max(items.length, 1) - 0.08);
  items.forEach((item, index) => {
    const y = contentTop + index * (cardH + 0.08);
    slide.addShape(pptx.ShapeType.roundRect, {
      x: box.x + 0.18,
      y,
      w: box.w - 0.36,
      h: cardH,
      fill: { color: index % 2 === 0 ? C.background1 : C.background2 },
      line: { color: C.accent1 },
      objectName: `card-${index}`,
    });
    if (iconPng) {
      slide.addImage({
        data: iconPng,
        x: box.x + 0.28,
        y: y + (cardH - 0.32) / 2,
        w: 0.32,
        h: 0.32,
        objectName: `card-icon-${index}`,
      });
    } else {
      slide.addShape(pptx.ShapeType.ellipse, {
        x: box.x + 0.3,
        y: y + (cardH - 0.2) / 2,
        w: 0.2,
        h: 0.2,
        fill: { color: index % 2 === 0 ? C.accent1 : C.accent2 },
        line: { color: index % 2 === 0 ? C.accent1 : C.accent2 },
        objectName: `card-geometric-icon-${index}`,
      });
    }
    slide.addText(sanitizePptText(item.label), {
      x: box.x + 0.7,
      y: y + 0.08,
      w: box.w - 1.0,
      h: 0.28,
      fontFace: THEME.bodyFontFace,
      fontSize: 11,
      bold: true,
      color: C.text1,
      margin: 0,
      isTextBox: true,
      objectName: `card-label-${index}`,
    });
    if (item.detail) {
      slide.addText(sanitizePptText(item.detail), {
        x: box.x + 0.7,
        y: y + 0.36,
        w: box.w - 1.0,
        h: Math.max(0.24, cardH - 0.44),
        fontFace: THEME.bodyFontFace,
        fontSize: 9,
        color: C.text2,
        margin: 0,
        isTextBox: true,
        objectName: `card-detail-${index}`,
      });
    }
  });

  renderDirectionCues(slide, pptx, { ...box, direction: visualDirection, theme });
}

function alignVisualWithDirection(visual: SlideVisual | undefined, visualDirection: string) {
  if (!visual || visual.type !== 'diagram') {
    return visual;
  }

  if (includesVisualDirection(visualDirection, /对比|比较|compare|versus|vs\b/)) {
    return { ...visual, variant: 'compare' as const };
  }

  if (includesVisualDirection(visualDirection, /流程|步骤|路径|process|flow|step/)) {
    return { ...visual, variant: 'process' as const };
  }

  return visual;
}

/** SVG 教学插图进入视觉框；PNG base64 必须由 ppt-illustration.ts 生成，sharp 缺失时不调用。 */
function renderIllustrationImage(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  box: { x: number; y: number; w: number; h: number },
  illustrationPng: string,
  index: number,
) {
  const C = pptx.SchemeColor;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: { color: C.background1 },
    line: { color: C.background2 },
    shadow: { type: 'outer', color: THEME.colors.dk2, blur: 6, offset: 2, angle: 45, opacity: 0.1 },
    objectName: `illustration-panel-${index}`,
  });
  // SVG 画布为 1200x760：等比缩放并居中，避免被拉变形。
  const aspect = 1200 / 760;
  const maxW = box.w - 0.2;
  const maxH = box.h - 0.2;
  const imageW = Math.min(maxW, maxH * aspect);
  const imageH = imageW / aspect;
  slide.addImage({
    data: illustrationPng,
    x: box.x + (box.w - imageW) / 2,
    y: box.y + (box.h - imageH) / 2,
    w: imageW,
    h: imageH,
    objectName: `teaching-illustration-${index}`,
  });
}

function renderSlideVisual(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  visual: SlideVisual | undefined,
  visualDirection: string,
  box: { x: number; y: number; w: number; h: number },
  iconPng?: string | null,
  illustrationPng?: string | null,
  index = 0,
) {
  const theme = resolveVisualTheme(visualDirection);
  const directionAlignedVisual = alignVisualWithDirection(visual, visualDirection);
  const hasIllustration = Boolean(illustrationPng);

  if (!directionAlignedVisual || directionAlignedVisual.type === 'none') {
    if (hasIllustration) {
      renderIllustrationImage(slide, pptx, box, illustrationPng as string, index);
      return;
    }
    renderFallbackVisualComposition(slide, pptx, { ...box, direction: visualDirection, theme, iconPng });
    return;
  }

  if (directionAlignedVisual.type === 'chart') {
    const nativeBox = hasIllustration
      ? { x: box.x, y: box.y, w: box.w * 0.62 - 0.08, h: box.h }
      : box;
    renderChartVisual(slide, pptx, directionAlignedVisual, nativeBox, theme, visualDirection);
    if (hasIllustration) {
      renderIllustrationImage(slide, pptx, {
        x: nativeBox.x + nativeBox.w + 0.16,
        y: box.y,
        w: box.w - nativeBox.w - 0.16,
        h: box.h,
      }, illustrationPng as string, index);
    }
    return;
  }

  if (directionAlignedVisual.type === 'table') {
    const nativeBox = hasIllustration
      ? { x: box.x, y: box.y, w: box.w * 0.62 - 0.08, h: box.h }
      : box;
    renderTableVisual(slide, pptx, directionAlignedVisual, nativeBox, theme, visualDirection);
    if (hasIllustration) {
      renderIllustrationImage(slide, pptx, {
        x: nativeBox.x + nativeBox.w + 0.16,
        y: box.y,
        w: box.w - nativeBox.w - 0.16,
        h: box.h,
      }, illustrationPng as string, index);
    }
    return;
  }

  if (directionAlignedVisual.type === 'diagram') {
    if (hasIllustration) {
      renderIllustrationImage(slide, pptx, box, illustrationPng as string, index);
      return;
    }
    renderDiagramVisual(slide, pptx, directionAlignedVisual, box, theme, visualDirection, iconPng);
    return;
  }

  renderFallbackVisualComposition(slide, pptx, { ...box, direction: visualDirection, theme, iconPng });
}

type ContentBox = { x: number; y: number; w: number; h: number };

/** 版式 1：要点变成两列图标卡片，替代「左侧纯文字」。 */
function renderContentCards(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  bullets: string[],
  box: ContentBox,
  theme: VisualTheme,
  index: number,
) {
  const C = pptx.SchemeColor;
  const items = bullets.slice(0, 6);
  const gap = 0.16;
  const cardW = (box.w - gap) / 2;
  const rows = Math.max(1, Math.ceil(items.length / 2));
  const cardH = Math.min(1.05, (box.h - gap * (rows - 1)) / rows);

  items.forEach((bullet, i) => {
    const x = box.x + (i % 2) * (cardW + gap);
    const y = box.y + Math.floor(i / 2) * (cardH + gap);
    const accent = i % 2 === 0 ? theme.accent : theme.accentSecondary;
    slide.addShape(pptx.ShapeType.roundRect, {
      x, y, w: cardW, h: cardH,
      fill: { color: i % 2 === 0 ? C.background1 : C.background2 },
      line: { color: C.accent1 },
      objectName: `content-card-${index}-${i}`,
    });
    slide.addShape(pptx.ShapeType.ellipse, {
      x: x + 0.15, y: y + 0.16, w: 0.34, h: 0.34,
      fill: { color: accent }, line: { color: accent },
      objectName: `content-card-icon-${index}-${i}`,
    });
    slide.addText(String(i + 1), {
      x: x + 0.15, y: y + 0.16, w: 0.34, h: 0.34,
      fontFace: THEME.bodyFontFace, fontSize: 12, bold: true, color: C.background1,
      align: 'center', valign: 'middle', margin: 0, isTextBox: true,
      objectName: `content-card-number-${index}-${i}`,
    });
    slide.addText(sanitizePptText(bullet), {
      x: x + 0.58, y: y + 0.1, w: cardW - 0.72, h: cardH - 0.18,
      fontFace: THEME.bodyFontFace, fontSize: 13, color: C.text1,
      valign: 'middle', margin: 0, isTextBox: true, breakLine: true,
      objectName: `content-card-text-${index}-${i}`,
    });
  });
}

/** 版式 2：要点变成横向时间线/步骤节点。 */
function renderContentTimeline(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  bullets: string[],
  box: ContentBox,
  theme: VisualTheme,
  index: number,
) {
  const C = pptx.SchemeColor;
  const items = bullets.slice(0, 5);
  slide.addShape(pptx.ShapeType.rect, {
    x: box.x, y: box.y + 0.4, w: box.w, h: 0.025,
    fill: { color: C.background2 }, line: { color: C.background2 },
    objectName: `timeline-rail-${index}`,
  });

  items.forEach((bullet, i) => {
    const step = box.w / Math.max(items.length, 1);
    const x = box.x + i * step + 0.1;
    const w = step - 0.2;
    const accent = i % 2 === 0 ? theme.accent : theme.accentSecondary;
    slide.addShape(pptx.ShapeType.ellipse, {
      x: x + w / 2 - 0.19, y: box.y + 0.22, w: 0.38, h: 0.38,
      fill: { color: accent }, line: { color: accent },
      objectName: `timeline-node-${index}-${i}`,
    });
    slide.addText(String(i + 1), {
      x: x + w / 2 - 0.19, y: box.y + 0.22, w: 0.38, h: 0.38,
      fontFace: THEME.bodyFontFace, fontSize: 12, bold: true, color: C.background1,
      align: 'center', valign: 'middle', margin: 0, isTextBox: true,
      objectName: `timeline-number-${index}-${i}`,
    });
    slide.addShape(pptx.ShapeType.roundRect, {
      x, y: box.y + 0.78, w, h: box.h - 0.86,
      fill: { color: i % 2 === 0 ? C.background1 : C.background2 },
      line: { color: C.accent1 },
      objectName: `timeline-card-${index}-${i}`,
    });
    slide.addText(sanitizePptText(bullet), {
      x: x + 0.1, y: box.y + 0.9, w: w - 0.2, h: box.h - 1.06,
      fontFace: THEME.bodyFontFace, fontSize: 12, color: C.text1,
      valign: 'top', margin: 0, isTextBox: true,
      objectName: `timeline-text-${index}-${i}`,
    });
  });
}

/** 版式 3：左右对比双栏，配中间 VS 徽章。 */
function renderContentCompare(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  bullets: string[],
  box: ContentBox,
  theme: VisualTheme,
  index: number,
) {
  const C = pptx.SchemeColor;
  const middle = Math.ceil(bullets.length / 2);
  const columns = [bullets.slice(0, middle), bullets.slice(middle)];
  const gap = 0.2;
  const colW = (box.w - gap) / 2;

  columns.forEach((items, column) => {
    const x = box.x + column * (colW + gap);
    const accent = column === 0 ? theme.accent : theme.accentSecondary;
    slide.addShape(pptx.ShapeType.roundRect, {
      x, y: box.y, w: colW, h: box.h,
      fill: { color: column === 0 ? C.background2 : C.background1 },
      line: { color: accent },
      objectName: `compare-panel-${index}-${column}`,
    });
    slide.addShape(pptx.ShapeType.ellipse, {
      x: x + 0.18, y: box.y + 0.18, w: 0.4, h: 0.4,
      fill: { color: accent }, line: { color: accent },
      objectName: `compare-badge-${index}-${column}`,
    });
    slide.addText(column === 0 ? 'A' : 'B', {
      x: x + 0.18, y: box.y + 0.18, w: 0.4, h: 0.4,
      fontFace: THEME.bodyFontFace, fontSize: 13, bold: true, color: C.background1,
      align: 'center', valign: 'middle', margin: 0, isTextBox: true,
      objectName: `compare-badge-label-${index}-${column}`,
    });
    items.slice(0, 4).forEach((bullet, i) => {
      const y = box.y + 0.76 + i * 0.92;
      slide.addShape(pptx.ShapeType.ellipse, {
        x: x + 0.22, y: y + 0.12, w: 0.14, h: 0.14,
        fill: { color: accent }, line: { color: accent },
        objectName: `compare-dot-${index}-${column}-${i}`,
      });
      slide.addText(sanitizePptText(bullet), {
        x: x + 0.46, y, w: colW - 0.62, h: 0.8,
        fontFace: THEME.bodyFontFace, fontSize: 13, color: C.text1,
        valign: 'top', margin: 0, isTextBox: true,
        objectName: `compare-text-${index}-${column}-${i}`,
      });
    });
  });

  slide.addShape(pptx.ShapeType.ellipse, {
    x: box.x + box.w / 2 - 0.24, y: box.y + box.h / 2 - 0.24, w: 0.48, h: 0.48,
    fill: { color: C.background1 }, line: { color: C.text2 },
    objectName: `compare-vs-${index}`,
  });
  slide.addText('VS', {
    x: box.x + box.w / 2 - 0.24, y: box.y + box.h / 2 - 0.24, w: 0.48, h: 0.48,
    fontFace: THEME.bodyFontFace, fontSize: 12, bold: true, color: C.text2,
    align: 'center', valign: 'middle', margin: 0, isTextBox: true,
    objectName: `compare-vs-label-${index}`,
  });
}

/** 版式 4：紧凑要点栏，为宽幅原生图表/表格让位。 */
function renderContentCompactBullets(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  bullets: string[],
  box: ContentBox,
  index: number,
) {
  const C = pptx.SchemeColor;
  slide.addText(bullets.map((bullet) => `- ${bullet}`).join('\n'), {
    x: box.x, y: box.y, w: box.w, h: box.h,
    fontFace: THEME.bodyFontFace, fontSize: 15, color: C.text1,
    valign: 'top', align: 'left', breakLine: true, margin: 0,
    lineSpacingMultiple: 1.3, isTextBox: true,
    objectName: `slide-bullets-${index}`,
  });
}

export async function generateVideoPptDeck(input: VideoPptDocument): Promise<GeneratedVideoPptDeck> {
  await mkdir(VIDEO_PPT_DIR, { recursive: true });

  const deckId = deckIdFromTitle(input.title);
  const filePath = path.join(VIDEO_PPT_DIR, `${deckId}.pptx`);

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'MyMAIC';
  pptx.company = 'MyMAIC';
  pptx.subject = 'Classroom PPT deck for video generation';
  pptx.title = input.title;
  pptx.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  defineDeckMasters(pptx);

  const C = pptx.SchemeColor;
  let activeSection: string | null = null;

  for (let index = 0; index < input.slides.length; index += 1) {
    const slideData = input.slides[index];
    const safeTitle = sanitizePptText(slideData.title) || `Slide ${index + 1}`;
    const safeBullets = slideData.bullets
      .map((bullet) => sanitizePptText(bullet))
      .filter(Boolean);
    const safeNarration = sanitizePptText(slideData.narration);
    const safeChapter = sanitizePptText(slideData.chapterTitle || '');
    const safeVisualDirection = sanitizePptText(slideData.visualDirection || '');
    const kind = slideData.kind || 'content';
    const iconPng = await renderIconPng(safeVisualDirection, index);

    if (kind === 'chapter') {
      activeSection = safeChapter || safeTitle;
      pptx.addSection({ title: activeSection });
    }

    const masterName = kind === 'cover'
      ? 'title'
      : kind === 'chapter'
        ? 'section'
        : slideData.visual?.type === 'chart'
          ? 'chart'
          : slideData.visual?.type === 'table'
            ? 'table'
            : 'title-only';
    const slide = pptx.addSlide({
      masterName,
      ...(activeSection ? { sectionTitle: activeSection } : {}),
    });

    if (kind === 'cover') {
      // 显式 AI 生成内容标识（《人工智能生成合成内容标识办法》）。
      slide.addText(aiContentCoverLabel(input.language), { placeholder: 'coverLabel' });
      slide.addText(safeTitle, { placeholder: 'coverTitle' });
      const coverBullets = safeBullets.length > 0 ? safeBullets.slice(0, 3) : ['课程导览', '章节分组讲解'];
      slide.addText(coverBullets.map((line) => `- ${line}`).join('\n'), { placeholder: 'coverBody' });
      if (safeNarration) {
        slide.addText(safeNarration, {
          x: 1.2,
          y: 5.9,
          w: 10.9,
          h: 0.55,
          fontFace: THEME.bodyFontFace,
          fontSize: 11,
          color: C.text2,
          italic: true,
          valign: 'middle',
          align: 'left',
          margin: 0,
          isTextBox: true,
          objectName: 'cover-narration',
        });
      }
      continue;
    }

    if (kind === 'chapter') {
      slide.addText(safeTitle, { placeholder: 'sectionTitle' });
      const chapterBullets = safeBullets.length > 0 ? safeBullets : ['章节导学'];
      slide.addText(chapterBullets.map((line) => `- ${line}`).join('\n'), { placeholder: 'sectionBody' });
      continue;
    }

    const layoutHint = resolveSlideLayoutHint(slideData);
    const contentTheme = resolveVisualTheme(safeVisualDirection);
    // 本地 SVG 教学插图：sharp 缺失时返回 null，渲染器降级为纯 pptxgenjs 形状。
    const illustrationPng = await renderTeachingIllustration({
      title: safeTitle,
      bullets: safeBullets,
      visualDirection: safeVisualDirection,
      layoutHint,
      language: input.language,
    });

    const isChartMaster = masterName === 'chart';
    const isTableMaster = masterName === 'table';
    const titlePlaceholderName = isChartMaster ? 'chartSlideTitle' : isTableMaster ? 'tableSlideTitle' : 'slideTitle';
    slide.addText(`${index + 1}. ${safeTitle}`, { placeholder: titlePlaceholderName });

    if (safeChapter) {
      slide.addText(safeChapter, {
        x: 0.78,
        y: 1.42,
        w: 6.6,
        h: 0.28,
        fontFace: THEME.bodyFontFace,
        fontSize: 11,
        bold: true,
        charSpacing: 1,
        color: C.accent1,
        valign: 'middle',
        margin: 0,
        isTextBox: true,
        objectName: `chapter-chip-${index}`,
      });
    }

    const contentBullets = safeBullets.length > 0 ? safeBullets : ['—'];
    const bulletsY = safeChapter ? 1.82 : 1.62;
    const bulletsBox: ContentBox =
      layoutHint === 'cards'
        ? { x: 0.9, y: bulletsY, w: 7.15, h: 3.85 }
        : layoutHint === 'timeline'
          ? { x: 0.9, y: bulletsY, w: 11.5, h: 1.85 }
          : layoutHint === 'compare'
            ? { x: 0.9, y: bulletsY, w: 7.0, h: 3.85 }
            : { x: 0.9, y: bulletsY, w: 3.3, h: 4.1 };

    // 四种内容页版式：卡片 / 时间线 / 对比双栏 / 图表表格宽栏。
    if (layoutHint === 'cards') {
      renderContentCards(slide, pptx, contentBullets, bulletsBox, contentTheme, index);
    } else if (layoutHint === 'timeline') {
      renderContentTimeline(slide, pptx, contentBullets, bulletsBox, contentTheme, index);
    } else if (layoutHint === 'compare') {
      renderContentCompare(slide, pptx, contentBullets, bulletsBox, contentTheme, index);
    } else {
      renderContentCompactBullets(slide, pptx, contentBullets, bulletsBox, index);
    }

    // LLM 提供的值优先；缺失时保留原有 pickHighlightStat 兜底。
    const providedStat = sanitizePptText(slideData.highlightStat || '').slice(0, 24);
    const highlightStat = providedStat || pickHighlightStat(contentBullets);
    if (highlightStat) {
      const statBox = { x: 0.9, y: 5.62, w: 3.1, h: 0.72 };
      slide.addShape(pptx.ShapeType.roundRect, {
        x: statBox.x,
        y: statBox.y,
        w: statBox.w,
        h: statBox.h,
        fill: { color: contentTheme.accent },
        line: { color: contentTheme.accent },
        shadow: { type: 'outer', color: THEME.colors.dk2, blur: 6, offset: 2, angle: 45, opacity: 0.12 },
        objectName: `highlight-stat-card-${index}`,
      });
      slide.addText(highlightStat, {
        x: statBox.x + 0.1,
        y: statBox.y + 0.04,
        w: statBox.w - 0.2,
        h: statBox.h - 0.08,
        fontFace: THEME.headFontFace,
        fontSize: 30,
        bold: true,
        color: C.background1,
        align: 'center',
        valign: 'middle',
        margin: 0,
        isTextBox: true,
        objectName: `highlight-stat-${index}`,
      });
    }

    const visualBox: ContentBox =
      layoutHint === 'chart-table'
        ? { x: 4.5, y: 1.72, w: 7.9, h: 4.3 }
        : layoutHint === 'timeline'
          ? { x: 8.6, y: 3.65, w: 3.6, h: 2.3 }
          : layoutHint === 'compare'
            ? { x: 8.05, y: 1.72, w: 4.35, h: 2.75 }
            : { x: 8.3, y: 1.9, w: 4.05, h: 2.56 };
    renderSlideVisual(slide, pptx, slideData.visual, safeVisualDirection, visualBox, iconPng, illustrationPng, index);

    if (safeNarration) {
      if (isChartMaster) slide.addText(`Narration: ${safeNarration}`, { placeholder: 'chartNote' });
      else if (isTableMaster) slide.addText(`Narration: ${safeNarration}`, { placeholder: 'tableNote' });
      else {
        slide.addText(`Narration: ${safeNarration}`, {
          x: 0.9,
          y: 6.42,
          w: 11.5,
          h: 0.5,
          fontFace: THEME.bodyFontFace,
          fontSize: 11,
          color: C.text2,
          italic: true,
          valign: 'middle',
          align: 'left',
          margin: 0,
          isTextBox: true,
          objectName: `narration-${index}`,
        });
      }
    }
  }

  await pptx.writeFile({ fileName: filePath });

  const skillDir = resolveSkillDir();
  await applySkillTheme(filePath, skillDir);
  runSkillValidation(filePath, skillDir);

  return {
    deckId,
    filePath,
    outputUrl: `/api/video-generation/ppt/${deckId}`,
    slideCount: input.slides.length,
  };
}
