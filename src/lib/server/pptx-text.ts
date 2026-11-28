import JSZip from 'jszip';

/**
 * Pull the text out of an uploaded .pptx.
 *
 * The deck used to be stored and then ignored: the slide generator only saw the
 * user's one-line requirement, so an uploaded "月相变化" course produced a
 * generic deck. Reading the slide XML is enough for grounding -- no rendering,
 * no Office dependency -- and .ppt (binary) is simply unsupported.
 */
export async function extractPptxText(buffer: Buffer, limit = 12000): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const names = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((left, right) => {
      const a = Number(left.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      const b = Number(right.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      return a - b;
    });

  const decode = (value: string) => value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

  const slides: string[] = [];
  for (const name of names) {
    const file = zip.file(name);
    if (!file) continue;
    const xml = await file.async('string');
    const texts = Array.from(xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g))
      .map((match) => decode(match[1]).trim())
      .filter(Boolean);
    if (texts.length) slides.push(texts.join(' · '));
  }

  return slides.join('\n').slice(0, limit);
}
