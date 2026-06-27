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
        REMOTION_CHROME_PATH: '/home/shenmian/.cache/hyperframes/chrome/chrome-headless-shell/linux-149.0.7790.0/chrome-headless-shell-linux64/chrome-headless-shell',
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
