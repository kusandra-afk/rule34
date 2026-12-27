import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const FLASK_TARGET = 'http://127.0.0.1:3000';

export default defineConfig(({ mode }) => {
  const isWeb = mode === 'web';

  return {
    plugins: [react()],
    base: isWeb ? './' : '/',
    server: {
      host: '0.0.0.0',
      port: 5173,
      proxy: {
        '/api': FLASK_TARGET,
        '/proxy': FLASK_TARGET,
        '/safe_screen': FLASK_TARGET,
        '/api_key_login_ajax': FLASK_TARGET,
        '/logout': FLASK_TARGET,
      },
    },
    build: {
      outDir: isWeb ? 'dist-web' : 'dist',
      emptyOutDir: true,
      assetsDir: 'static/assets',
      rollupOptions: {
        input: {
          main: resolve(__dirname, 'index.html'),
          login: resolve(__dirname, 'login.html'),
        },
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/') || id.includes('/node_modules/scheduler/')) {
              return 'vendor-react';
            }
          },
        },
      },
    },
  };
});
