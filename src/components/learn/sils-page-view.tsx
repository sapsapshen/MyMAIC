import { SubscribeFooter } from '@/components/subscribe-footer';
import { SilsEmbed } from './sils-embed';

export function SilsPageView({ pagePath }: { pagePath: string }) {
  return (
    <div className="sils-page-view" style={{ background: '#f4f7f2' }}>
      {/* Suppress classroom step rail on reading pages; keep native header and footer untouched. */}
      <style>{`.plat-progress { display: none !important; }`}</style>
      <SilsEmbed pagePath={pagePath} />
      <SubscribeFooter />
    </div>
  );
}
