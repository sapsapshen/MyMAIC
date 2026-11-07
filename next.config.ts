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

const nextConfig: NextConfig = {
	devIndicators: false,
	allowedDevOrigins: getAllowedDevOrigins(),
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
	// CORS 配置 - 仅允许显式配置的域名跨域访问
	async headers() {
		const allowedOrigin = process.env.APP_URL?.replace(/\/$/, '') || 'http://localhost:3000';
		return [
			{
				source: '/images/:path*',
				headers: [
					{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' },
				],
			},
			{
				source: '/api/:path*',
				headers: [
					{ key: 'Access-Control-Allow-Credentials', value: 'true' },
					{ key: 'Access-Control-Allow-Origin', value: allowedOrigin },
					{ key: 'Access-Control-Allow-Methods', value: 'GET,DELETE,PATCH,POST,PUT' },
					{ key: 'Access-Control-Allow-Headers', value: 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization' },
				],
			},
		];
	},
};

export default nextConfig;
