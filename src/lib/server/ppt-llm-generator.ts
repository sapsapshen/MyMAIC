import { callDeepSeekJson } from '@/modules/kernel';
import type { CourseDraft, SlideLayoutHint, SlideVisual } from '@/lib/types';

/** SKILL.md（structured decks / Design Ideas / pptxgenjs gotchas）是生成规范的唯一来源。 */

interface LlmSlideDraft {
  title: string;
  objective: string;
  keyPoints: string[];
  speakerNotes: string;
  visualDirection: string;
  /** slide 级版式提示；渲染器据此切换四种内容页构图。 */
  layoutHint?: SlideLayoutHint;
  /** slide 级大号强调数字（含单位），由渲染器渲染为 stat callout。 */
  highlightStat?: string;
  visual?: SlideVisual | null;
}

interface LlmChapterDraft {
  title: string;
  summary: string;
  slides: LlmSlideDraft[];
}

interface LlmDeckDraft {
  title: string;
  subtitle: string;
  audience: string;
  designTone: string;
  chapters: LlmChapterDraft[];
  recap: {
    title: string;
    bullets: string[];
    callToAction: string;
  };
}

export interface StructuredDeckSlide {
  kind: 'cover' | 'chapter' | 'content' | 'recap';
  chapterTitle?: string;
  title: string;
  bullets: string[];
  narration: string;
  visualDirection?: string;
  layoutHint?: SlideLayoutHint;
  highlightStat?: string;
  visual?: SlideVisual;
}

export interface StructuredDeckDocument {
  title: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  subtitle: string;
  audience: string;
  designTone: string;
  slides: StructuredDeckSlide[];
}

