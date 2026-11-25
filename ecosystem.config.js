module.exports = {
  apps: [
    {
      name: 'mymaic',
      // next.config.ts 是 output: 'standalone'，`next start` 会明确告警它无法服务该产物。
      // 直接跑 standalone server.js。注意构建后必须把 .next/static 与 public/ 拷进
      // .next/standalone/（Next 默认不带），否则 HTML 正常而所有 CSS/JS/图片 404。
      script: '.next/standalone/server.js',
      // 只绑定回环地址：公网入口统一交给 nginx 的 80/443。
      // 审计时 8881 可被公网直连，等于绕过了证书、限流与统一日志。
      // standalone 用 HOSTNAME/PORT 环境变量控制绑定，等价于 next start 的 -H/-p。
      cwd: '/data/mymaic',
      env: {
        NODE_ENV: 'production',
        HOSTNAME: '127.0.0.1',
        PORT: '8881',
        // Remotion Chrome configuration
        // Remotion-bundled Chrome (must match .env.production; PM2 injects this with priority)
        REMOTION_CHROME_PATH: '/data/mymaic/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell',
        PUPPETEER_SKIP_DOWNLOAD: 'true',
        REMOTION_CONCURRENCY: '2',
        // 运行期数据目录：显式指到 .runtime/data，别让 pm2 悄悄退回 cwd/data。
        // 与 data/ 退出 git 索引配套（K：仓库不再携带 data/，缺目录时 store 会自行 mkdir）。
        MYMAIC_DATA_DIR: '/data/mymaic/.runtime/data',
      },
      // cwd 必须保持 /data/mymaic：应用用 process.cwd() 解析 data/ 与 .tmp/ 上传目录，
      // 指到 standalone 目录会让 JSON 存储静默分裂成 .next/standalone/data/。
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
