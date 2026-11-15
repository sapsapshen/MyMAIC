import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Mentor 课后辅导',
  description:
    '课堂结束之后继续追问：答疑、薄弱点诊断、复习测验、深度研究与苏格拉底式追问。',
  alternates: { canonical: '/mentor' },
};

export default function MentorLayout({ children }: { children: React.ReactNode }) {
  return children;
}
