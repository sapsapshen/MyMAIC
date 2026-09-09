'use client';

import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { ShinyText } from '@/components/rb-effects';

const BRAND_COPY = {
  'zh-CN': {
    title: 'AI 原生互动教学平台',
    text: '多智能体课堂系统，为你打造沉浸式、个性化的学习旅程。登录后即可管理工作台、课堂与生成资产。',
  },
  'en-US': {
    title: 'AI-Native Interactive Learning Platform',
    text: 'A multi-agent classroom system for immersive, personalized learning. Sign in to manage your workspace, classrooms, and generated assets.',
  },
  'es-ES': {
    title: 'Plataforma de Aprendizaje Interactiva con IA',
    text: 'Un sistema de aula multiagente para aprendizaje inmersivo y personalizado. Inicia sesion para gestionar tu espacio, aulas y activos generados.',
  },
};

export function UdsAuthBrandCopy() {
  const { language } = useUiPreferences();
  const copy = BRAND_COPY[language] ?? BRAND_COPY['en-US'];

  return (
    <>
      <h2 className="uds-auth-shell__title">
        <ShinyText>{copy.title}</ShinyText>
      </h2>
      <p className="uds-auth-shell__text">{copy.text}</p>
    </>
  );
}