function clipText(value: string, maxLen: number) {
  const text = String(value || '').trim();
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}...`;
}

function normalizeSpeakerNotes(value: string, language: 'zh-CN' | 'en-US' | 'es-ES') {
  const text = String(value || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  const rawSentences = text
    .split(/[。！？；.!?;]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const uniqueSentences: string[] = [];
  const seen = new Set<string>();

  for (const sentence of rawSentences) {
    const normalized = sentence.replace(/[\s，,。.!?;；:：、“”"'‘’·-]+/g, '').toLowerCase();
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    uniqueSentences.push(sentence);
  }

  const trimmedSentences = uniqueSentences.slice(0, 3).map((sentence) => {
    const maxSentenceLen = language === 'zh-CN' ? 38 : 90;
    return clipText(sentence, maxSentenceLen);
  });

  const joiner = language === 'zh-CN' ? '。' : '. ';
  const punctuated = trimmedSentences.join(joiner).trim();
  if (!punctuated) return '';

  const withTerminal = /[。！？.!?]$/.test(punctuated)
    ? punctuated
    : `${punctuated}${language === 'zh-CN' ? '。' : '.'}`;

  return clipText(withTerminal, language === 'zh-CN' ? 120 : 260);
}

function normalizeBulletList(values: unknown[], fallback: string, maxCount = 6) {
  const normalized = values
    .map((item) => clipText(String(item || ''), 120))
    .filter(Boolean)
    .slice(0, maxCount);
  return normalized.length > 0 ? normalized : [fallback];
}

function buildFallbackVisual(
  keyPoints: string[],
  language: 'zh-CN' | 'en-US' | 'es-ES',
): SlideVisual {
  const items = keyPoints.slice(0, 4).map((point, index) => ({
    label: clipText(point, 40) || `${language === 'zh-CN' ? '要点' : 'Point'} ${index + 1}`,
    detail: clipText(point, 80),
  }));

  if (items.length >= 3) {
    return {
      type: 'diagram',
      variant: 'cards',
      title: language === 'zh-CN' ? '关键要点图示' : language === 'es-ES' ? 'Puntos clave' : 'Key points',
      items,
    };
  }

  const headers = language === 'zh-CN'
    ? ['要点', '说明']
    : language === 'es-ES'
      ? ['Punto', 'Detalle']
      : ['Point', 'Detail'];

  return {
    type: 'table',
    title: language === 'zh-CN' ? '内容对照表' : language === 'es-ES' ? 'Tabla de contenido' : 'Content table',
    headers,
    rows: (keyPoints.length > 0 ? keyPoints : [headers[0]]).slice(0, 5).map((point, index) => [
      `${index + 1}`,
      clipText(point, 60),
    ]),
  };
}

function normalizeVisual(
  raw: unknown,
  keyPoints: string[],
  language: 'zh-CN' | 'en-US' | 'es-ES',
): SlideVisual {
  if (!raw || typeof raw !== 'object') {
    return buildFallbackVisual(keyPoints, language);
  }

  const visual = raw as Record<string, unknown>;
  const type = String(visual.type || '');

  if (type === 'chart') {
    const chartType = visual.chartType === 'line' || visual.chartType === 'pie' ? visual.chartType : 'bar';
    const categories = Array.isArray(visual.categories)
      ? visual.categories.map((item) => clipText(String(item || ''), 24)).filter(Boolean).slice(0, 6)
      : [];
    const series = Array.isArray(visual.series)
      ? visual.series
        .map((entry) => {
          if (!entry || typeof entry !== 'object') return null;
          const row = entry as Record<string, unknown>;
          const values = Array.isArray(row.values)
            ? row.values.map((value) => Number(value)).filter((value) => Number.isFinite(value)).slice(0, 6)
            : [];
          if (values.length === 0) return null;
          return {
            name: clipText(String(row.name || ''), 40) || (language === 'zh-CN' ? '系列' : 'Series'),
            values,
          };
        })
        .filter((entry): entry is { name: string; values: number[] } => Boolean(entry))
        .slice(0, 3)
      : [];

    if (categories.length >= 2 && series.length >= 1) {
      const alignedSeries = series.map((entry) => ({
        ...entry,
        values: entry.values.slice(0, categories.length),
      }));
      return {
        type: 'chart',
        chartType,
        title: clipText(String(visual.title || ''), 60) || undefined,
        categories,
        series: alignedSeries,
      };
    }
  }

  if (type === 'table') {
    const headers = Array.isArray(visual.headers)
      ? visual.headers.map((item) => clipText(String(item || ''), 28)).filter(Boolean).slice(0, 4)
      : [];
    const rows = Array.isArray(visual.rows)
      ? visual.rows
        .map((row) => (Array.isArray(row)
          ? row.map((cell) => clipText(String(cell || ''), 40)).slice(0, Math.max(headers.length, 1))
          : []))
        .filter((row) => row.some(Boolean))
        .slice(0, 5)
      : [];

    if (headers.length >= 2 && rows.length >= 1) {
      return {
        type: 'table',
        title: clipText(String(visual.title || ''), 60) || undefined,
        headers,
        rows: rows.map((row) => {
          const next = [...row];
          while (next.length < headers.length) next.push('');
          return next.slice(0, headers.length);
        }),
      };
    }
  }

  if (type === 'diagram') {
    const variant = visual.variant === 'process' || visual.variant === 'compare'
      ? visual.variant
      : 'cards';
    const items = Array.isArray(visual.items)
      ? visual.items
        .flatMap((item) => {
          if (!item || typeof item !== 'object') return [];
          const row = item as Record<string, unknown>;
          const label = clipText(String(row.label || ''), 40);
          if (!label) return [];
          const detail = clipText(String(row.detail || ''), 80) || undefined;
          return [{ label, detail }];
        })
        .slice(0, 5)
      : [];

    if (items.length >= 2) {
      return {
        type: 'diagram',
        variant,
        title: clipText(String(visual.title || ''), 60) || undefined,
        items,
      };
    }
  }

  return buildFallbackVisual(keyPoints, language);
}

const VALID_LAYOUT_HINTS: SlideLayoutHint[] = ['cards', 'timeline', 'compare', 'chart-table'];

/** LLM 可能把提示写在 slide 顶层或 visual 内，两处都读取后规范化为固定枚举。 */
function normalizeLayoutHint(raw: unknown, visual: SlideVisual | null | undefined): SlideLayoutHint | undefined {
  const value = String(raw || '').trim().toLowerCase();
  if (VALID_LAYOUT_HINTS.includes(value as SlideLayoutHint)) return value as SlideLayoutHint;
  if (/(timeline|时间线|流程|步骤|process|flow|step)/.test(value)) return 'timeline';
  if (/(compare|对比|比较|versus|vs\b)/.test(value)) return 'compare';
  if (/(chart|table|图表|表格|数据|统计)/.test(value)) return 'chart-table';
  if (/(cards?|卡片|网格|grid)/.test(value)) return 'cards';

  if (visual?.type === 'chart' || visual?.type === 'table') return 'chart-table';
  if (visual?.type === 'diagram') {
    if (visual.variant === 'process') return 'timeline';
    if (visual.variant === 'compare') return 'compare';
    return 'cards';
  }
  return undefined;
}

function normalizeHighlightStat(raw: unknown): string | undefined {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  return text ? clipText(text, 40) : undefined;
}

function normalizeSlide(slide: LlmSlideDraft, language: 'zh-CN' | 'en-US' | 'es-ES'): LlmSlideDraft {
  const fallbackObjective = language === 'zh-CN'
    ? '理解本页关键概念'
    : language === 'es-ES'
      ? 'Comprender la idea clave de esta diapositiva'
      : 'Understand the key idea of this slide';
  const fallbackNote = language === 'zh-CN'
    ? '按标题和要点简要讲解，语气平缓。'
    : language === 'es-ES'
      ? 'Presenta esta diapositiva de forma breve, con un ritmo calmado.'
      : 'Present this slide briefly with a calm, steady pace.';
  const keyPoints = normalizeBulletList(Array.isArray(slide?.keyPoints) ? slide.keyPoints : [], fallbackObjective, 6);
  const rawVisual = slide?.visual && typeof slide.visual === 'object'
    ? slide.visual as Record<string, unknown>
    : null;
  const visual = normalizeVisual(slide?.visual, keyPoints, language);
  return {
    title: clipText(slide?.title || '', 80)
      || (language === 'zh-CN' ? '未命名页面' : language === 'es-ES' ? 'Diapositiva sin titulo' : 'Untitled Slide'),
    objective: clipText(slide?.objective || '', 120) || fallbackObjective,
    keyPoints,
    speakerNotes: normalizeSpeakerNotes(slide?.speakerNotes || '', language) || fallbackNote,
    visualDirection: clipText(slide?.visualDirection || '', 120),
    layoutHint: normalizeLayoutHint(slide?.layoutHint ?? rawVisual?.layoutHint, visual),
    highlightStat: normalizeHighlightStat(slide?.highlightStat ?? rawVisual?.highlightStat),
    visual,
  };
}

function normalizeDeckDraft(raw: LlmDeckDraft, language: 'zh-CN' | 'en-US' | 'es-ES', fallbackTitle: string): LlmDeckDraft {
  const fallbackChapterTitle = language === 'zh-CN' ? '章节' : language === 'es-ES' ? 'Capitulo' : 'Chapter';
  const fallbackChapterSummary = language === 'zh-CN'
    ? '本章核心内容导学。'
    : language === 'es-ES'
      ? 'Guia central de este capitulo.'
      : 'Core chapter guidance.';

  const chapters = Array.isArray(raw?.chapters)
    ? raw.chapters
      .map((chapter, idx) => {
        const slides = Array.isArray(chapter?.slides)
          ? chapter.slides.map((slide) => normalizeSlide(slide, language)).filter(Boolean)
          : [];

        if (slides.length === 0) return null;

        return {
          title: clipText(chapter?.title || '', 80) || `${fallbackChapterTitle} ${idx + 1}`,
          summary: clipText(chapter?.summary || '', 200) || fallbackChapterSummary,
          slides,
        };
      })
      .filter((chapter): chapter is LlmChapterDraft => Boolean(chapter))
    : [];

  const recapBullets = normalizeBulletList(
    Array.isArray(raw?.recap?.bullets) ? raw.recap.bullets : [],
    language === 'zh-CN' ? '完成本课重点复盘' : language === 'es-ES' ? 'Completar el repaso de los puntos clave' : 'Complete key lesson recap',
    6,
  );

  return {
    title: clipText(raw?.title || '', 100) || fallbackTitle,
    subtitle: clipText(raw?.subtitle || '', 120)
      || (language === 'zh-CN' ? '章节化课程讲解' : language === 'es-ES' ? 'Recorrido de clase por capitulos' : 'Chapter-based lesson walkthrough'),
    audience: clipText(raw?.audience || '', 100) || (language === 'zh-CN' ? '学习者' : language === 'es-ES' ? 'Estudiantes' : 'Learners'),
    designTone: clipText(raw?.designTone || '', 120)
      || (language === 'zh-CN' ? '专业、现代、清晰' : language === 'es-ES' ? 'Profesional, moderno y claro' : 'Professional, modern, clear'),
    chapters,
    recap: {
      title: clipText(raw?.recap?.title || '', 80)
        || (language === 'zh-CN' ? '课程总结与行动建议' : language === 'es-ES' ? 'Resumen y plan de accion' : 'Recap and action plan'),
      bullets: recapBullets,
      callToAction: clipText(raw?.recap?.callToAction || '', 180)
        || (language === 'zh-CN'
          ? '请完成课后练习并准备下一章节。'
          : language === 'es-ES'
            ? 'Completa las tareas de seguimiento y preparate para el siguiente modulo.'
            : 'Complete the follow-up tasks and prepare for the next module.'),
    },
  };
}

function ensureMinimumSlides(doc: StructuredDeckDocument, minSlides = 10): StructuredDeckDocument {
  if (doc.slides.length >= minSlides) return doc;

  const fillers: StructuredDeckSlide[] = [];
  const contentSlides = doc.slides.filter((slide) => slide.kind === 'content');
  const language = doc.language;

  for (let i = doc.slides.length; i < minSlides; i += 1) {
    const source = contentSlides[i % Math.max(1, contentSlides.length)];
    const bullets = source?.bullets?.length
      ? source.bullets.slice(0, 4)
      : [language === 'zh-CN' ? '补充关键概念与案例。' : language === 'es-ES' ? 'Refuerza conceptos clave y ejemplos.' : 'Add key concept reinforcement and examples.'];
    fillers.push({
      kind: 'content',
      chapterTitle: source?.chapterTitle,
      title: source?.title
        ? `${source.title}${language === 'zh-CN' ? '（深化）' : language === 'es-ES' ? ' (Profundizacion)' : ' (Deep Dive)'}`
        : (language === 'zh-CN' ? `内容拓展 ${i + 1}` : language === 'es-ES' ? `Profundizacion ${i + 1}` : `Content Deep Dive ${i + 1}`),
      bullets,
      narration: source?.narration
        ? `${source.narration} ${language === 'zh-CN' ? '本页用于深化理解。' : language === 'es-ES' ? 'Esta diapositiva profundiza la comprension.' : 'This slide deepens understanding.'}`
        : (language === 'zh-CN' ? '本页用于深化理解与迁移应用。' : language === 'es-ES' ? 'Esta diapositiva profundiza la comprension y la transferencia.' : 'This slide deepens understanding and transfer.'),
      visualDirection: source?.visualDirection,
      layoutHint: source?.layoutHint,
      highlightStat: source?.highlightStat,
      visual: source?.visual || buildFallbackVisual(bullets, language),
    });
  }

  return {
    ...doc,
    slides: [...doc.slides, ...fillers],
  };
}

function mergeVisualDirection(designTone: string, slideDirection: string) {
  return Array.from(new Set([designTone, slideDirection].map((value) => value.trim()).filter(Boolean))).join('；');
}

function buildStructuredDeckDocument(raw: LlmDeckDraft, language: 'zh-CN' | 'en-US' | 'es-ES'): StructuredDeckDocument {
  const slides: StructuredDeckSlide[] = [];

  slides.push({
    kind: 'cover',
    title: raw.title,
    bullets: [raw.subtitle, `${language === 'zh-CN' ? '适用对象' : language === 'es-ES' ? 'Audiencia' : 'Audience'}: ${raw.audience}`],
    narration:
      language === 'zh-CN'
        ? `欢迎来到《${raw.title}》。本课将按章节展开，帮助你系统掌握核心知识并完成实践应用。`
          : language === 'es-ES'
            ? `Bienvenido a ${raw.title}. Esta clase se organiza por capitulos para ayudarte a dominar los conceptos clave paso a paso.`
        : `Welcome to ${raw.title}. This lesson is organized by chapters to build practical mastery step by step.`,
    visualDirection: raw.designTone,
    visual: { type: 'none' },
  });

  raw.chapters.forEach((chapter, chapterIndex) => {
    slides.push({
      kind: 'chapter',
      chapterTitle: chapter.title,
      title: language === 'zh-CN'
        ? `第${chapterIndex + 1}章：${chapter.title}`
        : language === 'es-ES'
          ? `Capitulo ${chapterIndex + 1}: ${chapter.title}`
          : `Chapter ${chapterIndex + 1}: ${chapter.title}`,
      bullets: [chapter.summary],
      narration:
        language === 'zh-CN'
          ? `现在进入第${chapterIndex + 1}章：${chapter.title}。${chapter.summary}`
          : language === 'es-ES'
            ? `Ahora entramos al capitulo ${chapterIndex + 1}: ${chapter.title}. ${chapter.summary}`
          : `Now entering chapter ${chapterIndex + 1}: ${chapter.title}. ${chapter.summary}`,
      visualDirection: raw.designTone,
      visual: { type: 'none' },
    });

    chapter.slides.forEach((slide) => {
      // An answer printed on the same slide as its question is useless for
      // classwork: the learner reads it before thinking. Pull answer lines
      // out into a following slide, deterministically, whatever the model did.
      // Models sometimes prefix a bullet with "Narration:", which then shows up
      // verbatim on the slide. Strip the label; the text itself is content.
      const clean = (point: string) => point.replace(/^(narration|旁白|narracion)\s*[:：]\s*/i, '').trim();
      const isAnswer = (point: string) => /^(答案|参考答案|解析|answer|respuesta)\s*[:：]/i.test(point.trim());
      const answerPoints = slide.keyPoints.filter(isAnswer).map(clean).filter(Boolean);
      const questionPoints = slide.keyPoints.filter((point) => !isAnswer(point)).map(clean).filter(Boolean);
      slides.push({
        kind: 'content',
        chapterTitle: chapter.title,
        title: slide.title,
        bullets: [slide.objective, ...questionPoints].slice(0, 6),
        narration: slide.speakerNotes,
        visualDirection: mergeVisualDirection(raw.designTone, slide.visualDirection),
        layoutHint: slide.layoutHint,
        highlightStat: slide.highlightStat,
        visual: slide.visual || buildFallbackVisual(questionPoints, language),
      });
      if (answerPoints.length) {
        slides.push({
          kind: 'content',
          chapterTitle: chapter.title,
          title: language === 'zh-CN' ? `${slide.title} · 答案与解析` : language === 'es-ES' ? `${slide.title} · Respuestas` : `${slide.title} · Answers`,
          bullets: answerPoints.slice(0, 4),
          narration: language === 'zh-CN' ? '先让学生作答，再翻到这一页核对答案。' : language === 'es-ES' ? 'Primero responde el estudiante; despues revisa esta pagina.' : 'Let students answer first, then reveal this page.',
          visualDirection: mergeVisualDirection(raw.designTone, slide.visualDirection),
          layoutHint: slide.layoutHint,
          highlightStat: slide.highlightStat,
          visual: { type: 'none' },
        });
      }
    });
  });

  slides.push({
    kind: 'recap',
    title: raw.recap.title,
    bullets: [...raw.recap.bullets.slice(0, 5), raw.recap.callToAction],
    narration:
      language === 'zh-CN'
        ? `课程总结：${raw.recap.bullets.join('；')}。行动建议：${raw.recap.callToAction}`
        : language === 'es-ES'
          ? `Resumen: ${raw.recap.bullets.join('; ')}. Accion: ${raw.recap.callToAction}`
        : `Recap: ${raw.recap.bullets.join('; ')}. Action: ${raw.recap.callToAction}`,
    visualDirection: raw.designTone,
    visual: buildFallbackVisual(raw.recap.bullets, language),
  });

  return {
    title: raw.title,
    subtitle: raw.subtitle,
    audience: raw.audience,
    designTone: raw.designTone,
    language,
    slides,
  };
}

function buildVisualSchemaHint(language: 'zh-CN' | 'en-US' | 'es-ES') {
  if (language === 'zh-CN') {
    return `
