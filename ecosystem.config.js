module.exports = {
  apps: [
    {
      name: 'delivery-partner-portal',
      script: './backend/server.js',
      instances: 'max', // Leverage all available CPU cores
      exec_mode: 'cluster', // Enables clustering
      watch: false,
      env: {
        NODE_ENV: 'development',
      },
      env_production: {
        NODE_ENV: 'production',
      },
      max_memory_restart: '1G',
      error_file: './logs/err.log',
      out_file: './logs/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
};
