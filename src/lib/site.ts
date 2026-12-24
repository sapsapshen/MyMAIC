/**
 * 站点级常量只有一个来源：APP_URL 与支持邮箱。
 *
 * metadataBase、robots、sitemap、canonical 和法务页面都从这里取值，
 * 避免在多处硬编码公网地址或某个人的 QQ 邮箱。生产部署时只改环境变量。
 */

const FALLBACK_SITE_URL = 'http://localhost:8881';
const DEFAULT_SUPPORT_EMAIL = 'support@alphalio.cn';

export function getSiteUrl(): string {
  const configured = process.env.APP_URL?.trim();
  if (!configured) return FALLBACK_SITE_URL;

  try {
    return new URL(configured).origin;
  } catch {
    return FALLBACK_SITE_URL;
  }
}

export function getSitePath(path = '/'): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getSiteUrl()}${normalized}`;
}

/**
 * 对公联系邮箱。部署时设置 NEXT_PUBLIC_SUPPORT_EMAIL 即可换成企业邮箱；
 * 默认值只用一个可替换的品牌地址，不再把个人邮箱写进隐私政策与采购入口。
 */
export const SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || DEFAULT_SUPPORT_EMAIL;

/** Companion open-book site (SILS). Override via NEXT_PUBLIC_SILS_URL in production. */
export const SILS_SITE_URL =
  process.env.NEXT_PUBLIC_SILS_URL?.trim().replace(/\/+$/, '') || 'http://120.53.222.178:8899';

export function getSilsChapterUrl(chapterNumber: number): string {
  return `${SILS_SITE_URL}/#chapter-${chapterNumber}`;
}

export const PUBLIC_PAGES = [
  { path: '/', priority: 1, changeFrequency: 'weekly' as const },
  { path: '/guide', priority: 0.9, changeFrequency: 'monthly' as const },
  { path: '/practice', priority: 0.9, changeFrequency: 'monthly' as const },
  { path: '/demo', priority: 0.9, changeFrequency: 'monthly' as const },
  { path: '/explore', priority: 0.8, changeFrequency: 'monthly' as const },
  { path: '/mentor', priority: 0.8, changeFrequency: 'monthly' as const },
  { path: '/tutor', priority: 0.7, changeFrequency: 'monthly' as const },
  { path: '/pricing', priority: 0.9, changeFrequency: 'monthly' as const },
  { path: '/privacy', priority: 0.3, changeFrequency: 'yearly' as const },
  { path: '/terms', priority: 0.3, changeFrequency: 'yearly' as const },
];