每页 content slide 必须包含 visual 对象（优先 chart / table / diagram，禁止长期 none）：
"visual": {
  "type": "chart|table|diagram",
  "chartType": "bar|line|pie",          // type=chart 时
  "title": "可选标题",
  "categories": ["类别1","类别2"],      // chart: ≤6
  "series": [{"name":"系列A","values":[1,2]}], // chart: ≤3
  "headers": ["列1","列2"],             // table: ≤4
  "rows": [["a","b"]],                  // table: ≤5 行
  "variant": "process|compare|cards",   // diagram
  "items": [{"label":"步骤1","detail":"说明"}] // diagram: 3-5
}`;
  }
  if (language === 'es-ES') {
    return `
Cada diapositiva de contenido debe incluir visual (preferir chart/table/diagram):
"visual": {
  "type": "chart|table|diagram",
  "chartType": "bar|line|pie",
  "title": "titulo opcional",
  "categories": ["Cat1","Cat2"],
  "series": [{"name":"Serie","values":[1,2]}],
  "headers": ["Col1","Col2"],
  "rows": [["a","b"]],
  "variant": "process|compare|cards",
  "items": [{"label":"Paso","detail":"Detalle"}]
}`;
  }
  return `
Every content slide MUST include a visual object (prefer chart/table/diagram; avoid none):
"visual": {
  "type": "chart|table|diagram",
  "chartType": "bar|line|pie",
  "title": "optional title",
  "categories": ["Cat1","Cat2"],
  "series": [{"name":"Series","values":[1,2]}],
  "headers": ["Col1","Col2"],
  "rows": [["a","b"]],
  "variant": "process|compare|cards",
  "items": [{"label":"Step","detail":"Detail"}]
}`;
}

function buildLlmPrompt(draft: CourseDraft, classroomTitle: string) {
  const isZh = draft.language === 'zh-CN';
  const isEs = draft.language === 'es-ES';
  const visualHint = buildVisualSchemaHint(draft.language);
  const system = isZh
    ? [
        '你是顶级教学设计师与演示文稿专家。',
        '设计准则：统一主题色与 scheme colors、固定版式与占位符、章节分节，并用 Design Ideas 式的多样卡片布局。',
        '请生成结构化 JSON，用于专业级课程 PPTX。',
        '必须章节化分组，至少 10 页，内容具体、可讲授，版式随内容轮换而非千篇一律。',
        '结构化 deck 规则：统一主题色 + scheme colors、固定版式与占位符、章节分节；一页只讲一个核心观点，按「主旨-预览-分章-结论」推进。',
        '每个内容页必须给出可渲染的 visual（图表、表格或图示），数据要贴合本页要点；每页至少一种视觉元素（原生图表、图示、卡片或统计高亮），禁止纯文字页。',
        '原生图表必须有标题和数据标签：数值与单位写在一起（如 35%），series≤3、categories≤6，便于渲染器设置 showTitle/showValue/dataLabelPosition 与主题色。',
        '用卡片、图标圆点、大号统计数字（stat callout）组织信息；留白≥0.5 英寸、块间距 0.3-0.5 英寸并严格对齐，禁止所有页重复同一模板、禁止标题下划线与整页色条、禁止渐变。',
        '练习或小测页必须把完整题干写在标题或第一条 keyPoint（不能只写“检测掌握情况”），答案单独一条并以“答案：”开头，渲染器会把它拆到下一页。',
        '幻灯片数量要匹配用户要求的时长：每张按 20-30 秒讲解估算，5 分钟约 10-12 张，不要把 5 分钟的课生成 16 张。',
        'pptxgenjs gotchas：不要在文本里写 markdown、井号色值或控制字符；标题末尾不加句号；字号正文不低于 14pt；这些约束由渲染器用 isTextBox/margin:0/charSpacing/原生图表/生成后 applyTheme+validate.py 落实，你只需输出干净、可直接渲染的数据。',
        'visualDirection 是仅供 PPT 渲染器使用的内部设计约束：必须写清构图、配色与元素，并驱动 visual 与 SVG 教学插图的生成，绝不能作为幻灯片正文或旁白直接显示。',
        '严禁返回 markdown、解释文字，只返回 JSON。',
      ].join(' ')
    : isEs
      ? [
          'Eres un disenador instruccional y arquitecto de presentaciones de clase mundial.',
          'Principios de diseno: paleta unica con scheme colors, disenos fijos, secciones y disenos de tarjetas variados.',,
          'Genera JSON estrictamente estructurado para un PPTX de aula profesional y rico en contenido.',
          'Debe estar agrupado por capitulos con al menos 10 diapositivas y contenido concreto, alternando disenos segun el contenido.',,
          'Deck estructurado: paleta de tema unica + scheme colors, disenos y marcadores fijos, secciones; una idea central por diapositiva, con flujo mensaje-preview-capitulos-conclusion.',
          'Cada diapositiva de contenido debe incluir visual renderizable (grafico, tabla o diagrama); cada pagina necesita al menos un elemento visual (grafico nativo, diagrama, tarjeta o cifra destacada): prohibidas paginas solo de texto.',
          'Los graficos nativos deben llevar titulo y etiquetas de datos: escribe numero y unidad juntos (p. ej. 35%), series<=3 y categorias<=6 para showTitle/showValue/dataLabelPosition con colores del tema.',
          'Organiza con tarjetas, iconos en circulos y cifras grandes (stat callout); margen >=0.5 pulgadas, separacion 0.3-0.5 pulgadas y alineacion estricta; no repitas una sola plantilla, no subrayes titulos, no uses barras de color de borde ni degradados.',
          'Cada diapositiva de practica o prueba debe incluir el enunciado completo en el titulo o en el primer keyPoint (no solo "comprobar comprension"); la respuesta va en una linea aparte que empiece por "Respuesta:".',
          'Ajusta el numero de diapositivas a la duracion pedida: unos 20-30 segundos de narracion por diapositiva; una clase de 5 minutos son 10-12, no 16.',
          'Detalles pptxgenjs: nada de markdown, colores con # ni caracteres de control en el texto; titulo sin punto final; cuerpo >=14pt; el renderizador aplica isTextBox/margin:0/charSpacing/graficos nativos/applyTheme+validate.py.',
          'visualDirection es una instruccion interna de renderizado: define composicion, paleta y elementos, y debe guiar el visual y la ilustracion SVG; nunca aparece como texto visible ni narracion.',
          'Devuelve solo JSON, sin markdown ni explicaciones.',
        ].join(' ')
      : [
        'You are a world-class instructional designer and presentation architect.',
        'Design principles: one theme palette with scheme colors, fixed layouts, sections, and varied Design Ideas style cards.',,
        'Generate strictly structured JSON for a professional, content-rich classroom PPTX.',
        'Must be chapter-grouped with at least 10 slides and concrete teachable content.',
        'Vary layouts by content instead of reusing one template.',
        'Structured deck: one theme palette + scheme colors, fixed layouts/placeholders, sections, one core message per slide, pyramid flow (message, preview, sections, conclusion).',
        'Every content slide must include a renderable visual (chart, table, or diagram) matching the slide content; every page needs at least one visual element (native chart, diagram, card, or stat highlight) - no text-only slides.',
        'Native charts need a title and data labels: write number and unit together (e.g. 35%), keep categories <=6 and series <=3 so the renderer can set showTitle/showValue/dataLabelPosition with theme colors.',
        'Use cards, icons in colored circles, and large stat callouts; keep >=0.5 inch margins, 0.3-0.5 inch gaps, and strict alignment; never repeat one template, underline titles, add edge color bars, or use gradients.',
        'Every practice or quiz slide must put the full question in the title or the first keyPoint (never just "check understanding"); the answer goes on its own line starting with "Answer:" and the renderer moves it to the next slide.',
        'Match the slide count to the requested duration: about 20-30 seconds of narration per slide, so a 5-minute lesson is roughly 10-12 slides, not 16.',
        'pptxgenjs gotchas: no markdown, hash-prefixed colors, or control characters in text; no period at the end of titles; body text >=14pt; the renderer handles isTextBox/margin:0/charSpacing/native charts/applyTheme+validate.py - you only return clean renderable data.',
        'visualDirection is an internal renderer instruction: specify composition, palette, and elements, and drive both the visual and the SVG teaching illustration; never appear as visible slide copy or narration.',
        'Return JSON only, no markdown and no explanation.',
      ].join(' ');

  const user = isZh
    ? `
