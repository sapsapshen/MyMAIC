import type { Metadata } from 'next';
import { SilsPageView } from '@/components/learn/sils-page-view';

export const metadata: Metadata = {
  title: "结业纪念证书 · 超智空间",
};

export default function Page() {
  return <SilsPageView pagePath="certificate" />;
}
