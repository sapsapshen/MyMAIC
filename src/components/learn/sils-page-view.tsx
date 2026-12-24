import { SubscribeFooter } from '@/components/subscribe-footer';
import { SilsRuntime } from './sils-runtime';
import { buildSilsLangBootScript } from '@/lib/sils-lang-boot';
import PAGES from '@/lib/sils-pages/pages.json';

interface PageData {
  html: string;
  scripts: string[];
  inlineScripts: string[];
}

const pages = PAGES as unknown as Record<string, PageData>;

export function SilsPageView({ pageKey }: { pageKey: string }) {
  const data = pages[pageKey] || pages.index;
  return (
    <div className="sils-next-page" style={{ background: '#f4f7f2', minHeight: '60vh' }}>
      <script dangerouslySetInnerHTML={{ __html: buildSilsLangBootScript() }} />
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/sils-merge/merge-shell.css" />
      <style>{`.plat-progress { display: none !important; }`}</style>
      <SilsRuntime html={data.html} scripts={data.scripts} inlineScripts={data.inlineScripts} />
      <SubscribeFooter />
    </div>
  );
}