课程标题：${classroomTitle}
授课语言：${draft.language}
用户需求：${draft.requirement}

请输出 JSON，结构如下：
{
  "title": "课程名称",
  "subtitle": "副标题",
  "audience": "受众",
  "designTone": "视觉风格说明",
  "chapters": [
    {
      "title": "章节标题",
      "summary": "章节导语",
      "slides": [
        {
          "title": "页面标题",
          "objective": "本页学习目标",
          "keyPoints": ["要点1", "要点2", "要点3"],
          "speakerNotes": "旁白脚本，1-3句短句",
          "visualDirection": "画面设计建议",
          "layoutHint": "cards|timeline|compare|chart-table",
          "highlightStat": "本页最关键的数字+单位（无数字则给最短核心词）",
          "visual": { "type": "diagram", "variant": "process", "title": "流程", "items": [{"label":"步骤1","detail":"说明"}] }
        }
      ]
    }
  ],
  "recap": {
    "title": "总结页标题",
    "bullets": ["总结点1", "总结点2", "总结点3"],
    "callToAction": "行动建议"
  }
}

${visualHint}

硬性要求：
1) chapters 至少 3 个；
2) 每章 slides 至少 2 页；
3) 全部 content slides 总计不少于 8 页；
4) 内容必须专业具体，不要空泛口号；
5) keyPoints 每页 3-5 条；
6) speakerNotes 必须可直接口播，使用 1-3 句短句，避免重复，不要复述标题和要点，控制在简洁表达；
7) speakerNotes 语气要平缓自然，适合稳定语速播报，不要使用夸张语气、口号式表达或连续排比；
8) visualDirection 给出具体画面构图、配色与元素建议，并让 visual 实际落实这些建议；它是内部渲染指令，不得复制、改写或作为任何可见幻灯片文字与旁白；
9) 每个 content slide 必须输出合法 visual：chart 类别≤6、series≤3；table 列≤4、行≤5；diagram items 3-5；当 visualDirection 指定流程、对比、多模态图标等元素时，优先选择对应的 diagram 变体并在 visual 中表达；尽量轮换 chart/table/diagram；
10) 生动版式：每页至少一种视觉元素（原生图表/图示/卡片/统计高亮），关键数字放进要点开头以便大号强调，章节页与内容页交替出现，元素对齐、留白充足，禁止所有内容页使用同一模板；
11) 每个 content slide 必须在 slide 顶层输出 layoutHint，只允许 cards/timeline/compare/chart-table 四种之一，流程/步骤用 timeline、对比用 compare、图表或表格数据用 chart-table、概念要点用 cards，且整份 deck 至少轮换使用三种；
12) 每个 content slide 必须在 slide 顶层输出 highlightStat（不超过 12 个汉字，数字与单位连写，如 35% 或 4步），渲染器会把它做成大号统计卡；无数字时给最短核心词；
13) 原生图表带标题与数据标签、卡片+图标圆点+stat callout、留白与对齐；不要渐变、标题下划线、整页/边缘色条，不要在文本里写 markdown 或井号色值；标题末尾不加句号。
`
    : isEs
      ? `
