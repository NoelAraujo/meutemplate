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

- Dois serviços no Railway: **`meutemplate`** (web/API) e **`meutemplate-sinalizador`** (WebSocket) — renomeados; o projeto se chama `meutemplate`. O repo está **linkado ao sinalizador** — para subir o web, usar `railway up -s meutemplate`.
  - **Os domínios continuam os antigos** (`chimera-templates-production.up.railway.app` e `chimera-sinalizador-production.up.railway.app`): o rename de serviço NÃO recria o domínio gerado. A URL de sinalização do web aponta para o domínio antigo de propósito, e ele continua ativo.
  - O link do CLI é **chaveado pelo caminho absoluto** da pasta: depois de mover o repo, rode `railway link` de novo, ou os comandos que dependem do link (`volume`, `domain`, `deployment`) reclamam de "no service linked".
- **Prefixo das variáveis: `MEUTEMPLATE_*`.** O código lê `MEUTEMPLATE_<X>` com queda para o antigo `ARTBOOK_<X>` (`ambiente()` em `backend/serve.py`), então a troca no painel pode ser feita depois do deploy sem derrubar dados nem sinalização. As antigas: `ARTBOOK_DATA_DIR`, `ARTBOOK_SIGNALING_WS_URL`, `ARTBOOK_ICE_SERVERS`, `ARTBOOK_FRONTEND_DIR`. No serviço web as duas grafias coexistem hoje (`MEUTEMPLATE_*` e `ARTBOOK_*` com o mesmo valor) — remover as antigas quando o deploy novo estiver confirmado.
- Sinalização exige domínio público no sinalizador + `MEUTEMPLATE_SIGNALING_WS_URL` no serviço web (frontend lê via `/api/config` em runtime, sem rebuild).
- `MEUTEMPLATE_ICE_SERVERS` (JSON) configura STUN/TURN para WebRTC fora de LAN — ver `DEPLOY-RAILWAY.md`. `iceServers: []` só funciona em loopback/LAN.
- Não fazer `railway up` com árvore em estado inconsistente (migrações em andamento de outro agente): o upload é do working tree inteiro.

## Fronteira aberto × nuvem (open core)

- **Antes de começar a trabalhar:** a ordem do que fazer está em
  `docs/arquitetura/FILA-DE-TRABALHO.md` (o quê, onde, como provar, e onde tem
  armadilha). O `PLANO-OPEN-CORE.md` é a arquitetura e o *porquê*.

- Este repositório é o **lado aberto**. Contas, cobrança, cotas e execução de servidor moram no repo privado `meutemplate-enterprise` — o desenho está em `docs/arquitetura/PLANO-OPEN-CORE.md`.
- **Nunca** coloque aqui: tabela/rota/tela de usuário, sessão ou pagamento; nome de plano, preço ou gateway; ou decisão de permissão no cliente (`if (plano === 'pro')`). O código pergunta **capacidade** (`cloud.compilar`), e os nomes canônicos estão em `contracts/capabilities.json`.
- Verificação: `node scripts/verificar-fronteira.mjs`.
- `docs/privado/` **não faz parte do repositório público** (preços e desenho de contas). Não referencie nada de lá no código.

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
