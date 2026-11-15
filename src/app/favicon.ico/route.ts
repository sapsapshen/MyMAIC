/**
 * `/favicon.ico` 只是老浏览器的兼容入口，真正的图标由 App Router 的
 * `src/app/icon.png` 提供。
 *
 * 不能用 `new URL('/icon.png', request.url)`：Next 运行在反向代理后面时，
 * request.url 可能是内部地址（线上曾出现 308 → http://localhost:8881/icon.png，
 * 既加载不出图标，也把开发端口暴露给公网）。这里返回相对 Location，
 * 由浏览器按当前站点解析，天然跟随域名与协议。
 */
export function GET() {
  return new Response(null, {
    status: 308,
    headers: {
      Location: '/icon.png',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