Titulo del curso: ${classroomTitle}
Idioma: ${draft.language}
Requisito del usuario: ${draft.requirement}

Devuelve JSON con esta estructura:
{
  "title": "Titulo del curso",
  "subtitle": "Subtitulo",
  "audience": "Audiencia",
  "designTone": "Direccion de diseno",
  "chapters": [
    {
      "title": "Titulo del capitulo",
      "summary": "Introduccion del capitulo",
      "slides": [
        {
          "title": "Titulo de la diapositiva",
          "objective": "Objetivo de aprendizaje",
          "keyPoints": ["Punto 1", "Punto 2", "Punto 3"],
          "speakerNotes": "Guion de narracion, 1-3 frases breves",
          "visualDirection": "Guia concreta de composicion visual",
          "layoutHint": "cards|timeline|compare|chart-table",
          "highlightStat": "Cifra clave con unidad (o palabra central breve)",
          "visual": { "type": "table", "headers": ["A","B"], "rows": [["1","2"]] }
        }
      ]
    }
  ],
  "recap": {
    "title": "Titulo del resumen",
    "bullets": ["Punto de resumen 1", "Punto de resumen 2", "Punto de resumen 3"],
    "callToAction": "Accion sugerida"
  }
}

${visualHint}

Restricciones obligatorias:
1) al menos 3 capitulos;
2) al menos 2 diapositivas por capitulo;
3) al menos 8 diapositivas de contenido en total;
4) el contenido debe ser concreto y profesional, sin slogans vacios;
5) 3-5 key points por diapositiva;
6) speakerNotes debe poder narrarse directamente, con 1-3 frases breves y sin repeticiones ni reformulaciones innecesarias del titulo o los puntos clave;
7) speakerNotes debe sonar sereno y natural, apto para una locucion de ritmo calmado, sin tono exagerado ni frases grandilocuentes;
8) visualDirection debe incluir composicion, paleta y elementos concretos, y el visual debe materializarlos; es una instruccion interna, nunca texto visible ni narracion;
9) cada diapositiva de contenido debe incluir visual valido (chart/table/diagram); si visualDirection pide flujo, comparacion o iconos multimodales, elige la variante de diagrama correspondiente y expresala en visual; rota tipos cuando sea posible;
10) diseno vivo: al menos un elemento visual por pagina (grafico nativo, diagrama, tarjeta o cifra destacada), coloca las cifras clave al inicio de los puntos para resaltarlas con tamano grande, alterna paginas de capitulo y contenido, alinea los elementos y deja espacios en blanco;
11) cada diapositiva de contenido debe incluir layoutHint en el nivel superior de la diapositiva: solo cards/timeline/compare/chart-table; flujo o pasos=timeline, comparacion=compare, grafico o tabla=chart-table, conceptos=cards; usa al menos tres valores distintos en el deck;
12) cada diapositiva de contenido debe incluir highlightStat en el nivel superior (maximo 12 palabras, numero y unidad juntos, p. ej. 35% o 4 pasos); el renderizador lo muestra como cifra grande; sin numero, usa la palabra central mas breve;
13) sigue SKILL.md: graficos nativos con titulo y etiquetas de datos, tarjetas + iconos en circulos + cifra destacada, margenes y alineacion; sin degradados, subrayados bajo titulos, barras de color laterales, markdown ni colores con # en el texto; titulo sin punto final.
`
      : `
