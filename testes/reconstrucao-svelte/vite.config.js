import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Backend local (backend/serve.py). Configurável para os testes E2E poderem
// subir uma instância isolada em outra porta (VITE_BACKEND_URL).
const backend = process.env.VITE_BACKEND_URL || 'http://127.0.0.1:8765';
// Os assets do editor real (fontes, worker/WASM do Bergamot, registry.json)
// moram em web/frontend, fora da raiz do Vite. Sem este allow, /@fs/* → 403.
const raizWeb = fileURLToPath(new URL('../..', import.meta.url));
const proxyApi = {
  '/imagens': { target: backend, changeOrigin: true },
  '/projetos': { target: backend, changeOrigin: true },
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
    proxy: proxyApi,
    fs: { allow: [raizWeb] }
  },
  // O preview também precisa do proxy: é o build de produção que os testes
  // E2E usam contra o backend real.
  preview: {
    port: 5210,
    host: '127.0.0.1',
    proxy: proxyApi
  }
});
