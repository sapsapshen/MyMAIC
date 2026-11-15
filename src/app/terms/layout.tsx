import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '服务协议',
  description: 'MyMAIC 的订阅、计费、退款、AI 生成内容标识与使用边界。',
  alternates: { canonical: '/terms' },
};

export default function TermsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
