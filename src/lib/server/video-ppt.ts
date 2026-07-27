import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import PptxGenJS from 'pptxgenjs';
import type { SlideVisual } from '@/lib/types';

export interface VideoPptSlide {
  kind?: 'cover' | 'chapter' | 'content' | 'recap';
  chapterTitle?: string;
  title: string;
  bullets: string[];
  narration: string;
  visualDirection?: string;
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

const PALETTE = {
  deepNavy: '0F172A',
  slate: '334155',
  softSlate: '64748B',
  cloud: 'F8FAFC',
  pearl: 'FFFFFF',
  blue: '2563EB',
  cyan: '0EA5E9',
  indigo: '4F46E5',
  mint: '14B8A6',
};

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

function renderFallbackVisualPanel(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  args: {
    x: number;
    y: number;
    w: number;
    h: number;
    label: string;
  },
) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x: args.x,
    y: args.y,
    w: args.w,
    h: args.h,
    fill: { color: 'EEF4FF' },
    line: { color: 'D6E4FF' },
  });

  slide.addText('Visual Direction', {
    x: args.x + 0.26,
    y: args.y + 0.2,
    w: args.w - 0.5,
    h: 0.3,
    fontFace: 'Microsoft YaHei',
    fontSize: 10,
    bold: true,
    color: PALETTE.blue,
    valign: 'middle',
    align: 'left',
  });

  slide.addText(args.label, {
    x: args.x + 0.26,
    y: args.y + 0.52,
    w: args.w - 0.52,
    h: args.h - 0.8,
    fontFace: 'Microsoft YaHei',
    fontSize: 12,
    color: PALETTE.slate,
    valign: 'top',
    align: 'left',
    breakLine: true,
    lineSpacingMultiple: 1.22,
  });
}

function renderChartVisual(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  visual: Extract<SlideVisual, { type: 'chart' }>,
  box: { x: number; y: number; w: number; h: number },
) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: { color: 'F8FAFF' },
    line: { color: 'D6E4FF' },
  });

  const title = sanitizePptText(visual.title || 'Chart');
  slide.addText(title, {
    x: box.x + 0.18,
    y: box.y + 0.12,
    w: box.w - 0.36,
    h: 0.28,
    fontFace: 'Microsoft YaHei',
    fontSize: 11,
    bold: true,
    color: PALETTE.blue,
    align: 'left',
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

  slide.addChart(chartType, chartData, {
    x: box.x + 0.14,
    y: box.y + 0.42,
    w: box.w - 0.28,
    h: box.h - 0.56,
    showTitle: false,
    showLegend: true,
    legendPos: 'b',
    chartColors: [PALETTE.blue, PALETTE.cyan, PALETTE.mint],
  });
}

function renderTableVisual(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  visual: Extract<SlideVisual, { type: 'table' }>,
  box: { x: number; y: number; w: number; h: number },
) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: { color: 'F8FAFF' },
    line: { color: 'D6E4FF' },
  });

  const title = sanitizePptText(visual.title || 'Table');
  slide.addText(title, {
    x: box.x + 0.18,
    y: box.y + 0.12,
    w: box.w - 0.36,
    h: 0.28,
    fontFace: 'Microsoft YaHei',
    fontSize: 11,
    bold: true,
    color: PALETTE.blue,
    align: 'left',
  });

  const headerRow = visual.headers.map((header) => ({
    text: sanitizePptText(header),
    options: {
      bold: true,
      color: 'FFFFFF',
      fill: { color: PALETTE.indigo },
      align: 'center' as const,
      valign: 'middle' as const,
      fontFace: 'Microsoft YaHei',
      fontSize: 10,
    },
  }));

  const bodyRows = visual.rows.map((row, rowIndex) =>
    row.map((cell) => ({
      text: sanitizePptText(cell),
      options: {
        color: PALETTE.slate,
        fill: { color: rowIndex % 2 === 0 ? 'FFFFFF' : 'EEF4FF' },
        align: 'left' as const,
        valign: 'middle' as const,
        fontFace: 'Microsoft YaHei',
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
      { pt: 0.5, color: 'D6E4FF' },
      { pt: 0.5, color: 'D6E4FF' },
      { pt: 0.5, color: 'D6E4FF' },
      { pt: 0.5, color: 'D6E4FF' },
    ],
    colW: visual.headers.map(() => (box.w - 0.32) / Math.max(visual.headers.length, 1)),
  });
}

function renderDiagramVisual(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  visual: Extract<SlideVisual, { type: 'diagram' }>,
  box: { x: number; y: number; w: number; h: number },
) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: { color: 'F8FAFF' },
    line: { color: 'D6E4FF' },
  });

  const title = sanitizePptText(visual.title || 'Diagram');
  slide.addText(title, {
    x: box.x + 0.18,
    y: box.y + 0.12,
    w: box.w - 0.36,
    h: 0.28,
    fontFace: 'Microsoft YaHei',
    fontSize: 11,
    bold: true,
    color: PALETTE.blue,
    align: 'left',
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
        fill: { color: PALETTE.blue },
        line: { color: PALETTE.blue },
      });
      slide.addText(String(index + 1), {
        x: box.x + 0.2,
        y,
        w: 0.38,
        h: 0.38,
        fontFace: 'Microsoft YaHei',
        fontSize: 11,
        bold: true,
        color: 'FFFFFF',
        align: 'center',
        valign: 'middle',
      });
      slide.addShape(pptx.ShapeType.roundRect, {
        x: box.x + 0.7,
        y,
        w: box.w - 0.92,
        h: stepH,
        fill: { color: 'FFFFFF' },
        line: { color: 'D6E4FF' },
      });
      slide.addText(sanitizePptText(item.label), {
        x: box.x + 0.84,
        y: y + 0.04,
        w: box.w - 1.16,
        h: 0.28,
        fontFace: 'Microsoft YaHei',
        fontSize: 11,
        bold: true,
        color: PALETTE.deepNavy,
      });
      if (item.detail) {
        slide.addText(sanitizePptText(item.detail), {
          x: box.x + 0.84,
          y: y + 0.3,
          w: box.w - 1.16,
          h: Math.max(0.22, stepH - 0.34),
          fontFace: 'Microsoft YaHei',
          fontSize: 9,
          color: PALETTE.softSlate,
        });
      }
    });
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
        fill: { color: index === 0 ? 'EEF4FF' : 'ECFDF5' },
        line: { color: index === 0 ? 'D6E4FF' : 'A7F3D0' },
      });
      slide.addText(sanitizePptText(item.label), {
        x: x + 0.12,
        y: contentTop + 0.18,
        w: cardW - 0.24,
        h: 0.7,
        fontFace: 'Microsoft YaHei',
        fontSize: 13,
        bold: true,
        color: PALETTE.deepNavy,
        align: 'center',
      });
      if (item.detail) {
        slide.addText(sanitizePptText(item.detail), {
          x: x + 0.12,
          y: contentTop + 1.0,
          w: cardW - 0.24,
          h: contentHeight - 1.3,
          fontFace: 'Microsoft YaHei',
          fontSize: 11,
          color: PALETTE.slate,
          align: 'center',
        });
      }
    });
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
      fill: { color: index % 2 === 0 ? 'FFFFFF' : 'EEF4FF' },
      line: { color: 'D6E4FF' },
    });
    slide.addText(sanitizePptText(item.label), {
      x: box.x + 0.3,
      y: y + 0.08,
      w: box.w - 0.6,
      h: 0.28,
      fontFace: 'Microsoft YaHei',
      fontSize: 11,
      bold: true,
      color: PALETTE.deepNavy,
    });
    if (item.detail) {
      slide.addText(sanitizePptText(item.detail), {
        x: box.x + 0.3,
        y: y + 0.36,
        w: box.w - 0.6,
        h: Math.max(0.24, cardH - 0.44),
        fontFace: 'Microsoft YaHei',
        fontSize: 9,
        color: PALETTE.softSlate,
      });
    }
  });
}

