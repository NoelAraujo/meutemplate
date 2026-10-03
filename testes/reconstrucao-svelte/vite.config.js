import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  server: {
    port: 5200,
    host: '127.0.0.1',
    proxy: {
      // Encaminha chamadas de API para o backend local (servidor/serve.py).
      '/api': {
        target: 'http://127.0.0.1:8765',
        changeOrigin: true,
        secure: false
      }
    }
  }
});
