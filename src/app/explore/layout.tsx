import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '探索课堂主题',
  description:
    '浏览可生成的课堂主题与教学场景，从真实议题出发找到下一节值得讲的课。',
  alternates: { canonical: '/explore' },
};

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return children;
}
