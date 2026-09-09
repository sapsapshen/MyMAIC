export type NarrationLanguage = 'zh-CN' | 'en-US' | 'es-ES';

interface SlideNarrationInput {
  title?: string;
  bullets?: string[];
  narration?: string;
  language: NarrationLanguage;
}

const ZH_TERM_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bPPTX\b/gi, 'PPT 幻灯片'],
  [/\bPPT\b/gi, 'PPT 幻灯片'],
  [/\bAIGC\b/gi, '人工智能生成内容'],
  [/\bLLM\b/gi, '大语言模型'],
  [/\bTTS\b/gi, '语音合成'],
  [/\bASR\b/gi, '语音识别'],
  [/\bAPI\b/gi, '接口'],
  [/\bPDF\b/gi, 'PDF 文档'],
  [/\bUI\b/gi, '界面'],
  [/\bUX\b/gi, '用户体验'],
  [/\bAI\b/gi, '人工智能'],
];

const ES_ORDINALS = ['primero', 'segundo', 'tercero', 'cuarto'];
const EN_ORDINALS = ['first', 'second', 'third', 'fourth'];
const ZH_ORDINALS = ['第一', '第二', '第三', '第四'];

function stripTtsArtifacts(value: string) {
  return String(value || '')
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[\u200B-\u200F\uFEFF]/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*•●▪◦]+\s*/gm, '')
    .replace(/^\s*\d+[.)、]\s*/gm, '')
    .replace(/[_*~]+/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/[()（）\[\]{}]/g, ' ')
    .replace(/\r\n/g, '\n');
}

function applyLanguageTerms(value: string, language: NarrationLanguage) {
  if (language !== 'zh-CN') return value;

  return ZH_TERM_REPLACEMENTS.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    value,
  );
}

function normalizeInlineText(value: string, language: NarrationLanguage) {
  const cleaned = applyLanguageTerms(stripTtsArtifacts(value), language)
    .replace(/[\n\r]+/g, ' ')
    .replace(/\s*\/\s*/g, language === 'zh-CN' ? ' 和 ' : language === 'es-ES' ? ' y ' : ' and ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned;
}

function splitIntoSentences(value: string, language: NarrationLanguage) {
  const normalized = normalizeInlineText(value, language);
  if (!normalized) return [] as string[];

  return normalized
    .split(/[。！？；.!?;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function getSentenceJoiner(language: NarrationLanguage) {
  return language === 'zh-CN' ? '。' : '. ';
}

function ensureTerminalPunctuation(value: string, language: NarrationLanguage) {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/[。！？.!?]$/.test(trimmed)) return trimmed;
  return `${trimmed}${language === 'zh-CN' ? '。' : '.'}`;
}

function collapseSentences(parts: string[], language: NarrationLanguage) {
  const unique: string[] = [];
  const seen = new Set<string>();

  for (const part of parts) {
    const normalized = normalizeInlineText(part, language)
      .replace(/[\s。.!?;；:：-]+/g, '')
      .toLowerCase();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    unique.push(normalizeInlineText(part, language));
  }

  if (unique.length === 0) return '';
  return ensureTerminalPunctuation(unique.join(getSentenceJoiner(language)), language);
}

function looksLikeListNarration(value: string, language: NarrationLanguage) {
  const raw = String(value || '').trim();
  if (!raw) return true;

  const sentenceCount = splitIntoSentences(raw, language).length;
  const listMarkerCount = (raw.match(/(^|[\n\r])\s*(?:[-*•●▪◦]|\d+[.)、])/g) || []).length;
  const separatorCount = (raw.match(/[；;|]/g) || []).length;

  if (listMarkerCount > 0 || separatorCount >= 3) return true;
  if (sentenceCount >= 2) return false;
  return raw.length > (language === 'zh-CN' ? 28 : 45);
}

function buildBulletSummary(bullets: string[], language: NarrationLanguage) {
  const items = bullets
    .map((bullet) => normalizeInlineText(bullet, language))
    .filter(Boolean)
    .slice(0, 4);

  if (items.length === 0) return '';

  if (language === 'zh-CN') {
    if (items.length === 1) return `重点是${items[0]}`;
    return `你可以重点关注${items.map((item, index) => `${ZH_ORDINALS[index] || `第${index + 1}` }，${item}`).join('；')}`;
  }

  if (language === 'es-ES') {
    if (items.length === 1) return `El punto clave es ${items[0]}`;
    return `Presta atencion a ${items.map((item, index) => `${ES_ORDINALS[index] || `punto ${index + 1}`}, ${item}`).join('; ')}`;
  }

  if (items.length === 1) return `The key point is ${items[0]}`;
  return `Focus on ${items.map((item, index) => `${EN_ORDINALS[index] || `point ${index + 1}`}, ${item}`).join('; ')}`;
}

export function normalizeNarrationText(value: string | null | undefined, language: NarrationLanguage) {
  const sentences = splitIntoSentences(String(value || ''), language);
  return collapseSentences(sentences, language);
}

export function buildSlideNarrationScript(input: SlideNarrationInput) {
  const title = normalizeInlineText(input.title || '', input.language);
  const proseNarration = normalizeNarrationText(input.narration || '', input.language);

  if (proseNarration && !looksLikeListNarration(input.narration || '', input.language)) {
    return proseNarration;
  }

  const bulletSummary = buildBulletSummary(input.bullets || [], input.language);
  const intro = input.language === 'zh-CN'
    ? (title ? `这一页我们讲${title}` : '这一页我们讲本页重点')
    : input.language === 'es-ES'
      ? (title ? `En esta diapositiva veremos ${title}` : 'En esta diapositiva veremos el punto clave')
      : (title ? `On this slide we cover ${title}` : 'On this slide we cover the key idea');

  const parts = [intro, bulletSummary];
  if (proseNarration && looksLikeListNarration(input.narration || '', input.language)) {
    parts.push(proseNarration);
  }

  return collapseSentences(parts, input.language)
    || ensureTerminalPunctuation(intro, input.language);
}