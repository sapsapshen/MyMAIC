import type { CourseDraft, SlideVisual } from '@/lib/types';

export interface PptPreviewSlide {
  kind?: 'cover' | 'chapter' | 'content' | 'recap';
  chapterTitle?: string;
  title: string;
  bullets: string[];
  narration: string;
  visualDirection?: string;
  visual?: SlideVisual;
}

export interface PptPreviewDocument {
  title: string;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  slides: PptPreviewSlide[];
}

export function deriveClassroomTitle(draft: CourseDraft): string {
  return draft.requirement.split(/[\n。.!?]/)[0]?.trim() || 'Generated classroom';
}

/**
 * Generate student-focused course curriculum slides from requirement text.
 * The structure is:
 * - Slide 1: Course Title + Learning Objectives
 * - Slides 2-n: Core Knowledge Points (key concepts, definitions, applications)
 * - Last Slide: Summary & Review
 */
function buildStudentCurriculumSlides(
  requirement: string,
  language: 'zh-CN' | 'en-US' | 'es-ES',
): PptPreviewSlide[] {
  const slides: PptPreviewSlide[] = [];

  // Step 1: Parse the requirement to extract course structure
  const lines = requirement.split(/[\n。.!?]+/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return [];
  }

  const courseTitle = lines[0]?.trim() || 'Course';
  const objectives = lines.slice(1, 2);

  // Slide 1: Course Overview
  slides.push({
    title: courseTitle,
    bullets: [
      language === 'zh-CN' ? '学习目标' : language === 'es-ES' ? 'Objetivos de aprendizaje' : 'Learning Objectives',
      ...(objectives.length > 0
        ? objectives.map((obj) => obj.trim()).slice(0, 3)
        : [
            language === 'zh-CN'
              ? '掌握关键概念'
              : language === 'es-ES'
                ? 'Comprender conceptos clave'
                : 'Understand key concepts',
          ]),
    ],
    narration: objectives.length > 0
      ? `${courseTitle}。${language === 'zh-CN' ? '本课程的学习目标是' : language === 'es-ES' ? 'Este curso tiene como objetivo' : 'This course aims to'}${objectives.join(language === 'zh-CN' ? '、' : ', ')}`
      : language === 'zh-CN'
        ? `${courseTitle}。本课程将帮助你掌握关键概念并理解实际应用。`
        : language === 'es-ES'
          ? `${courseTitle}. Este curso te ayudara a comprender los conceptos clave y su aplicacion practica.`
          : `${courseTitle}. This lesson will help you understand the key concepts and practical applications.`,
  });

  // Step 2: Extract key concepts from lines
  // Group remaining lines into thematic sections (2-3 lines per section)
  const conceptLines = lines.slice(Math.min(2, lines.length));
  const groupSize = Math.max(1, Math.ceil(conceptLines.length / 4)); // Create 3-5 content slides
  for (let i = 0; i < conceptLines.length; i += groupSize) {
    const chunk = conceptLines.slice(i, i + groupSize);
    if (chunk.length === 0) continue;

    const sectionTitle = chunk[0]?.slice(0, 32)?.trim() || `${language === 'zh-CN' ? '主题' : language === 'es-ES' ? 'Tema' : 'Topic'} ${Math.floor(i / groupSize) + 1}`;
    const keyPoints = chunk.slice(0, 1).map((line) => line.slice(0, 80).trim());

    slides.push({
      title: sectionTitle,
      bullets: [
        ...keyPoints,
        language === 'zh-CN'
          ? '核心要点：理解基本定义'
          : language === 'es-ES'
            ? 'Punto clave: comprender la definicion'
            : 'Key Point: Understand the definition',
        language === 'zh-CN'
          ? '实际应用：在真实场景中的使用'
          : language === 'es-ES'
            ? 'Aplicacion: como usarlo en la practica'
            : 'Application: How to apply in practice',
      ].filter(Boolean),
      narration: language === 'zh-CN'
        ? `这一部分介绍${sectionTitle}。你需要理解${chunk.map((line) => line.slice(0, 40)).join('，并关注')}。`
        : language === 'es-ES'
          ? `En esta parte veremos ${sectionTitle}. Debes comprender ${chunk.map((line) => line.slice(0, 40)).join(', y tambien ')}`
          : `This section covers ${sectionTitle}. Focus on ${chunk.map((line) => line.slice(0, 40)).join(', and ')}`,
    });
  }

  // Step 3: Summary slide
  if (slides.length > 1) {
    slides.push({
      title:
        language === 'zh-CN'
          ? '课程总结'
          : language === 'es-ES'
            ? 'Resumen'
            : 'Summary',
      bullets: [
        language === 'zh-CN'
          ? '完成了核心知识点学习'
          : language === 'es-ES'
            ? 'Se cubrieron conceptos clave'
            : 'Covered key concepts',
        language === 'zh-CN'
          ? '掌握了实践应用方法'
          : language === 'es-ES'
            ? 'Se comprendieron aplicaciones practicas'
            : 'Understood practical applications',
        language === 'zh-CN'
          ? '已准备好进阶学习'
          : language === 'es-ES'
            ? 'Listo para temas avanzados'
            : 'Ready for advanced topics',
      ],
      narration:
        language === 'zh-CN'
          ? '祝贺你！已完成本课程的学习。现在你已掌握核心概念，可以进阶到更深层的学习内容。'
          : language === 'es-ES'
            ? 'Felicidades. Has completado este curso. Ahora comprendes los conceptos clave y estas listo para avanzar.'
            : 'Congratulations! You have completed this course. You now understand the core concepts and are ready to move forward.',
    });
  }

  return slides.slice(0, 20);
}

export function buildPptPreviewDocument(
  draft: CourseDraft,
  classroomTitle?: string,
): PptPreviewDocument {
  const title = classroomTitle || deriveClassroomTitle(draft);
  const slides = buildStudentCurriculumSlides(draft.requirement, draft.language);

  return {
    title,
    language: draft.language,
    slides: slides.length > 0 ? slides : [
      {
        title,
        bullets: [
          draft.language === 'zh-CN' ? '课程内容' : draft.language === 'es-ES' ? 'Contenido del curso' : 'Course Content',
          draft.requirement.split(/[\n。.!?]+/)[0]?.slice(0, 80)?.trim() || 'Loading...',
        ],
        narration: draft.requirement.split(/[\n。.!?]+/)[0] || title,
      },
    ],
  };
}
