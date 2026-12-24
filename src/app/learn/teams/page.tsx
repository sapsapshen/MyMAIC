import type { Metadata } from 'next';
import { SilsPageView } from '@/components/learn/sils-page-view';

export const metadata: Metadata = {
  title: "企业内训 · 超智空间",
};

export default function Page() {
  return <SilsPageView pagePath="teams" />;
}
