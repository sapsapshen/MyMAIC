import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '课堂生成工作台',
  description:
    '写清教学对象、时长与产出，MyMAIC 生成课堂结构、讲义、互动和多模态交付素材。',
  alternates: { canonical: '/practice' },
};

export default function PracticeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
