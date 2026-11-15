import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '隐私政策',
  description: 'MyMAIC 收集哪些信息、如何使用，以及课堂内容与账号数据的边界。',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
