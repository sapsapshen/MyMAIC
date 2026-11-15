import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '学习旅程',
  description:
    '从一句话目标到一节可运行的 AI 课堂：MyMAIC 的完整使用路径，身份、目标、预览与工作台一步不缺。',
  alternates: { canonical: '/guide' },
};

export default function GuideLayout({ children }: { children: React.ReactNode }) {
  return children;
}
