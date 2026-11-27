import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { DemoClassroom } from './demo-classroom';

/**
 * 免登录样例课堂的服务端外壳。
 *
 * 元数据由服务端按 cookie 语言生成；真正需要浏览器状态的课堂壳在
 * demo-classroom.tsx。拆分之后，/demo 的首屏 HTML 有标题、说明和课堂大纲，
 * 不再是「正在准备内容」的空壳。
 */
const DEMO_METADATA = {
  'zh-CN': {
    title: '样例课堂：强化学习决策模拟',
    description: '免登录体验一节完整的 MyMAIC 多智能体课堂：场景、智能体讨论、讲义与互动，先看结果再决定是否订阅。',
    ogDescription: '免登录体验完整的 AI 多智能体课堂：先看一节课怎么运行，再生成你自己的课堂。',
  },
  'en-US': {
    title: 'Sample classroom: Reinforcement learning decisions',
    description: 'Try a full MyMAIC multi-agent classroom without signing in: scenes, agent discussion, lesson notes, and interaction.',
    ogDescription: 'See how a multi-agent classroom runs before generating your own.',
  },
  'es-ES': {
    title: 'Aula de ejemplo: decisiones con aprendizaje por refuerzo',
    description: 'Prueba un aula multiagente completa de MyMAIC sin iniciar sesion: escenas, debate de agentes, apuntes e interaccion.',
    ogDescription: 'Mira como funciona un aula multiagente antes de crear la tuya.',
  },
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const raw = (await cookies()).get('mymaic-ui-language')?.value;
  const language = raw === 'en-US' || raw === 'es-ES' ? raw : 'zh-CN';
  const copy = DEMO_METADATA[language];
  return {
    title: copy.title,
    description: copy.description,
    alternates: { canonical: '/demo' },
    openGraph: {
      type: 'article',
      title: `MyMAIC · ${copy.title}`,
      description: copy.ogDescription,
    },
  };
}

export default function DemoClassroomPage() {
  return <DemoClassroom />;
}
