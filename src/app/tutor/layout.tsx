import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AI 辅导',
  description: 'MyMAIC 的 AI 辅导入口：围绕课堂内容答疑、诊断与练习。',
  alternates: { canonical: '/tutor' },
};

export default function TutorLayout({ children }: { children: React.ReactNode }) {
  return children;
}
