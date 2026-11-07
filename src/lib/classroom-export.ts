/**
 * Classroom Content Export Utilities
 *
 * Exports classroom content to various formats:
 * - .pptx  (PowerPoint / LibreOffice compatible)
 */

import PptxGenJS from 'pptxgenjs';
import { aiContentCoverLabel, aiContentNotice } from './ai-content-label.ts';

export interface ClassroomSlide {
  title: string;
  bullets: string[];
  speakerNote?: string;
}

export interface ClassroomExportOptions {
  title: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  slides: ClassroomSlide[];
  includeSpeakerNotes?: boolean;
}

const LANG_COLORS: Record<string, { accent: string; bg: string; text: string }> = {
  'zh-CN': { accent: '6366F1', bg: 'F0F4FF', text: '1E293B' },
  'en-US': { accent: '6366F1', bg: 'F0F4FF', text: '1E293B' },
  'es-ES': { accent: '6366F1', bg: 'F0F4FF', text: '1E293B' },
};

function sanitizeText(value: string): string {
  return String(value || '')
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[•●▪◦]/g, '-')
    .replace(/[""'']/g, "'")
    .replace(/…/g, '...')
    .trim();
}

export async function exportClassroomToPptx(options: ClassroomExportOptions): Promise<Uint8Array> {
  const { title, language, slides, includeSpeakerNotes = true } = options;
  const colors = LANG_COLORS[language] ?? LANG_COLORS['en-US'];

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'MyMAIC';
  pptx.company = 'MyMAIC';
  pptx.subject = 'Classroom lesson export';
  pptx.title = sanitizeText(title);

  // Slide 1: Title / Cover
  const cover = pptx.addSlide();
  cover.background = { color: colors.accent };
  cover.addText(sanitizeText(title), {
    x: 0.6,
    y: 2.4,
    w: 12.88,
    h: 1.6,
    fontSize: 36,
    bold: true,
    color: 'FFFFFF',
    align: 'left',
    valign: 'middle',
  });
  cover.addText('MyMAIC — AI Classroom', {
    x: 0.6,
    y: 4.2,
    w: 12.88,
    h: 0.5,
    fontSize: 14,
    color: 'CCCCCC',
    align: 'left',
  });
  cover.addText(`Generated: ${new Date().toLocaleDateString(language)}`, {
    x: 0.6,
    y: 4.8,
    w: 12.88,
    h: 0.4,
    fontSize: 12,
    color: 'AAAAAA',
    align: 'left',
  });
  // 显式 AI 生成内容标识（《人工智能生成合成内容标识办法》）。
  cover.addText(aiContentCoverLabel(language), {
    x: 0.6,
    y: 5.2,
    w: 12.88,
    h: 0.4,
    fontSize: 12,
    color: 'DDDDDD',
    align: 'left',
  });

  // Content slides
  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    const s = pptx.addSlide();
    s.background = { color: 'FFFFFF' };

    // Header bar
    s.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.33,
      h: 0.9,
      fill: { color: colors.accent },
    });

    // Slide number badge
    s.addText(`${i + 1}`, {
      x: 0.4,
      y: 0.18,
      w: 0.55,
      h: 0.55,
      fontSize: 16,
      bold: true,
      color: 'FFFFFF',
      align: 'center',
      valign: 'middle',
    });

    // Slide title
    s.addText(sanitizeText(slide.title), {
      x: 1.1,
      y: 0.18,
      w: 11.5,
      h: 0.55,
      fontSize: 18,
      bold: true,
      color: 'FFFFFF',
      align: 'left',
      valign: 'middle',
    });

    // Accent line under header
    s.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0.9,
      w: 13.33,
      h: 0.04,
      fill: { color: colors.accent },
      line: { color: colors.accent, width: 0 },
    });

    // Bullet points
    if (slide.bullets.length > 0) {
      const bulletItems = slide.bullets.map((b) => ({
        text: sanitizeText(b),
        options: {
          bullet: { code: '2022' },
          breakLine: true,
          fontSize: 14,
          color: colors.text,
          paraSpaceAfter: 6,
        },
      }));

      s.addText(bulletItems, {
        x: 0.6,
        y: 1.2,
        w: 12.1,
        h: 5.2,
        valign: 'top',
      });
    } else {
      s.addText('—', {
        x: 0.6,
        y: 1.5,
        w: 12.1,
        h: 0.5,
        fontSize: 14,
        color: '94A3B8',
        align: 'left',
      });
    }

    // Speaker note
    if (includeSpeakerNotes && slide.speakerNote) {
      s.addNotes(sanitizeText(slide.speakerNote));
    }
  }

  // Final slide: Summary
  const summary = pptx.addSlide();
  summary.background = { color: colors.bg };
  summary.addText(title, {
    x: 0.6,
    y: 2.0,
    w: 12.1,
    h: 0.8,
    fontSize: 28,
    bold: true,
    color: colors.text,
    align: 'left',
  });
  summary.addText(`${slides.length} slides · MyMAIC`, {
    x: 0.6,
    y: 3.0,
    w: 12.1,
    h: 0.5,
    fontSize: 13,
    color: '94A3B8',
    align: 'left',
  });
  summary.addText(aiContentNotice(language), {
    x: 0.6,
    y: 3.6,
    w: 12.1,
    h: 1.2,
    fontSize: 12,
    color: '64748B',
    align: 'left',
    valign: 'top',
  });

  const buffer = await pptx.write({ outputType: 'uint8array' });
  if (typeof buffer === 'string') throw new Error('Unexpected string output from pptxgenjs');
  return buffer as Uint8Array;
}
