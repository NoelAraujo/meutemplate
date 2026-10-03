import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Backend local (backend/serve.py). Configurável para os testes E2E poderem
// subir uma instância isolada em outra porta (VITE_BACKEND_URL).
const backend = process.env.VITE_BACKEND_URL || 'http://127.0.0.1:8765';
const proxyApi = {
  '/api': {
    target: backend,
    changeOrigin: true,
    secure: false
  }
};

export default defineConfig({
  plugins: [svelte()],
  server: {
    port: 5200,
    host: '127.0.0.1',
    proxy: proxyApi
  },
  // O preview também precisa do proxy: é o build de produção que os testes
  // E2E usam contra o backend real.
  preview: {
    port: 5210,
    host: '127.0.0.1',
    proxy: proxyApi
  }
});
