import type { Metadata } from 'next';
import { SilsPageView } from '@/components/learn/sils-page-view';

export const metadata: Metadata = {
  title: "超智空间 · MyMAIC",
};

export default function Page() {
  return <SilsPageView pageKey="index" />;
}