function renderSlideVisual(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  visual: SlideVisual | undefined,
  fallbackLabel: string,
  box: { x: number; y: number; w: number; h: number },
) {
  if (!visual || visual.type === 'none') {
    renderFallbackVisualPanel(slide, pptx, { ...box, label: fallbackLabel });
    return;
  }

  if (visual.type === 'chart') {
    renderChartVisual(slide, pptx, visual, box);
    return;
  }

  if (visual.type === 'table') {
    renderTableVisual(slide, pptx, visual, box);
    return;
  }

  if (visual.type === 'diagram') {
    renderDiagramVisual(slide, pptx, visual, box);
    return;
  }

  renderFallbackVisualPanel(slide, pptx, { ...box, label: fallbackLabel });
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

  input.slides.forEach((slideData, index) => {
    const slide = pptx.addSlide();
    const safeTitle = sanitizePptText(slideData.title) || `Slide ${index + 1}`;
    const safeBullets = slideData.bullets
      .map((bullet) => sanitizePptText(bullet))
      .filter(Boolean);
    const safeNarration = sanitizePptText(slideData.narration);
    const safeChapter = sanitizePptText(slideData.chapterTitle || '');
    const safeVisualDirection = sanitizePptText(slideData.visualDirection || '');
    const kind = slideData.kind || 'content';

    if (kind === 'cover') {
      slide.background = { color: PALETTE.deepNavy };

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.72,
        y: 0.78,
        w: 12,
        h: 5.75,
        fill: { color: PALETTE.pearl, transparency: 4 },
        line: { color: PALETTE.pearl, transparency: 100 },
      });

      slide.addText(safeTitle, {
        x: 1.1,
        y: 1.45,
        w: 11.2,
        h: 1.6,
        fontFace: 'Microsoft YaHei',
        fontSize: 38,
        bold: true,
        color: PALETTE.deepNavy,
        valign: 'middle',
        align: 'left',
      });

      const coverBullets = safeBullets.length > 0 ? safeBullets.slice(0, 3) : ['课程导览', '章节分组讲解'];
      slide.addText(coverBullets.map((line) => `• ${line}`).join('\n'), {
        x: 1.2,
        y: 3.35,
        w: 10.2,
        h: 2.2,
        fontFace: 'Microsoft YaHei',
        fontSize: 19,
        color: PALETTE.slate,
        breakLine: true,
        lineSpacingMultiple: 1.2,
      });

      if (safeNarration) {
        slide.addText(safeNarration, {
          x: 1.2,
          y: 5.9,
          w: 10.9,
          h: 0.55,
          fontFace: 'Microsoft YaHei',
          fontSize: 11,
          color: PALETTE.softSlate,
          italic: true,
          valign: 'middle',
          align: 'left',
        });
      }

      return;
    }

    if (kind === 'chapter') {
      slide.background = { color: PALETTE.cloud };

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.8,
        y: 1.4,
        w: 12,
        h: 4.8,
        fill: { color: 'EAF2FF' },
        line: { color: 'D9E8FF' },
      });

      slide.addShape(pptx.ShapeType.rect, {
        x: 0.8,
        y: 1.4,
        w: 0.24,
        h: 4.8,
        fill: { color: PALETTE.blue },
        line: { color: PALETTE.blue },
      });

      slide.addText(safeTitle, {
        x: 1.3,
        y: 2.0,
        w: 10.8,
        h: 1.7,
        fontFace: 'Microsoft YaHei',
        fontSize: 34,
        bold: true,
        color: PALETTE.deepNavy,
        valign: 'middle',
        align: 'left',
      });

      slide.addText((safeBullets.length > 0 ? safeBullets : ['章节导学']).map((line) => `• ${line}`).join('\n'), {
        x: 1.35,
        y: 3.65,
        w: 10.6,
        h: 1.95,
        fontFace: 'Microsoft YaHei',
        fontSize: 18,
        color: PALETTE.slate,
        breakLine: true,
      });

      return;
    }

    slide.background = { color: PALETTE.cloud };

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.42,
      y: 0.34,
      w: 12.45,
      h: 6.86,
      fill: { color: PALETTE.pearl },
      line: { color: 'E5E7EB' },
    });

    slide.addShape(pptx.ShapeType.rect, {
      x: 0.42,
      y: 0.34,
      w: 12.45,
      h: 0.18,
      fill: { color: kind === 'recap' ? PALETTE.mint : PALETTE.indigo },
      line: { color: kind === 'recap' ? PALETTE.mint : PALETTE.indigo },
    });

    if (safeChapter) {
      slide.addText(safeChapter, {
        x: 0.78,
        y: 0.62,
        w: 4.4,
        h: 0.35,
        fontFace: 'Microsoft YaHei',
        fontSize: 11,
        bold: true,
        color: PALETTE.blue,
        valign: 'middle',
        align: 'left',
      });
    }

    slide.addText(`${index + 1}. ${safeTitle}`, {
      x: 0.78,
      y: safeChapter ? 0.92 : 0.72,
      w: 11.8,
      h: 0.8,
      fontFace: 'Microsoft YaHei',
      fontSize: 25,
      bold: true,
      color: PALETTE.deepNavy,
      valign: 'middle',
      align: 'left',
    });

    const bulletText = safeBullets.length > 0
      ? safeBullets.map((bullet) => `• ${bullet}`).join('\n')
      : '• (No bullet points)';

    slide.addText(bulletText, {
      x: 0.9,
      y: safeChapter ? 1.82 : 1.62,
      w: 7.6,
      h: 4.75,
      fontFace: 'Microsoft YaHei',
      fontSize: 17,
      color: PALETTE.slate,
      valign: 'top',
      align: 'left',
      breakLine: true,
      margin: 0.08,
      lineSpacingMultiple: 1.25,
    });

    const visualBox = {
      x: 8.72,
      y: safeChapter ? 1.82 : 1.62,
      w: 3.75,
      h: 3.85,
    };
    const fallbackLabel = safeVisualDirection || (kind === 'recap' ? 'Summary visual board' : 'Data/diagram focus');
    renderSlideVisual(slide, pptx, slideData.visual, fallbackLabel, visualBox);

    if (safeNarration) {
      slide.addText(`Narration: ${safeNarration}`, {
        x: 0.9,
        y: 6.25,
        w: 11.5,
        h: 0.7,
        fontFace: 'Microsoft YaHei',
        fontSize: 11,
        color: PALETTE.softSlate,
        italic: true,
        valign: 'middle',
        align: 'left',
      });
    }
  });

  await pptx.writeFile({ fileName: filePath });

  return {
    deckId,
    filePath,
    outputUrl: `/api/video-generation/ppt/${deckId}`,
    slideCount: input.slides.length,
  };
}
