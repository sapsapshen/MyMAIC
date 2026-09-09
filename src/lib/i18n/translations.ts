export type Locale = 'zh-CN' | 'en-US' | 'es-ES';

export interface Translations {
  navigation: {
    home: string;
    practice: string;
    explore: string;
    myLearning: string;
    pricing: string;
    settings: string;
    login: string;
    register: string;
    logout: string;
    account: string;
  };
  common: {
    search: string;
    loading: string;
    error: string;
    success: string;
    cancel: string;
    confirm: string;
    save: string;
    delete: string;
    edit: string;
    view: string;
  };
  classroom: {
    title: string;
    startClassroom: string;
    enterClassroom: string;
    generateClassroom: string;
    requirementPlaceholder: string;
    aiTeacher: string;
    aiAssistant: string;
    curiousStudent: string;
    noteTaker: string;
    thinker: string;
    discussionRounds: string;
    webSearch: string;
    voice: string;
    videoSearch: string;
    videoGeneration: string;
    additionalMaterials: string;
    enabled: string;
    disabled: string;
    role: string;
    teacher: string;
    assistant: string;
    student: string;
  };
}

export const translations: Record<Locale, Translations> = {
  'zh-CN': {
    navigation: {
      home: '首页',
      practice: '练习',
      explore: '探索',
      myLearning: '我的学习',
      pricing: '定价',
      settings: '设置',
      login: '登录',
      register: '免费注册',
      logout: '退出',
      account: '账号',
    },
    common: {
      search: '搜索',
      loading: '加载中...',
      error: '错误',
      success: '成功',
      cancel: '取消',
      confirm: '确认',
      save: '保存',
      delete: '删除',
      edit: '编辑',
      view: '查看',
    },
    classroom: {
      title: '课堂起点 · 明确目标',
      startClassroom: '开始课堂',
      enterClassroom: '进入课堂',
      generateClassroom: '生成课堂',
      requirementPlaceholder: '例如：为本科生设计一节 Transformer 注意力课，含讲解、例子、提问与语音答疑。',
      aiTeacher: 'AI 教师',
      aiAssistant: 'AI 助教',
      curiousStudent: '好奇宝宝',
      noteTaker: '笔记员',
      thinker: '思考者',
      discussionRounds: '讨论轮数',
      webSearch: '网页搜索',
      voice: '语音',
      videoSearch: '视频搜索',
      videoGeneration: '视频生成',
      additionalMaterials: '附加资料 (PDF/PPT)',
      enabled: '已启用',
      disabled: '关闭',
      role: '角色',
      teacher: '教师',
      assistant: '助教',
      student: '学生',
    },
  },
  'en-US': {
    navigation: {
      home: 'Home',
      practice: 'Practice',
      explore: 'Explore',
      myLearning: 'My Learning',
      pricing: 'Pricing',
      settings: 'Settings',
      login: 'Sign In',
      register: 'Free Register',
      logout: 'Sign Out',
      account: 'Account',
    },
    common: {
      search: 'Search',
      loading: 'Loading...',
      error: 'Error',
      success: 'Success',
      cancel: 'Cancel',
      confirm: 'Confirm',
      save: 'Save',
      delete: 'Delete',
      edit: 'Edit',
      view: 'View',
    },
    classroom: {
      title: 'Lesson Start · Lock the Goal',
      startClassroom: 'Start Classroom',
      enterClassroom: 'Enter Classroom',
      generateClassroom: 'Generate Classroom',
      requirementPlaceholder: 'e.g., Design a Transformer attention lesson for undergraduates with explanations, examples, questions, and voice Q&A.',
      aiTeacher: 'AI Teacher',
      aiAssistant: 'AI Assistant',
      curiousStudent: 'Curious Student',
      noteTaker: 'Note Taker',
      thinker: 'Thinker',
      discussionRounds: 'Discussion Rounds',
      webSearch: 'Web Search',
      voice: 'Voice',
      videoSearch: 'Video Search',
      videoGeneration: 'Video Generation',
      additionalMaterials: 'Additional Materials (PDF/PPT)',
      enabled: 'Enabled',
      disabled: 'Disabled',
      role: 'Role',
      teacher: 'Teacher',
      assistant: 'Assistant',
      student: 'Student',
    },
  },
  'es-ES': {
    navigation: {
      home: 'Inicio',
      practice: 'Práctica',
      explore: 'Explorar',
      myLearning: 'Mi Aprendizaje',
      pricing: 'Precios',
      settings: 'Ajustes',
      login: 'Entrar',
      register: 'Registro Gratis',
      logout: 'Salir',
      account: 'Cuenta',
    },
    common: {
      search: 'Buscar',
      loading: 'Cargando...',
      error: 'Error',
      success: 'Éxito',
      cancel: 'Cancelar',
      confirm: 'Confirmar',
      save: 'Guardar',
      delete: 'Eliminar',
      edit: 'Editar',
      view: 'Ver',
    },
    classroom: {
      title: 'Inicio de Clase · Fijar el Objetivo',
      startClassroom: 'Iniciar Clase',
      enterClassroom: 'Entrar al Aula',
      generateClassroom: 'Generar Clase',
      requirementPlaceholder: 'ej. Diseña una clase sobre atención en Transformers para universitarios con explicaciones, ejemplos, preguntas y Q&A por voz.',
      aiTeacher: 'Docente IA',
      aiAssistant: 'Asistente IA',
      curiousStudent: 'Estudiante Curioso',
      noteTaker: 'Relator',
      thinker: 'Debatiente',
      discussionRounds: 'Rondas de Discusión',
      webSearch: 'Búsqueda Web',
      voice: 'Voz',
      videoSearch: 'Búsqueda de Video',
      videoGeneration: 'Generación de Video',
      additionalMaterials: 'Materiales Adicionales (PDF/PPT)',
      enabled: 'Activado',
      disabled: 'Desactivado',
      role: 'Rol',
      teacher: 'Docente',
      assistant: 'Asistente',
      student: 'Estudiante',
    },
  },
};

export function t(locale: Locale, path: string): string {
  const keys = path.split('.');
  let value: unknown = translations[locale];
  
  for (const key of keys) {
    if (value && typeof value === 'object' && key in value) {
      value = (value as Record<string, unknown>)[key];
    } else {
      return path; // Return the key itself if translation not found
    }
  }
  
  return typeof value === 'string' ? value : path;
}
