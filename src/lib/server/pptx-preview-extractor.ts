import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { VIDEO_PPT_STORAGE_DIR } from '@/lib/server/server-paths';
import type { PptPreviewSnapshot } from '@/lib/types';

function getStoredPptxPath(deckId: string) {
  return path.join(VIDEO_PPT_STORAGE_DIR, `${deckId}.pptx`);
}

function getStoredPptPath(deckId: string) {
  return path.join(VIDEO_PPT_STORAGE_DIR, `${deckId}.ppt`);
}

export async function resolveStoredPptDeck(deckId: string): Promise<{ filePath: string; ext: '.ppt' | '.pptx' } | null> {
  const pptxPath = getStoredPptxPath(deckId);
  try {
    await access(pptxPath);
    return { filePath: pptxPath, ext: '.pptx' };
  } catch {
    // Continue to legacy .ppt probing.
  }

  const pptPath = getStoredPptPath(deckId);
  try {
    await access(pptPath);
    return { filePath: pptPath, ext: '.ppt' };
  } catch {
    return null;
  }
}

function decodeXmlEntities(input: string) {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)));
}

function sanitizePreviewText(input: string) {
  return decodeXmlEntities(input)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferTitleFromFileName(fileName?: string, fallback = 'Uploaded PPT') {
  const fromName = (fileName || '').replace(/\.(ppt|pptx)$/i, '').trim();
  return fromName || fallback;
}

function getSlideIndexFromPath(filePath: string) {
  const match = filePath.match(/slide(\d+)\.xml$/i);
  return match ? Number.parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

function extractTextsFromSlideXml(xml: string) {
  const matches = xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g);
  return Array.from(matches)
    .map((match) => sanitizePreviewText(match[1] || ''))
    .filter(Boolean);
}

export async function extractPptxPreviewFromFile(options: {
  filePath: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  sourceName?: string;
  fallbackTitle?: string;
}): Promise<PptPreviewSnapshot | null> {
  const bytes = await readFile(options.filePath);
  const zip = await JSZip.loadAsync(bytes);

  const slideXmlPaths = Object.keys(zip.files)
    .filter((entryPath) => /^ppt\/slides\/slide\d+\.xml$/i.test(entryPath))
    .sort((a, b) => getSlideIndexFromPath(a) - getSlideIndexFromPath(b));

  if (slideXmlPaths.length === 0) {
    return null;
  }

  const slides = [] as PptPreviewSnapshot['slides'];
  for (const [index, slideXmlPath] of slideXmlPaths.slice(0, 24).entries()) {
    const slideFile = zip.file(slideXmlPath);
    if (!slideFile) continue;

    const xml = await slideFile.async('text');
    const texts = extractTextsFromSlideXml(xml);
    if (texts.length === 0) continue;

    const title = texts[0] || `Slide ${index + 1}`;
    const bullets = texts.slice(1, 7);
    const narrationParts = texts.slice(0, 5);
    const narration = narrationParts.join(options.language === 'zh-CN' ? '。' : '. ');

    slides.push({
      title,
      bullets,
      narration,
    });
  }

  if (slides.length === 0) {
    return null;
  }

  return {
    title: inferTitleFromFileName(options.sourceName, options.fallbackTitle),
    language: options.language,
    slides,
  };
}
