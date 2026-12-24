import type { NextConfig } from 'next';

function getAllowedDevOrigins() {
	const defaults = ['localhost', '127.0.0.1'];
	const appUrl = process.env.APP_URL?.trim();

	if (!appUrl) {
		return defaults;
	}

	try {
		const hostname = new URL(appUrl).hostname;
		return hostname && !defaults.includes(hostname)
			? [...defaults, hostname]
			: defaults;
	} catch {
		return defaults;
	}
}

/**
 * 安全响应头在生产环境一次性下发，避免每个路由各写一份、漏掉新页面。
 *
 * CSP 说明：Next.js 的 App Router 会下发内联引导脚本与内联样式，因此
 * script/style 仍需 'unsafe-inline'；这里重点锁住 object-src、base-uri、
 * frame-ancestors 与 form-action，给点击劫持、基址劫持和插件注入兜底。
 * dev 模式额外允许 'unsafe-eval'（React Refresh 需要），生产构建不需要。
 */
function getSecurityHeaders(): Array<{ key: string; value: string }> {
	const scriptSrc = process.env.NODE_ENV === 'production'
		? "'self' 'unsafe-inline'"
		: "'self' 'unsafe-inline' 'unsafe-eval'";
	const appUrl = process.env.APP_URL?.trim() ?? '';
	const upgradeInsecureRequests = appUrl.startsWith('https://') ? '; upgrade-insecure-requests' : '';

	return [
		{ key: 'X-Content-Type-Options', value: 'nosniff' },
		{ key: 'X-Frame-Options', value: 'SAMEORIGIN' },
		{ key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
		{
			key: 'Permissions-Policy',
			value: 'camera=(), microphone=(self), geolocation=(), payment=(self), usb=()',
		},
		{ key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
		// HSTS is ignored by browsers on plain HTTP, so it is safe to send on both
		// schemes; six months without includeSubDomains keeps the blast radius small
		// until every sibling hostname is known to be HTTPS-only.
		{ key: 'Strict-Transport-Security', value: 'max-age=15552000' },
		{
			key: 'Content-Security-Policy',
			value: [
				"default-src 'self'",
				"base-uri 'self'",
				"object-src 'none'",
				"frame-ancestors 'self'",
				"form-action 'self'",
				`script-src ${scriptSrc}`,
				"style-src 'self' 'unsafe-inline'",
				"img-src 'self' data: blob: https:",
				"font-src 'self' data:",
				"media-src 'self' blob: https:",
				"connect-src 'self' https: wss:",
				"worker-src 'self' blob:",
				"frame-src 'self' https:",
				"manifest-src 'self'",
			].join('; ') + upgradeInsecureRequests,
		},
	];
}

const nextConfig: NextConfig = {
	// Dockerfile 复制的是 .next/standalone；没有这一项时容器镜像构建会在
	// COPY --from=builder /app/.next/standalone 处失败。
	output: 'standalone',
	devIndicators: false,
	allowedDevOrigins: getAllowedDevOrigins(),
	// 不向公网宣告框架版本。
	poweredByHeader: false,
	typescript: {
		ignoreBuildErrors: false,
	},
	// Remotion packages use dynamic requires and platform-specific binaries
	// that Turbopack cannot resolve. Mark them as external so they are loaded
	// at runtime from node_modules instead of being bundled.
	serverExternalPackages: ['@remotion/bundler', '@remotion/renderer'],
	images: {
		// Optimized variants of the marketing stills change rarely; keep them
		// on disk instead of re-encoding on every cold cache.
		minimumCacheTTL: 60 * 60 * 24 * 7,
	},
	async headers() {
		return [
			{
				// 安全头覆盖 HTML、API 与静态资源；CORS 需要按请求 Origin 判断，
				// 放在 src/proxy.ts 里做白名单，而不是在这里回显一个固定值。
				source: '/:path*',
				headers: getSecurityHeaders(),
			},
			{
				// /learn hosts the SILS reader (Pyodide WASM + inline bridge script),
				// so its CSP must allow 'wasm-unsafe-eval' alongside 'unsafe-inline'.
				source: '/learn/:path*',
				headers: [
					{
						key: 'Content-Security-Policy',
						value: [
							"default-src 'self'",
							"script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
							"style-src 'self' 'unsafe-inline'",
							"img-src 'self' data: blob: https:",
							"font-src 'self' data:",
							"media-src 'self' blob: https:",
							"connect-src 'self' https: wss:",
							"worker-src 'self' blob:",
							"child-src 'self' blob:",
							"frame-src 'self' https:",
							"frame-ancestors 'self'",
							"form-action 'self'",
							"base-uri 'self'",
							"object-src 'none'",
						].join('; '),
					},
				],
			},
			{
				source: '/images/:path*',
				headers: [
					{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' },
				],
			},
		];
	},
};

export default nextConfig;
