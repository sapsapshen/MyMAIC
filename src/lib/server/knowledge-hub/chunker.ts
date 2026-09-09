/**
 * Knowledge Hub — Document Chunker
 *
 * Splits documents into semantically meaningful chunks using
 * heading-aware paragraph grouping. No external dependencies.
 */

export interface TextChunk {
  chunkId: string;
  text: string;
  heading?: string;
  index: number; // sequential order in document
}

export interface ChunkerOptions {
  maxChunkLength?: number; // default 800 chars
  minChunkLength?: number; // default 100 chars
  preserveHeadings?: boolean; // default true
}

/**
 * Split raw text into chunks by detecting headings and paragraph boundaries.
 */
export function chunkText(documentId: string, rawText: string, options: ChunkerOptions = {}): TextChunk[] {
  const { maxChunkLength = 800, minChunkLength = 100, preserveHeadings = true } = options;

  // Normalize line endings
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Split into lines and detect headings
  const lines = normalized.split('\n');
  const segments: Array<{ type: 'heading' | 'paragraph'; text: string }> = [];

  let currentParagraph = '';
  let lastHeading: string | undefined;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (currentParagraph) {
        segments.push({ type: 'paragraph', text: currentParagraph.trim() });
        currentParagraph = '';
      }
      continue;
    }

    // Heuristic heading detection
    const isHeading =
      /^#{1,6}\s+/.test(trimmed) || // Markdown headings
      /^\d+[.\)]\s+\S+/.test(trimmed) || // Numbered headings
      (trimmed.length < 80 && trimmed.endsWith(':')) || // Short title lines
      (trimmed.length < 60 && trimmed.toUpperCase() === trimmed && /[A-Z]{3,}/.test(trimmed)); // ALL CAPS short lines

    if (isHeading) {
      if (currentParagraph) {
        segments.push({ type: 'paragraph', text: currentParagraph.trim() });
        currentParagraph = '';
      }
      lastHeading = trimmed.replace(/^#{1,6}\s+/, '').trim();
      segments.push({ type: 'heading', text: lastHeading });
    } else {
      currentParagraph += (currentParagraph ? ' ' : '') + trimmed;
    }
  }

  if (currentParagraph) {
    segments.push({ type: 'paragraph', text: currentParagraph.trim() });
  }

  // Group paragraphs under their preceding heading into chunks
  const chunks: TextChunk[] = [];
  let activeHeading: string | undefined;
  let buffer = '';
  let chunkIndex = 0;

  for (const seg of segments) {
    if (seg.type === 'heading') {
      // Flush existing buffer
      if (buffer.length >= minChunkLength) {
        const flushedText = buffer.trim();
        chunks.push({
          chunkId: `${documentId}-chunk-${chunkIndex++}`,
          text: flushedText,
          heading: activeHeading,
          index: chunkIndex,
        });
        // 10% overlap: carry last 10% of previous chunk into next
        const overlapLen = Math.floor(flushedText.length * 0.1);
        const overlap = overlapLen > 0 ? flushedText.slice(-overlapLen) + '\n' : '';
        activeHeading = seg.text;
        buffer = preserveHeadings ? `${seg.text}\n${overlap}` : overlap;
      } else {
        activeHeading = seg.text;
        buffer = preserveHeadings ? `${seg.text}\n` : '';
      }
    } else {
      const candidate = buffer + seg.text;
      if (candidate.length > maxChunkLength && buffer.length >= minChunkLength) {
        const flushedText = buffer.trim();
        chunks.push({
          chunkId: `${documentId}-chunk-${chunkIndex++}`,
          text: flushedText,
          heading: activeHeading,
          index: chunkIndex,
        });
        // 10% overlap: carry last 10% of previous chunk into next
        const overlapLen = Math.floor(flushedText.length * 0.1);
        const overlap = overlapLen > 0 ? flushedText.slice(-overlapLen) + ' ' : '';
        buffer = preserveHeadings && activeHeading ? `${activeHeading}\n${overlap}${seg.text}` : `${overlap}${seg.text}`;
      } else {
        buffer = candidate.length > 0 ? candidate + '\n' : seg.text + '\n';
      }
    }
  }

  // Flush final buffer
  if (buffer.length >= minChunkLength) {
    chunks.push({
      chunkId: `${documentId}-chunk-${chunkIndex++}`,
      text: buffer.trim(),
      heading: activeHeading,
      index: chunkIndex,
    });
  }

  // If no chunks produced (very short text), return the whole thing
  if (chunks.length === 0 && normalized.trim().length > 0) {
    chunks.push({
      chunkId: `${documentId}-chunk-0`,
      text: normalized.trim(),
      heading: undefined,
      index: 0,
    });
  }

  return chunks;
}

/**
 * Extract simple keywords from a chunk using frequency heuristics.
 * Filters out common stop words.
 */
export function extractKeywords(text: string, topK = 10): string[] {
  const stopWords = new Set([
    'the','a','an','is','are','was','were','be','been','being','have','has','had','do','does','did',
    'will','would','could','should','may','might','must','shall','can','need','dare','ought','used',
    'to','of','in','for','on','with','at','by','from','as','into','through','during','before',
    'after','above','below','between','under','and','but','or','yet','so','if','because','although',
    'though','while','where','when','that','which','who','whom','whose','what','this','these',
    'those','i','you','he','she','it','we','they','me','him','her','us','them','my','your','his',
    'its','our','their','mine','yours','hers','ours','theirs','am','here','there','then','than',
    'also','very','just','now','only','own','same','such','how','all','any','both','each','few',
    'more','most','other','some','no','nor','not','too','quite','really','actually','basically',
    '的','了','在','是','我','有','和','就','不','人','都','一','一个','上','也','很','到','说','要',
    '去','你','会','着','没有','看','好','自己','这','那','我们','咱们','他','她','它','们','得',
    '地','之','与','及','或','但','而','因','于','被','把','给','让','向','从','对','关于',
  ]);

  const words = text
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fff\s]/g, ' ')
    .split(/[\s，。！？；：、]+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));

  const freq = new Map<string, number>();
  for (const w of words) {
    freq.set(w, (freq.get(w) || 0) + 1);
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, topK)
    .map(([word]) => word);
}
