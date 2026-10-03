# Checkpoints do Plano Svelte — Artbook Editor

Legenda:
- ✅ Concluído
- 🟡 Em andamento
- ⬜ Pendente
- 🚫 Fora de escopo da Fase 0

## Etapa A — Reproducibilidade do experimento
- [x] `package.json` com dependências próprias (`svelte`, `vite`, `vite-plugin-svelte`)
- [x] `node_modules` real instalado (sem link para `benchmark-svelte`)
- [x] `package-lock.json` gerado
- [x] Build limpo executando (`npm run build`)
- [x] Suíte isolada rodando (`python3 testes-isolados.py`)

## Etapa B — Fortalecer testes da interface
- [x] Esperas por estado/DOM (`wait_for_selector`) em vez de sleeps fixos
- [x] Captura de erros de console e screenshot em falha
- [x] Correção do número de cenários (7 em vez de 5)
- [x] Teste de reordenação programática validando IDs reais no DOM
- [x] Teste de arrasto real com `mouse.move/down/up` na árvore
- [ ] Repetição de ciclos para detectar divergência Sortable/Svelte (pendente)
- [ ] Casos de erro/cancelamento no checkout (pendente)

## Etapa C — Benchmark Svelte vs Vanilla
- [x] Correção dos métodos reativos no `ListaSvelte`
- [x] Espera explícita de próximo frame após mutações
- [x] `unmount` awaitado
- [x] Versões reais de Node/npm/Svelte/Vite/Chrome registradas
- [x] Verificação de DOM pós-operação aprovada em ambos os ramos
- [x] Relatório atualizado com análise corrigida

## Etapa D — Integrar folha/paginação Vanilla real ✅
- [x] `src/motor/adapterVanilla.js` importa `state.js`, `paginar.js` e `blocks/registry.js`
- [x] Adaptador inicializa `state.carregarDocumento({ blocks })` e chama `paginar()`
- [x] `EditorCompleto.svelte` compõe Barra + Painel + `EditorFolhaReal` (motor real como folha principal)
- [x] `EditorFolhaReal.svelte` monta o motor dentro de contêiner Svelte
- [x] CSS reais carregados: `artbook.css` + `academico.css` + `tg-ita.css` (folha) e tema Svelte da casca
- [x] `data-perfil-documento` + `data-composicao` fixados pelo catálogo real (`perfis/documento.mjs`)
- [x] Estrutura `.area > .lupa > .paginas` com zoom de encaixe na largura (`--zoom`)
- [x] Paleta mostra "Páginas pré-textuais · TG ITA" quando o perfil é tg-ita
- [x] `docStore` delega adicionar/remover/reordenar/editar ao motor; adapter emite `change`
- [x] Inspetor edita `state.doc` via `docStore.atualizarBloco` → `updateDados`/`setColuna`
- [x] Seleção na folha real sincroniza com `docStore` (`aoSelecionar` do `editar.js`)
- [x] Edição real via `editar.js` ligada ao contêiner
- [x] Undo/Redo real (Ctrl+Z / Ctrl+Y) via `state.undo`/`state.redo`
- [x] Renderização visual fiel usando `artbook.css` real e HTML do `fatias`
- [x] Fontes MathLive copiadas para `public/assets/vendor/mathlive/fonts`
- [x] Stress test: 549+ blocos paginados em 20 páginas
- [x] `EditorFolhaHibrido.svelte` (folha simplificada) removido
- [x] Suíte isolada adaptada aos seletores reais (`.papel`, `.fluxo > [data-id]`): 11/11

## Etapa E — Persistência e exportação reais ✅
- [x] Estrutura de serviço criada com métodos `listar/criar/carregar/salvar/excluir/renomear`
- [x] Proxy Vite `/api` → backend configurável (`VITE_BACKEND_URL`, dev + preview)
- [x] `config.js` distingue dev/prod e flag `USE_MOCK_BACKEND`; `API_BASE_URL` relativo por padrão
- [x] `projetoService` no contrato real: `{projetos}` na listagem, `?nome=` + corpo NDJSON no criar,
      NDJSON + `ETag` no carregar, `If-Match` no salvar (409 → `conflito`)
- [x] `motorReal.js` singleton + `carregarNDJSON`/`serializarNDJSON`/`blocosParaUI`/`desmontar` no adapter
- [x] `docStore.carregarProjeto` abre NDJSON real no motor e projeta blocos para a UI
- [x] `docStore.salvar` serializa `state.doc` → PUT NDJSON com `If-Match`
- [x] `exportService.js`: `.tex`/`.bib` via `frontend/src/exportar.js` real; `.zip` via `POST /api/exportar`
- [x] Menu Arquivo: .zip/.tex/.bib ligados ao exportService (mock → aviso)
- [x] `testes-backend-real.py`: 10/10 cenários — proxy, listar, criar, carregar,
      salvar via store, reabrir idêntico, renomear, exportar, conflito 409, excluir

## Etapa F — Colaboração e VOIP reais 🚫
Descartada pelo usuário: o VOIP não funciona nem no frontend Vanilla atual —
é funcionalidade futura, fora do escopo da paridade.
- [ ] Integração com `frontend/src/cola/` e `backend/realtime/cola/` (fora de escopo)
- [ ] Dois contextos/navegadores anônimos validados (fora de escopo)
- [ ] Medição de latência de áudio (fora de escopo)

