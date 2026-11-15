import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '登录或注册',
  description: '登录 MyMAIC，继续你的课堂、Mentor 辅导与订阅。',
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
