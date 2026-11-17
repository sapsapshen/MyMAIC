module.exports = {
  apps: [
    {
      name: 'mymaic',
      script: 'npm',
      args: 'start',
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
