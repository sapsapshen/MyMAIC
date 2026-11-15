import type { Metadata } from 'next';
import { DemoClassroom } from './demo-classroom';

/**
 * 免登录样例课堂的服务端外壳。
 *
 * 元数据必须由服务端组件导出；真正需要浏览器状态的课堂壳在
 * demo-classroom.tsx。拆分之后，/demo 的首屏 HTML 有标题、说明和课堂大纲，
 * 不再是「正在准备内容」的空壳。
 */
export const metadata: Metadata = {
  title: '样例课堂：强化学习决策模拟',
  description:
    '免登录体验一节完整的 MyMAIC 多智能体课堂：场景、智能体讨论、讲义与互动，先看结果再决定是否订阅。',
  alternates: {
    canonical: '/demo',
  },
  openGraph: {
    type: 'article',
    title: 'MyMAIC 样例课堂：强化学习决策模拟',
    description:
      '免登录体验完整的 AI 多智能体课堂：先看一节课怎么运行，再生成你自己的课堂。',
  },
};

export default function DemoClassroomPage() {
  return <DemoClassroom />;
}
