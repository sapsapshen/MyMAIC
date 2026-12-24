import type { Metadata } from 'next';
import { SilsPageView } from '@/components/learn/sils-page-view';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: "访问统计 · 超智空间",
  robots: { index: false },
};

export default function Page() {
  return <SilsPageView pagePath="analytics" />;
}
