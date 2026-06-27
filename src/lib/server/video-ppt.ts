import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import PptxGenJS from 'pptxgenjs';

export interface VideoPptSlide {
  kind?: 'cover' | 'chapter' | 'content' | 'recap';
  chapterTitle?: string;
  title: string;
  bullets: string[];
  narration: string;
  visualDirection?: string;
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

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 8.72,
      y: safeChapter ? 1.82 : 1.62,
      w: 3.75,
      h: 3.85,
      fill: { color: 'EEF4FF' },
      line: { color: 'D6E4FF' },
    });

    const visualLabel = safeVisualDirection || (kind === 'recap' ? 'Summary visual board' : 'Data/diagram focus');
    slide.addText('Visual Direction', {
      x: 8.98,
      y: (safeChapter ? 2.02 : 1.82),
      w: 3.2,
      h: 0.3,
      fontFace: 'Microsoft YaHei',
      fontSize: 10,
      bold: true,
      color: PALETTE.blue,
      valign: 'middle',
      align: 'left',
    });

    slide.addText(visualLabel, {
      x: 8.98,
      y: (safeChapter ? 2.34 : 2.14),
      w: 3.18,
      h: 2.95,
      fontFace: 'Microsoft YaHei',
      fontSize: 12,
      color: PALETTE.slate,
      valign: 'top',
      align: 'left',
      breakLine: true,
      lineSpacingMultiple: 1.22,
    });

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
