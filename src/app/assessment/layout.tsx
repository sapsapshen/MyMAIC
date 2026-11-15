import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AI 抗性测评控制台',
  description: '生成随堂过程题、分步草稿链与口头追问清单，并查看每一步的时间、修订与 AI 使用声明证据。',
  alternates: { canonical: '/assessment' },
  robots: { index: false, follow: false },
};

export default function AssessmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
