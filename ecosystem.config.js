module.exports = {
  apps: [
    {
      name: 'mymaic',
      script: 'npm',
      // 只绑定回环地址：公网入口统一交给 nginx 的 80/443。
      // 审计时 8881 可被公网直连，等于绕过了证书、限流与统一日志。
      args: 'start -- -H 127.0.0.1',
      cwd: '/data/mymaic',
      env: {
        NODE_ENV: 'production',
        // Remotion Chrome configuration
        // Remotion-bundled Chrome (must match .env.production; PM2 injects this with priority)
        REMOTION_CHROME_PATH: '/data/mymaic/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell',
        PUPPETEER_SKIP_DOWNLOAD: 'true',
      },
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      autorestart: true,
      max_memory_restart: '2G',
      merge_logs: true,
      time: true,
    },
  ],
};
