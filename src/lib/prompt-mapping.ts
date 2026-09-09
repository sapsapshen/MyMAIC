import type { CourseDraft } from '@/lib/types';

function normalizePrompt(value: string | undefined): string {
  return String(value || '').trim();
}

export function buildVideoPromptConstraints(language: CourseDraft['language'] | undefined): string {
  const zhDirective = [
    '用 Remotion 生成纯 PPT 页面教学视频。',
    '硬性约束：输入是一组顺序 PPT 页面和一组一一对应的 WAV。',
    '页码 n 只能使用第 n 页 PPT 和第 n 个 WAV。',
    '总时长不要预设，必须等于全部 WAV 时长顺序累加。',
    '不允许出现 PPT 页面内容之外的任何画面元素。',
    '不允许出现人物、角色、讲师、学生、额外背景、额外插图、额外镜头。',
    '每页只做原页面展示、文字高亮、局部聚焦、自然翻页。',
    '文字高亮必须与当前旁白语义同步，按讲解顺序逐段或逐句切换。',
    '不改写 PPT 内容，不改写音频，不添加背景音乐，不添加额外音效。',
    '输出应为可直接渲染的 Remotion composition。',
  ].join(' ');

  const enDirective = [
    'Generate a pure PPT teaching video with Remotion.',
    'Hard constraints: the input is an ordered set of PPT pages and a matching ordered set of WAV files.',
    'Page n may only use PPT page n and WAV file n.',
    'Do not preset the total duration; it must equal the cumulative duration of all WAV files.',
    'Do not show any visual elements outside the original PPT page content.',
    'Do not add people, roles, lecturers, students, extra backgrounds, extra illustrations, or extra camera shots.',
    'Each page may only use the original page view, text highlighting, local focus, and natural page transitions.',
    'Text highlights must stay synchronized with the narration semantics and switch in speaking order sentence by sentence or segment by segment.',
    'Do not rewrite PPT content, do not rewrite audio, and do not add background music or extra sound effects.',
    'The output must be a directly renderable Remotion composition.',
  ].join(' ');

  const esDirective = [
    'Genera un video didactico solo con paginas PPT usando Remotion.',
    'Restricciones estrictas: la entrada es un conjunto ordenado de paginas PPT y un conjunto ordenado de archivos WAV correspondientes.',
    'La pagina n solo puede usar la pagina PPT n y el archivo WAV n.',
    'No predefinas la duracion total; debe ser igual a la suma acumulada de la duracion de todos los WAV.',
    'No muestres elementos visuales fuera del contenido original de la pagina PPT.',
    'No agregues personas, roles, docentes, estudiantes, fondos extra, ilustraciones extra ni tomas de camara extra.',
    'Cada pagina solo puede usar la vista original, resaltado de texto, enfoque local y transiciones naturales de pagina.',
    'Los resaltados de texto deben sincronizarse con la semantica de la narracion y cambiar en el orden de la explicacion, frase por frase o bloque por bloque.',
    'No reescribas el contenido del PPT, no reescribas el audio y no agregues musica de fondo ni efectos de sonido extra.',
    'La salida debe ser una composicion de Remotion renderizable directamente.',
  ].join(' ');

  return language === 'zh-CN' ? zhDirective : language === 'es-ES' ? esDirective : enDirective;
}

export function applyVideoPromptConstraints(basePrompt: string, language: CourseDraft['language'] | undefined): string {
  const normalizedBasePrompt = normalizePrompt(basePrompt);
  const directive = buildVideoPromptConstraints(language);
  return normalizedBasePrompt
    ? `${normalizedBasePrompt}\n\nVideo production constraints: ${directive}`
    : directive;
}

export function resolveClassroomPrompt(draft: CourseDraft | undefined): string {
  const mapped = normalizePrompt(draft?.promptHints?.classroomPrompt);
  if (mapped) return mapped;
  return normalizePrompt(draft?.requirement);
}

export function resolveVideoPrompt(draft: CourseDraft | undefined): string {
  const mapped = normalizePrompt(draft?.promptHints?.videoPrompt);
  const base = mapped || normalizePrompt(draft?.requirement);
  return base;
}
