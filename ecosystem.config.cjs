module.exports = {
  apps: [
    {
      name: 'tao-swap-web',
      cwd: '/root/tao-swap/web',
      script: 'node_modules/vite/bin/vite.js',
      args: 'preview --host 0.0.0.0 --port 28888 --strictPort',
      env: { NODE_ENV: 'production' },
      autorestart: true,
      max_restarts: 10,
      time: true,
    },
  ],
};
