import type { PdfAnalysisResult } from '@/lib/types';
import { callDeepSeekJson, isLlmConfigured } from '@/modules/kernel';

export interface PdfSource {
  name: string;
  bytes: Uint8Array;
  sizeBytes?: number;
}

export interface PdfExtraction {
  text: string;
  pageCount: number;
  warnings: string[];
}

const MAX_SUMMARY_INPUT_CHARS = 14_000;

export async function extractPdfText(bytes: Uint8Array): Promise<PdfExtraction> {
  const { getDocumentProxy, extractText } = await import('unpdf');
  const pdf = await getDocumentProxy(bytes);
  const result = await extractText(pdf, { mergePages: true });
  const text = String(result.text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const warnings: string[] = [];
  if (!text) {
    warnings.push('No extractable text was found. The PDF may be scanned images without an OCR layer.');
  }

  return { text, pageCount: result.totalPages, warnings };
}

function extractiveSummary(text: string): string {
  const sentences = text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?。！？])\s+/)
    .filter((sentence) => sentence.trim().length > 0);

  const picked: string[] = [];
  let length = 0;
  for (const sentence of sentences) {
    if (length + sentence.length > 900) break;
    picked.push(sentence.trim());
    length += sentence.length;
    if (picked.length >= 5) break;
  }

  if (!picked.length) {
    return text.slice(0, 600);
  }
  return picked.join(' ');
}

async function summarizeWithLlm(documentName: string, text: string, language: string): Promise<{ summary: string; warnings: string[] }> {
  const response = await callDeepSeekJson<{ summary?: string; warnings?: string[] }>([
    {
      role: 'system',
      content:
        'You summarize source documents for lesson planning. Return strict JSON: {"summary": string, "warnings": string[]}. '
        + 'The summary must capture key concepts, examples, and constraints in at most 180 words. Warnings should note missing or unclear content.',
    },
    {
      role: 'user',
      content: [
        `Document: ${documentName}`,
        `Output language: ${language}`,
        `Extracted text:\n${text.slice(0, MAX_SUMMARY_INPUT_CHARS)}`,
        'Return only JSON.',
      ].join('\n\n'),
    },
  ], { temperature: 0.2, maxTokens: 700, timeoutMs: 45_000 });

  const summary = typeof response.summary === 'string' ? response.summary.trim() : '';
  if (!summary) {
    throw new Error('LLM returned an empty PDF summary');
  }

  return {
    summary,
    warnings: Array.isArray(response.warnings)
      ? response.warnings.map((warning) => String(warning).trim()).filter(Boolean).slice(0, 6)
      : [],
  };
}

export async function analyzePdf(source: PdfSource, options?: {
  language?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<PdfAnalysisResult> {
  const sizeBytes = source.sizeBytes ?? source.bytes.byteLength;
  const sizeLabel = `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`;

  let extraction: PdfExtraction;
  try {
    extraction = await extractPdfText(source.bytes);
  } catch (error) {
    return {
      documentName: `${source.name} (${sizeLabel})`,
      summary: 'The PDF could not be parsed. Re-export it as a text-based PDF and try again.',
      warnings: [`PDF extraction failed: ${error instanceof Error ? error.message : String(error)}`],
    };
  }

  const warnings = [...extraction.warnings];
  if (extraction.pageCount > 80) {
    warnings.push(`Large document (${extraction.pageCount} pages); only the leading text was summarized.`);
  }
  if (!extraction.text) {
    return {
      documentName: `${source.name} (${sizeLabel})`,
      summary: 'No text could be extracted from this PDF. It may be a scanned document that requires OCR.',
      warnings,
    };
  }

  if (isLlmConfigured(options?.env)) {
    try {
      const llm = await summarizeWithLlm(source.name, extraction.text, options?.language ?? 'en-US');
      return {
        documentName: `${source.name} (${sizeLabel}, ${extraction.pageCount} pages)`,
        summary: llm.summary,
        // The summary loses the facts a lesson needs (definitions, numbers,
        // examples). Generation reads this text directly.
        text: extraction.text.slice(0, 12000),
        warnings: [...warnings, ...llm.warnings],
      };
    } catch (error) {
      warnings.push(`LLM summarization failed; returned an extractive summary instead (${error instanceof Error ? error.message : String(error)}).`);
    }
  }

  return {
    documentName: `${source.name} (${sizeLabel}, ${extraction.pageCount} pages)`,
    summary: extractiveSummary(extraction.text),
    text: extraction.text.slice(0, 12000),
    warnings,
  };
}