Course title: ${classroomTitle}
Language: ${draft.language}
User requirement: ${draft.requirement}

Return JSON in this shape:
{
  "title": "Course title",
  "subtitle": "Subtitle",
  "audience": "Audience",
  "designTone": "Design direction",
  "chapters": [
    {
      "title": "Chapter title",
      "summary": "Chapter intro",
      "slides": [
        {
          "title": "Slide title",
          "objective": "Learning objective",
          "keyPoints": ["Point 1", "Point 2", "Point 3"],
          "speakerNotes": "Narration script, 1-3 short sentences",
          "visualDirection": "Specific visual composition guidance",
          "layoutHint": "cards|timeline|compare|chart-table",
          "highlightStat": "Key figure with unit (or a short core keyword)",
          "visual": { "type": "chart", "chartType": "bar", "categories": ["A","B"], "series": [{"name":"Score","values":[3,5]}] }
        }
      ]
    }
  ],
  "recap": {
    "title": "Recap title",
    "bullets": ["Recap point 1", "Recap point 2", "Recap point 3"],
    "callToAction": "Action item"
  }
}

${visualHint}

Hard constraints:
1) at least 3 chapters;
2) at least 2 slides per chapter;
3) at least 8 content slides in total;
4) content must be concrete and professional, not generic slogans;
5) 3-5 key points per slide;
6) speakerNotes must be directly narratable using 1-3 short sentences, with no repetition and no unnecessary restatement of the title or bullets;
7) speakerNotes should sound calm and natural for a steady speaking pace, avoiding hype, slogans, and over-dense wording;
8) visualDirection must specify concrete composition, palette, and visual elements, and the visual must materialize them; it is an internal renderer instruction, never visible slide text or narration;
9) every content slide must include a valid visual (chart/table/diagram); when visualDirection calls for a process, comparison, or multimodal icons, select the corresponding diagram variant and express it in visual; rotate types when possible; chart categories ≤6 and series ≤3; table columns ≤4 and rows ≤5; diagram items 3-5;
10) lively layout: at least one visual element per page (native chart, diagram, card, or stat highlight), put key numbers at the start of bullets so they can be emphasized in a large type size, alternate chapter and content pages, keep elements aligned with generous whitespace, and never reuse a single template for every content page;
11) every content slide MUST put layoutHint at the slide top level: only cards/timeline/compare/chart-table; process/steps=timeline, comparison=compare, chart/table data=chart-table, concepts=cards; use at least three distinct values across the deck;
12) every content slide MUST put highlightStat at the slide top level (max 12 words, number and unit together, e.g. 35% or 4 steps); the renderer turns it into a large stat callout; if there is no number, use the shortest core keyword;
13) follow SKILL.md: native charts with title and data labels, cards + circled icons + stat callouts, whitespace and alignment; no gradients, title underlines, full-width/edge color bars, markdown, or hash-prefixed colors in text; no period at the end of titles.
`;

  return {
    system,
    user,
  };
}

export async function generateStructuredDeckByLlm(args: {
  draft: CourseDraft;
  classroomTitle: string;
}): Promise<StructuredDeckDocument> {
  const { system, user } = buildLlmPrompt(args.draft, args.classroomTitle);

  const raw = await callDeepSeekJson<LlmDeckDraft>([
    { role: 'system', content: system },
    { role: 'user', content: user },
  ], {
    temperature: 0.35,
    maxTokens: 6500,
    timeoutMs: 270_000,
  });

  const normalized = normalizeDeckDraft(raw, args.draft.language, args.classroomTitle);
  const baseDoc = buildStructuredDeckDocument(normalized, args.draft.language);
  return ensureMinimumSlides(baseDoc, 10);
}
