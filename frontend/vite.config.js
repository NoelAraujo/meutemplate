import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { appendFileSync, cpSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { iniciarAcessoRede } from './rede-local.mjs';

// Backend local (backend/serve.py). Configurável para os testes E2E poderem
// subir uma instância isolada em outra porta (VITE_BACKEND_URL).
const backend = process.env.VITE_BACKEND_URL || 'http://127.0.0.1:8765';
// Os assets do editor real (fontes, worker/WASM do Bergamot, registry.json)
// moram em web/frontend, fora da raiz do Vite. Sem este allow, /@fs/* → 403.
const raizWeb = fileURLToPath(new URL('..', import.meta.url));

// ⭐ A fronteira aberto × nuvem, em uma linha (PLANO-OPEN-CORE.md §5.4).
//
// `@app/enterprise` é o único ponto do editor que sabe da existência de um lado
// fechado: os pontos de extensão da conta (a barra e os modais). Sem a variável
// de ambiente, o alias aponta para o stub VAZIO do repo público e o build é o
// self-host completo. O produto hospedado aponta `MEUTEMPLATE_ENTERPRISE_UI` para o
// `enterprise-ui` do repo privado — e o editor não é tocado.
//
// É um CAMINHO, não uma dependência: o `package.json` daqui não referencia o
// repo privado, e o lint `fronteira` continua passando.
//
// Caminho RELATIVO é resolvido a partir DESTE arquivo (`frontend/`), não do
// diretório de onde o `npm run dev` foi chamado — assim o valor não muda de
// significado conforme o terminal. Na árvore de hoje, o caminho é
// `../../enterprise/enterprise-ui/src` (a pasta única `meutemplate/` contém
// `app/` e `enterprise/` lado a lado).
const nuvem = process.env.MEUTEMPLATE_ENTERPRISE_UI
  ? fileURLToPath(new URL(process.env.MEUTEMPLATE_ENTERPRISE_UI, import.meta.url))
  : fileURLToPath(new URL('../packages/enterprise-stub/src', import.meta.url));

const proxyApi = {
  '/imagens': { target: backend, changeOrigin: true },
  '/projetos': { target: backend, changeOrigin: true },
  '/api': {
    target: backend,
    changeOrigin: true,
    secure: false
  }
};

// Os logos institucionais são arquivos do frontend (`frontend/imagens/instituicoes`),
// não imagens de projeto: no dev saem do disco, mesmo com o backend parado. No
// preview o proxy continua valendo, porque o `dist` não leva essa pasta.
const proxyDev = {
  ...proxyApi,
  '/imagens': {
    ...proxyApi['/imagens'],
    bypass: (pedido) => (pedido.url.startsWith('/imagens/instituicoes/') ? pedido.url : undefined),
  },
};

// O runtime Vanilla guarda nós e handlers globais durante toda a página.
// HMR do shell os troca sem executar novamente os imports já em cache.
function recarregarEditorHibrido() {
  const frontend = fileURLToPath(new URL('./', import.meta.url));
  const shell = fileURLToPath(new URL('./svelte/src/', import.meta.url));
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
      if (!(file.startsWith(shell) || file.startsWith(frontend)) || !/\.(?:svelte|html|[cm]?[jt]s)$/.test(file)) return;
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}

// Instalações anteriores podem ter centenas de MB gerados em public/busytex.
// Exclua-os antes da cópia, inclusive quando o build usa outro diretório de saída.
function recursosDoEditor() {
  let config;
  return {
    name: 'recursos-do-editor',
    apply: 'build',
    configResolved(resolvida) { config = resolvida; },
    writeBundle({ dir }) {
      const ignorar = new Set(['busytex', 'tex-suplementos']);
      if (config.mode === 'desktop') ignorar.add('tex-cache.js');
      const copiar = (base, nome) => cpSync(join(base, nome), join(dir, nome), {
        recursive: true, dereference: true,
      });
      for (const nome of readdirSync(config.publicDir)) {
        if (!ignorar.has(nome)) copiar(config.publicDir, nome);
      }
      copiar(config.root, 'imagens');
    },
  };
}

export default defineConfig({
  build: { copyPublicDir: false },
  plugins: [recarregarEditorHibrido(), svelte(), recursosDoEditor()],
  resolve: {
    alias: { '@app/enterprise': nuvem },
  },
  server: {
    port: 5200,
    host: '127.0.0.1',
    proxy: proxyDev,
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