## Etapa G — Conta/checkout e decisão de migração 🚫
Conta e checkout descartados pelo usuário: são funcionalidades futuras, não
existem no frontend Vanilla atual. A decisão de migração continua válida
(casca Svelte + motor Vanilla), documentada abaixo.
- [x] Checkpoints atualizados (este arquivo)
- [x] Relatório de testes atualizado
- [x] Decisão de migração baseada em evidências: híbrido aprovado (D + E)

## O que já funciona
- Interface Svelte completa com barra, painel, inspetor e folha real (`artbook.css`/`tg-ita.css`)
- Folha principal é o motor Vanilla real (`state.js` + `paginar.js` + `editar.js`), não um renderer paralelo
- Perfil Artbook ↔ TG ITA alterna `data-perfil-documento` e os estilos reais
- Seleção de bloco sem pular aba + edição refletindo na folha
- Reordenação programática e arrasto real com mouse na árvore
- Inserção dinâmica de blocos (motor real + projeção para a árvore)
- VOIP simulado sem login
- Login sob demanda + checkout Pro com retomada automática
- Arquitetura de serviços isolada (API client, auth, projetos, pagamento)
- Persistência real com backend (`USE_MOCK_BACKEND=false`): CRUD + exportação .tex/.bib/.zip

## Decisão: continuar? (ver RELATORIO seção 1.1)
- O plano é **híbrido** (casca Svelte + folha Vanilla) e o protótipo **comprovou o conceito**.
- **Etapa D concluída**: motor real (`state.js` + `paginar.js` + `editar.js`) roda dentro de contêiner Svelte, com edição real, undo/redo, renderização fiel e stress de 549 blocos/19 páginas.
- Benchmark corrigido: Vanilla ~50% mais rápido e ~50% menos heap em 1.000 blocos → Svelte **não** substitui o motor.
- **Decisão final: continuar**. A arquitetura híbrida é viável e vantajosa.

## Estado do roadmap
- A, B, C, D, E: ✅ concluídas.
- F (colaboração/VOIP) e G (conta/checkout): 🚫 descartadas — funcionalidades
  futuras que não existem nem no frontend Vanilla atual.
- O protótipo está **par a par** com o editor atual no que existe hoje:
  casca Svelte + motor Vanilla real + persistência/exportação reais.

## Débitos técnicos conhecidos
- Code-splitting mais fino do chunk do motor real (~900 KB).
- `docStore.blocos` é projeção do doc real (`state.doc` continua a fonte de verdade);
  operações Svelte delegam ao adapter e ressincronizam via `change`/re-leitura.
- A paridade testa o caminho felizes; edição no inspetor por gesto de UI ainda
  não tem cenário próprio.

## Pente fino de clean code no protótipo Svelte ✅

Revisão do diretório `src/` segundo `docs/guias/CLEAN_CODE_GUIDE.md`.

- **Código morto removido:** `BarraSuperior.svelte`, `PainelLateral.svelte`,
  `MenuVoz.svelte` e `EditorFolhaReal.svelte` não eram importados por nada — a
  montagem é híbrida (`EditorCompleto.svelte` injeta o `frontend/index.html`
  real). Saíram junto `acoes/sortable.js`, `vendor/sortable.esm.js`,
  `services/vozService.js`, `estilos/artbook-tema.css` (o tema real vem de
  `frontend/css/ui.css` + `artbook.css`) e a simulação de sala do `docStore`.
- **Magic strings → constantes:** etapas do checkout, plano/status do usuário,
  mensagens de erro e todas as latências mock foram para `constants.js`
  (`ETAPA_CHECKOUT`, `USUARIO`, `MENSAGEM`, `LATENCIA`, `MESES_ASSINATURA`).
- **Duplicação:** `Modal.svelte` + `estilos/modal.css` passaram a ser o único
  dono do chrome dos quatro modais; `simularLatencia` virou módulo próprio;
  `erroDaResposta` ficou só no `apiClient`; login/cadastro compartilham
  `#autenticar`; `moverItem` substituiu o splice repetido da store.
- **Funções longas/quebradas:** `desenharFolhasNoContainer` virou
  `folhaPretextual`/`folhaPrancha`/`folhaComum`/`reservarAlturasDaBancada`;
  `montarAbasEditor` virou cinco funções com nome.
- **Bugs latentes corrigidos:** `docStore.paleta()` referenciava `PALETA_BLOCOS`
  sem importar; `ModalProjetos.excluirProjeto` chamava `e.stopPropagation()` num
  evento inexistente; `config.lerEnv` lia `dataset.configName` fixo;
  `limpar_projetos_e2e` apagava qualquer projeto `e2e-*` (agora só `e2e-svelte*`).

**Verificação:** `npm run build`, `python3 testes-isolados.py` (reescrito para a
montagem híbrida, 8/8), `python3 testes-paridade.py` (101 IDs + abas, edição,
foco, scroll e pré-textuais), `testes-exemplo-tg-ita.py` e `testes-insercao.py`.

## Como executar
```bash
cd testes/reconstrucao-svelte
npm install          # primeira vez
./testar.sh test     # suíte isolada (mocks)
./testar.sh real     # E2E contra backend real (sobe backend/serve.py sozinho)
```

Para usar o backend real em desenvolvimento (rode `python3 backend/serve.py` antes):
```bash
cd testes/reconstrucao-svelte
VITE_USE_MOCK_BACKEND=false npm run dev
```
