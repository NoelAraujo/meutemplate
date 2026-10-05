# Notas para agentes

## Armadilhas conhecidas (causaram bugs reais em produção)

### `bancada.js` ≠ `bancada.mts` — NÃO confundir nos imports

- `frontend/src/bancada.mts`: **lógica pura** (estado/normalização). Sem DOM, sem listeners, sem efeitos colaterais.
- `frontend/src/bancada.js`: **wiring do DOM** — importa o `.mts` e é quem registra os listeners de clique (recolher/abrir os dois painéis, tema, modo revista, trilho) e o arrasto que redimensiona o painel esquerdo (`#divisor-painel-esq`, preso em 25% da bancada por `redimensionarPainelEsq`).
- `frontend/svelte/src/motor/editorCompleto.ts` (boot do editor, ~linha 68) **tem que importar `bancada.js`**, não `bancada.mts`. Com `.mts` o build passa, nenhum erro aparece no console, e todos os botões da bancada morrem silenciosamente — bug confirmado em produção duas vezes.
- **Regra geral para a migração TS**: ao renomear `X.mjs`→`X.mts` (módulo puro), nunca reescreva imports que apontam para `X.js` (módulo de wiring) — são arquivos diferentes com papéis diferentes. Antes de trocar um specifier, cheque se o módulo-alvo tem efeito colateral (listeners, `document.`, `localStorage`).

### Editor × disco

Arquivos que um agente edita fora do IDE podem ser sobrescritos por buffers antigos abertos no editor, revertendo a mudança em silêncio. Já aconteceu com `app.ts`, `pretextuais-ita-folhas.mts` e `editorCompleto.ts`. Se um diff inexplicado aparecer num arquivo recém-editado, suspeitar de buffer antigo salvo por cima.

## Railway

- Dois serviços: `chimera-templates` (web/API) e `chimera-sinalizador` (WebSocket). O repo está **linkado ao sinalizador** — para subir o web, usar `railway up -s chimera-templates`.
- Sinalização exige domínio público no sinalizador + `ARTBOOK_SIGNALING_WS_URL` no serviço web (frontend lê via `/api/config` em runtime, sem rebuild).
- `ARTBOOK_ICE_SERVERS` (JSON) configura STUN/TURN para WebRTC fora de LAN — ver `DEPLOY-RAILWAY.md`. `iceServers: []` só funciona em loopback/LAN.
- Não fazer `railway up` com árvore em estado inconsistente (migrações em andamento de outro agente): o upload é do working tree inteiro.

## Voz / colaboração

- Eco em teste com dois aparelhos **na mesma sala** é físico (o microfone remoto ouve a voz real pelo ar) — não é bug; resolver com fone ou distância.
- `testes/voz/testar.py` (Playwright + `/usr/bin/chromium-browser`) testa o laboratório de voz; testes E2E da `SalaDeVoz` rodam com sinalizador local em `127.0.0.1:8766` (`node backend/realtime/cola/sinalizador.mjs`).

## Verificação

- Build do frontend: `cd frontend && npm run build` (Vite resolve `.ts`/`.mts`).
- Testes Node: `node frontend/src/**/*.test.mjs` — baseline conhecido: 4 falhas em `paginar*` + 3 em `traducao-resumo` (preexistentes no `.mjs` original).
- `testes/` é local (está no `.gitignore`): os três comandos abaixo só funcionam
  na máquina que já tem a pasta.
- Sincronização offline (CP5 do `docs/arquitetura/PLANO-CRDT-HISTORICO-VERSOES.md`): `node testes/cola/sincronizacao-offline.test.mjs` — prova o merge CRDT no Node (Y.Doc real, transporte simulado; WebRTC não roda no Node).
- Versões nomeadas (CP1+CP2) e pacotes `.artbook` (CP5.6): `node testes/cola/historico.test.mjs` e `node testes/cola/pacote.test.mjs` — serviço puro com armazenamento injetado (armazém em memória; o adaptador IndexedDB de `historico.mts` NÃO é coberto aqui, precisa de teste de navegador).
- Apresentação animada da solução (não é teste): abrir `testes/apresentacao-sincronizacao/index.html` no navegador — 11 cenas autocontidas, sem build e sem CDN.
