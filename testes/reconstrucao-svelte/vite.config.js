import { fileURLToPath } from 'node:url';
import { appendFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { iniciarAcessoRede } from './rede-local.mjs';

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

// O runtime Vanilla guarda nós e handlers globais durante toda a página.
// HMR do shell os troca sem executar novamente os imports já em cache.
function recarregarEditorHibrido() {
  const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
  const shell = fileURLToPath(new URL('./src/', import.meta.url));
  return {
    name: 'recarregar-editor-hibrido',
    enforce: 'pre',
    configureServer(server) {
      let rede = null;
      server.httpServer.once('listening', async () => {
        const portaEditor = server.httpServer.address().port;
        // Instâncias de testes em outras portas não disputam o acesso da LAN.
        if (portaEditor !== 5200) return;
        try {
          rede = await iniciarAcessoRede({ portaEditor,
            portaSinalizador: Number(process.env.SINALIZADOR_PORTA || 8766) });
        } catch (erro) {
          console.error(`Não foi possível iniciar acesso pela rede: ${erro.message}`);
        }
      });
      server.middlewares.use('/__artbook/colaboracao', (_pedido, resposta) => {
        resposta.setHeader('Content-Type', 'application/json');
        resposta.setHeader('Cache-Control', 'no-store');
        resposta.end(JSON.stringify(rede?.config || null));
      });
      server.httpServer.once('close', () => rede?.fechar());
      // Só metadados de inserção; permite investigar a aba real do usuário.
      server.ws.on('artbook:insercao', (registro) => {
        if (registro?.area !== 'insercao') return;
        appendFileSync('/tmp/artbook-insercao-5200.jsonl', JSON.stringify(registro) + '\n');
      });
    },
    handleHotUpdate({ file, server }) {
      if (!(file.startsWith(shell) || file.startsWith(frontend)) || !/\.(?:svelte|html|m?js)$/.test(file)) return;
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}

export default defineConfig({
  plugins: [recarregarEditorHibrido(), svelte()],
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
