import type { MetadataRoute } from 'next';
import { getSitePath, getSiteUrl } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/auth',
          '/dashboard',
          '/settings',
          '/classroom',
          '/generation-preview',
          '/pptx-preview',
        ],
      },
    ],
    sitemap: getSitePath('/sitemap.xml'),
    // Host 指令要的是主机名，不是带路径的 URL。
    host: new URL(getSiteUrl()).host,
  };
}
