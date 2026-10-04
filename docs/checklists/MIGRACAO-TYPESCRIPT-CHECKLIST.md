# Checklist — Migração gradual do frontend para TypeScript

## Objetivo

Migrar o código de produção do frontend por módulos, preservando comportamento e
mantendo JavaScript e TypeScript em coexistência durante a transição. A migração
deve produzir tipos úteis, sem silenciar erros em massa com `any` ou
`@ts-expect-error`. Não é necessário converter todos os arquivos para obter os
benefícios do TS.

Há módulos muito grandes, difíceis de compreender, testar e manter. Por isso,
este trabalho também busca aplicar Clean Code: separar responsabilidades,
esclarecer dependências e diminuir o custo de alterar cada área. Renomear `.js`
para `.ts`, sem melhorar limites e contratos quando necessário, não conclui esse
objetivo.

## Estado atual

- [x] Adicionar `frontend/tsconfig.json` com `strict: true` e `noEmit: true`.
- [x] Adicionar `npm run typecheck`.
- [x] Converter a camada de módulos Svelte para `.ts`/`.svelte.ts`.
- [x] Converter o piloto de módulos puros em `frontend/src`: `esc.ts`,
  `zoom.mts`, `bancada.mts`, `ui/grupos.ts` e `math/figuras-opcoes.mts`.
- [x] Configurar ESLint para analisar `.ts`, `.mts` e os stores
  `.svelte.ts`; `npm run lint` passa.
- [x] Registrar baseline inicial: typecheck, lint, build e testes atuais passam.
  Repetir essa verificação antes/depois de cada lote futuro.
- [x] Converter `formatar.js` para `formatar.ts` com
  tipos para formatos inline e elementos/eventos DOM.
- [x] Converter `cola/estrutura.js` para `cola/estrutura.ts`, tipando documento e
  blocos publicados; documentar os parâmetros posicionais de `inserirBloco`.
- [x] Converter `cola/doc.js` e `cola/dados.js` para TS, definir tipos para
  documentos/blocos Yjs e declarar a superfície usada do bundle vendorizado.
- [x] Extrair o controle de zoom de `app.js` para `ui/zoom.ts`, mantendo cálculos
  em `zoom.mts` e preservando persistência, controles, ARIA, redimensionamento,
  revista e evento `artbook:zoom`.
- [x] Extrair prévia e metadados de imagem de `ui/inspetor.js` para
  `ui/inspetor-imagem.ts`, com dependências explícitas e testes para URL segura,
  fallbacks e respostas assíncronas obsoletas.
- [x] Migrar `bibtex.mjs` para `bibtex.mts` e atualizar consumidores/testes.
- [x] Migrar a compressão de figuras para `cola/compressao-figura.ts`, com tipos
  explícitos e testes de sucesso, falha do codec e arquivo inválido.
- [x] Migrar o helper de listas pré-textuais ITA para
  `perfis/pretextuais-ita-listas.mts`.
- [x] Migrar `constants.js` para `constants.ts`, preservar os valores em runtime
  e exportar o tipo `TipoBloco`; atualizar imports para a extensão TS usada pelo
  Node nos testes diretos.
- [x] Migrar o catálogo de cursos da UNIP para `perfis/cursos-unip.mts` e
  atualizar os dois consumidores, mantendo a lista ordenada e imutável.
- [x] Migrar orientação do orientador, espaçamentos acadêmicos e composição de
  figuras para `orientacao-ita.mts`, `espacos-academico.mts` e
  `figura-composta-ita.mts`, com imports atualizados e contratos explícitos.
- [x] Migrar o modelo puro de tabela, as estatísticas do inspetor e a integração
  local Bergamot para `blocks/tabela.mts`, `ui/inspetor-stats.mts` e
  `perfis/traducao-bergamot.mts`; atualizar consumidores e manter o vendor
  Bergamot fora da migração.
- [x] Migrar o diagnóstico local para `diagnostico.mts`, tipar o evento/API
  exposta em `Window`, validar registros lidos do storage e cobrir storage
  ausente, inválido e o limite de 500 entradas.
- [x] Migrar `ui/figura-controles.mjs` para `.mts`, tipar estado de carga,
  opções, eventos e callbacks, e atualizar os imports em matemática, inspetor
  e teste.
- [x] Migrar `ui/painel-tabs.mjs` para `.mts`, mantendo auto-montagem e
  tipando estado das abas, storage e integração DOM; atualizar HTML de entrada.
- [x] Migrar `ui/navegador-paginas.mjs` para `.mts`, tipar o estado e a API do
  widget, e atualizar os scripts de entrada Vanilla e Svelte.
- [x] Migrar `ui/menus-barra.mjs` para `.mts`, tipar os elementos, eventos e
  sincronização dos menus e atualizar os scripts de entrada.
- [x] Migrar `ui/tooltip-campos.mjs` para `.mts`, tipando os eventos e o estado
  do tooltip e atualizando os scripts de entrada Vanilla e Svelte.
- [x] Migrar `ui/comodidades-campos.mjs` para `.mts`, tipando controles de
  curso/área e atualizando as entradas Vanilla e Svelte.
- [x] Migrar `ui/paginas-dos-blocos.mjs` e `ui/referencia-controles.mjs` para
  `.mts`, tipando a página do paginador e o formulário de referências; somar um
  teste focado para `referencia-controles` e atualizar os imports consumidores.
- [x] Migrar `ui/palette.js` e `ui/midia.js` para `.ts`, tipando as dependências
  injetadas pelo app (registry, estado, `renderizar`, `guardarImagem`) e o
  contrato de colagem/solta de imagem; imports atualizados em `app.js` e no
  teste.
- [x] Migrar `perfis/ativacao.mjs` para `.mts`, tipando o contrato do ativador
  de perfis e o resultado da ativação; imports atualizados em `app.js` e no
  teste.
- [x] Migrar `perfis/traducao-resumo.mjs` para `.mts`, tipando os campos crus
  do resumo/abstract e o resultado da geração do abstract; imports atualizados
  em `ui/inspetor.js` e no teste, mantendo as 3 falhas do baseline.
- [x] Migrar `perfis/documento.mjs` para `.mts`, tipando perfil/catálogo/seleção
  e reaproveitando esses tipos em `perfis/ativacao.mts`; imports atualizados nos
  sete consumidores.
- [x] Migrar `ui/figura-export.mjs` para `.mts`, tipando o bloco Equação com
  figura e o quadro vivo do Plotly; alargar `imagemDoQuadro` em
  `math/figuras.ts` para receber `largura`/`altura`.
- [x] Migrar `blocks/registry.js` para `.ts` (montagem do catálogo de blocos),
  anotando `paletaPorCategoria` e atualizando os consumidores — inclusive os
  imports dinâmicos dos testes e do `ui/painel-tabs.mts`.
- [x] Passar typecheck, lint, build e suíte do navegador (8 cenários) após o lote;
  120 testes unitários próximos também passaram.
- [x] Verificar manualmente no Chromium os modos Largura, Página inteira e Livre.
- [ ] Repetir E2E de upload e metadados de imagem no harness atual; a tentativa
  desta sessão excedeu o timeout durante o upload.
- [x] Automatizar testes de integração da chamada de voz entre pares em
  `testes/reconstrucao-svelte/testes-voz-real.py`: três participantes trocaram
  RTP nos dois sentidos sem STUN/TURN; mute, saída/reentrada, permissão negada
  e falha do sinalizador também passaram.

### Escopo ativo reservado para agentes

- [x] **[CONCLUÍDO — M2]** `src/test-dom.mjs` migrado para `.mts`, com tipos para
  medidas CSS, altura/HTML, elemento DOM simulado e instalação dos globais.
  Imports atualizados nos sete testes consumidores. Typecheck isolado do helper,
  ESLint focado, 88 testes Node relacionados e 8 cenários Chromium passaram.
  O typecheck global está acompanhando migrações paralelas e apontava erros em
  `ui/inspetor.ts`, fora deste lote — zerados no A1.

- [x] **[CONCLUÍDO — U2c]** `frontend/src/editar.js` migrado para `.ts`, com
  tipos para conversões DOM↔marcação, caret, listeners e callbacks. Mantido
  `editar.js` como shim de compatibilidade enquanto os consumidores migravam
  (**removido no A1**).
  Typecheck filtrado sem erros em `editar.ts` e `inline.test.mjs` passou (9/9).
- [x] **[CONCLUÍDO — A1]** `frontend/src/app.js` migrado para `app.ts` (a
  orquestração do editor: boot, render/paginação, inspetor, paleta, listas,
  colaboração/WebRTC, zoom, exportação e mídia). Base: a transcrição estrita já
  existente em `teste/conversao-typescript/transcricao/frontend/src/app.ts`
  (0 erros em `strict`), reconciliada com as APIs REAIS dos módulos de produção
  (nomes de tipo diferentes, `paginar.ts` sem os contratos, `sala.ts` com
  interfaces próprias de awareness/persistência, vendor `cola` sem o namespace
  `Y`). Foram corrigidas duas divergências semânticas da transcrição (que era de
  uma versão anterior do `app.js`):
  1. **zoom** — a transcrição reimplementava a conta inline; o `app.js` de
     produção delega a `criarControleDeZoom` de `ui/zoom.ts`. Restaurado.
  2. **`renderizar`** — a transcrição chamava `desenharFolhas()` direto, pulando
     `editor.executarRedesenho(...)`; restaurado o caminho do editor.
  Pontos de entrada atualizados: `editor.html` (`src/app.ts`) e
  `svelte/src/motor/editorCompleto.ts` (`import('../../../src/app.ts')`).
  **Shims removidos** depois de todos os consumidores apontarem para o `.ts`:
  `paginar.js`, `editar.js`, `ui/inspetor.js`, `ui/persistencia.mjs` (arquivados
  em `.../backup-js/originais-pre-migracao-a1-2026-10-04.tar.gz` junto do
  `app.js` original). `bancada.js` permanece (entrada de efeitos colaterais
  exigida pelo shell Svelte).
  Verificações: `npm run typecheck` limpo, `npm run lint` limpo, `npm run build`
  passa e a suíte de navegador (8 cenários Chromium) passa 8/8; suíte Node no
  baseline conhecido (408 testes, 401 passam, 7 falhas preexistentes: 4 de
  `paginar*` e 3 de `traducao-resumo`).

- [x] **[CONCLUÍDO — U2e]** `ui/inspetor.ts` migrado (Codex) e **erros de
  typecheck/lint zerados** nesta passagem: coluna de modelo possivelmente
  indefinida, `.includes()` estreito contra `TipoBloco`, `bibtexLegado` com
  `chave` `unknown`, ramo morto de `bibtex` na referência (a referência já
  retorna antes), `Object.entries` de `dadosDaEntradaBibTeX` possivelmente nulo,
  `dataset`/`click` em `Element` (tipado `HTMLElement`), campos opcionais de
  progresso de download, `acaoDoEvento` aceitando `Event` (o contrato do vendor
  agora declara `target?: unknown` e estreita internamente, o que também removeu
  um cast em `matematica.ts`) e `selecao` possivelmente nula. Shim
  `ui/inspetor.js` removido.

- [x] **[CONCLUÍDO — U2d]** `ui/persistencia.mjs` migrado para `.mts` (projetos
  em disco: chip de estado, autosave com debounce, modais, listagem, exportação
  `.zip` e restauração). Tipos para o contrato injetado pelo app (`getDoc`,
  `getCtx`, `carregar`, `preparar`, `garantirFiguras`), o estado do salvamento,
  o projeto aberto, o item da listagem, os botões de confirmação e os elementos
  DOM. **Shim:** `ui/persistencia.mjs` fica como entrada fina
  (`export * from './persistencia.mts'`) porque `app.js` (reservado para A1)
  ainda importa o specifier antigo; a limpeza do shim entra no A1 —
  **executada no A1**: o `.mjs` foi removido e o `app.ts` importa
  `./ui/persistencia.mts`.
  **Correção de passagem:** o diálogo "limpar imagens" usava `texto`/`perigoso`
  em vez de `rotulo`/`perigo` (os botões saíam sem rótulo) — corrigido ao tipar.
  Verificações: typecheck limpo no arquivo, lint limpo, build e suíte do
  navegador (8 cenários) passam; suíte unitária no baseline (408 testes, 7
  falhas preexistentes). Não colidiu com reservas (arquivo não estava reservado).

- [x] **[CONCLUÍDO — U2a]** `ui/listas.js` migrado para `.ts`. **Colisão:** dois
  agentes pegaram o mesmo arquivo (a reserva `U2a` foi feita aqui e também por
  Codex); a versão que ficou no working tree é a do Codex, escrita depois da
  minha — o conteúdo que eu havia tipado foi substituído. O estado final é
  coerente e verificado: typecheck global limpo, lint limpo, build e suíte do
  navegador (8 cenários) passam; suíte unitária no baseline (408 testes, 7
  falhas preexistentes). Import atualizado em `app.js`.
- [ ] **[EM ANDAMENTO — U1j]** Migrar o wiring DOM de `frontend/src/bancada.js`
  para `.ts`, tipando controles, persistência e observação da lista. Manter
  `bancada.js` como entrada fina de efeitos colaterais para os pontos de entrada
  existentes, inclusive `editorCompleto.ts`; o módulo puro segue em
  `bancada.mts`. Arquivos reservados: `src/bancada.js`/`.ts`.

- [x] **[CONCLUÍDO — S1]** `frontend/src/state.js` migrado para `state.ts` após
  mapear app, edição, matemática, listas, inspetor, persistência e adapter como
  consumidores. Tipos explícitos para blocos, documento, snapshots, seleção,
  histórico, opções e eventos de observação; dados externos ficam como
  `unknown`/`Record<string, unknown>` até serem validados. Imports de produção e
  testes atualizados. ESLint focado, build e 2 suítes próximas (dados de cola e
  estado de perfil) passaram; E2E do editor (8 cenários) passou. O typecheck
  global ainda apontava erros em `ui/inspetor.ts` (U2e) — zerados no A1.

- [x] **[CONCLUÍDO — S3a]** `frontend/src/paginar.js` migrado para `paginar.ts`
  (medidor/cache, fatias de palavras/linhas/itens, numeração, montagem de
  capítulos/páginas, fólios e tabela de espaços), com os contratos `Fatia` e
  `MedidasPagina`. Imports atualizados em `adapterVanilla.ts`, `ui/zoom.ts`,
  `blocks/registry/{prancha-ita.ts,blocos/paragrafo.ts,blocos/lista.ts,
  blocos/codigo.ts}` e nos três testes de paginação. **Shim:**
  `paginar.js` fica como entrada fina (`export * from './paginar.ts'`) porque
  `app.js` (reservado para A1) ainda o importa por nome; a limpeza do shim
  entra no A1 — **executada no A1**: o `.js` foi removido e o `app.ts` importa
  `./paginar.ts`. Antigo arquivado em
  `.../originais-pre-migracao-lote17-2026-10-04.tar.gz`. Verificações: typecheck
  limpo no arquivo, lint, build e suíte de paginação no baseline conhecido
  (4 falhas preexistentes de `paginar*`).

- [x] **[CONCLUÍDO — S3b]** `paginar.ts` (1193 l) dividido em `paginar/`:
  `tipos.ts` (`Fatia`/`MedidasPagina`/`Nota`/`Rotulo`/`PaginaFinal`),
  `medidas.ts` (`pxDe`/`medidas` + o `Medidor`), `fatias.ts` (as três fatias),
  `numeracao.ts` (numeração e citações), `espacos.ts` (vãos/`\needspace`),
  `capitulos.ts` (blocos → capítulos) e `paginas.ts` (distribuição de coluna,
  montagem das folhas e fólios). `paginar.ts` ficou como **fachada** (68 l):
  reexporta a MESMA superfície pública (`pxDe`, `medidas`, `medir`,
  `limparCacheDeMedidas`, `fatiaDe*`, `paginar`, `limparEspacos`, `analisar`,
  `palavras` e os tipos) e mantém o orquestrador `paginar()`. Nenhum consumidor
  precisou mudar. Verificações: typecheck limpo, lint, build, 8 cenários do
  navegador e suíte unitária no baseline (408 testes, 7 falhas preexistentes).
  **Adição no A1:** `tipos.ts` ganhou `PaginaEspecial` e `PranchaInfo` (com
  `origemId`), que o `app.ts` lê em `desenharFolhas` e que faltavam para
  `PaginaFinal` casar com `PaginaPaginada` da lista lateral.

- [x] **[CONCLUÍDO — M1]** `frontend/src/matematica.js` migrado para `.ts`.
  Tipos adicionados para renderização, alvo do editor MathLive, bloco de equação,
  estado dos controles Plotly e elementos/eventos DOM. Imports diretos
  atualizados em `app.js`, `inline.ts`, nos renderizadores de bloco e nos
  perfis. ESLint focado, build, 25 testes relacionados e 8 cenários Chromium
  passaram. O typecheck global segue bloqueado por erros fora deste lote em
  `bancada.ts` e `ui/figura-plot.mts`.

- [x] **[CONCLUÍDO — R2c]** `perfis/documento.mjs` migrado para `.mts` com os
  tipos `PerfilDocumento`, `CatalogoDePerfis`, `EntradaDePerfil` e
  `SelecaoPerfil`; `perfis/ativacao.mts` passou a importar o contrato real (saiu
  a duplicação local e o cast de `validarSelecaoPerfil`). Imports atualizados em
  `documento.test.mjs`, `ativacao.test.mjs`, `ui/inspetor.js`, `app.js`,
  `state.js`, `projeto.mts` e `adapterVanilla.ts`. Uma guarda nova:
  `validarSelecaoPerfil` com catálogo sem o perfil padrão devolve
  `{ ok: false, erro }` em vez de `{ ok: true, perfil: undefined }` (antes o
  chamador quebrava ao ler `.id`). Verificações: 7 testes de
  `documento`/`ativacao` passam, lint, build e suíte do navegador (8 cenários)
  passam; suíte unitária mantém o baseline (408 testes, 7 falhas preexistentes);
  typecheck limpo nos arquivos do lote.
- [x] **[CONCLUÍDO — R2d]** `perfis/pretextuais-ita.mjs` migrado para `.mts`
  (listas/sumário, folha de registro, páginas pós-textuais e normalização de
  autores), com tipos `DadosIta`, `BlocoIta`, `PaginaIta` e `OpcoesEditavel`.
  Imports atualizados em `app.js`, `ui/inspetor.js`, `paginar.js`,
  `ui/comodidades-campos.mts`, `blocks/registry/blocos/pretextuais-ita.ts`,
  `perfis/pretextuais-unip.mts` e nos testes (`pretextuais-ita.test.mjs` e uma
  linha de `paginar.documento.test.mjs`, reservado por D3, por exigência do
  rename). Antigo arquivado em
  `.../originais-pre-migracao-lote15-2026-10-04.tar.gz`. Verificações: typecheck
  limpo no arquivo, lint, build e 21 testes de `pretextuais-ita.test.mjs`
  passam; `paginar.documento.test.mjs` mantém as 3 falhas de baseline de
  paginação.
- [x] **[CONCLUÍDO — U2b]** `ui/persistencia.mjs` migrado para `.mts` (janela de
  projetos, chip de estado, salvar/salvar como, conflito de revisão, imagens
  órfãs e exportação `.zip`), com tipos `AppPersistencia`, `ProjetoAberto`,
  `BotaoConfirmar` e `ErroApi`; `$` genérico evita cast em cada acesso DOM.
  Comportamento preservado (inclusive a chave `texto`/`perigoso` dos botões de
  limpeza, que o `confirmar` histórico não lê). Import atualizado em `app.js`.
  Antigo arquivado em `.../originais-pre-migracao-lote16-2026-10-04.tar.gz`.
  Verificações: typecheck limpo no arquivo, lint e build passam.
- [x] **[CONCLUÍDO — U1k]** `ui/figura-plot.mjs` migrado para `.mts` (satélite
  Plotly/canvas), com tipos para a configuração do quadro, o nó desenhado, o
  cache e os observadores; `start`/`stop` foram declarados no
  `MotorCampoVetorial` de `src/math/figuras-campo.mts` (o satélite já os
  chamava, fora do contrato). Imports atualizados em `editor.html` e
  `editorCompleto.ts`. **Colisão registrada:** outro agente criou em paralelo um
  `ui/figura-plot.ts` (untracked, com erros) enquanto este lote corria; os
  consumidores ficaram apontando para o `.mts` e o duplicado foi removido por
  ele. Verificações: typecheck global limpo, lint limpo nos arquivos do lote,
  build e suíte do navegador (8 cenários) passam; suíte unitária mantém o
  baseline (408 testes, 7 falhas preexistentes).
- [x] **[CONCLUÍDO — U1i]** `ui/inserter-inline.js` migrado para `.ts`, com
  tipos para a borda de inserção (campos do alvo opcionais, como o retorno de
  região vazia), a divisão de parágrafo e o guia/menu do inserter; o acesso ao
  registry continua por contrato estreito e a navegação por teclado usa
  `findIndex` em vez de `indexOf(activeElement)`. Import atualizado em `app.js`.
  Verificações: typecheck global limpo, lint limpo nos arquivos do lote, build e
  suíte do navegador (8 cenários) passam; suíte unitária mantém o baseline
  (408 testes, 7 falhas preexistentes).
- [x] **[CONCLUÍDO — E1a]** `exportar.js` migrado para `.ts` (o `.tex` e o
  `.bib`), com tipos para o documento exportável, a entrada de referência e o
  contrato estreito do catálogo usado pelo `toTeX`; imports atualizados em
  `ui/persistencia.mjs`, `app.js`, `exportar.test.mjs` e
  `svelte/src/services/exportService.ts`. Verificações: typecheck global limpo,
  lint limpo nos arquivos do lote, build, 32 testes de `exportar` e suíte do
  navegador (8 cenários) passam; suíte unitária mantém o baseline (408 testes,
  7 falhas preexistentes).
- [x] **[CONCLUÍDO — B2a]** `blocks/registry.js` migrado para `.ts` (a montagem
  do catálogo), com `blocks` inferido dos módulos de bloco e o retorno de
  `paletaPorCategoria` anotado como `CategoriaAgrupada[]`. Imports atualizados
  em `app.js`, `exportar.js`, `ui/inspetor.js`, `ui/listas.js`,
  `ui/persistencia.mjs`, `ui/palette.ts`, `ui/inserter-inline.js`,
  `adapterVanilla.ts` e nos quatro **imports dinâmicos** (`ui/painel-tabs.mts`,
  `cola/dados.test.mjs`, `perfis/prancha-ita.test.mjs` e
  `paginar.documento.test.mjs` — este último reservado por D3, alterado em uma
  linha só por exigência do rename). **Coordenação:** o lote de blocos em
  andamento já atualiza os imports de `registry.ts` conforme migra cada
  `registry/blocos/*.ts`; a partir daqui o arquivo é compartilhado com esse
  lote. Verificações: lint limpo nos arquivos do lote, build, 33 testes focados
  e suíte do navegador (8 cenários) passam; suíte unitária mantém o baseline
  (408 testes, 7 falhas preexistentes).
- [x] **[CONCLUÍDO — U1h]** `ui/figura-export.mjs` migrado para `.mts`, com
  tipos para o bloco Equação com figura, o nó vivo do Plotly (`.plot-vivo`), a
  assinatura/estado da vista e o resultado da exportação; a guarda de
  `guardarImagem` ausente ganhou mensagem própria. Alarguei
  `imagemDoQuadro` em `src/math/figuras.ts` para
  `{ largura?, altura?, escala? }` — o motor lê `largura`/`altura` (contrato do
  vendor) e o tipo só declarava `escala`. Imports atualizados em `app.js`.
  Verificações: lint, build e suíte do navegador (8 cenários) passam; suíte
  unitária mantém o baseline (408 testes, 7 falhas); typecheck limpo nos
  arquivos do lote.
- [x] **[CONCLUÍDO — B3b]** `blocks/` ficou 100% TS. Helpers:
  `registry/realce.ts`, `registry/paleta.ts`, `registry/desenho.ts`,
  `registry/comum.ts`, `registry/equacao-figura.ts`, `registry/prancha-ita.ts`,
  `registry/prancha-folha.ts` e `registry/prancha-tex.ts`. Blocos:
  `registry/blocos/{capitulo,citacao,codigo,equacao,figura,lista,nota-lateral,
  paragrafo,prancha,pretextuais-ita,pretextuais-unip,referencia,secao,tabela}.ts`.
  Contratos novos em `registry/comum.ts` (`BlocoComum`, `ContextoBloco`,
  `DefinicaoBloco`); imports de `registry.ts` atualizados a cada rename.
  Antigos arquivados em `teste/conversao-typescript/backup-js/` (lotes 6–14) e
  removidos. Verificações: typecheck limpo nos arquivos do lote, lint, build e
  45 testes focados passam.
- [x] **[CONCLUÍDO — D3]** `exemplo-aula01.js` migrado para `.ts`, tipando os
  blocos da aula e preservando IDs determinísticos por chamada; teste de
  paginação atualizado para o novo specifier. Verificações: typecheck global e
  smoke de IDs passaram. `paginar.documento.test.mjs` executou 33 casos, com 3
  falhas no baseline de paginação registrado no AGENTS.md.

- [x] **[CONCLUÍDO — C3]** `frontend/src/cola/voz.js`
  migrado para `.ts`, com contratos para contexto da sala, estado/participantes,
  pares WebRTC e validação das mensagens recebidas; import e estado tipado em
  `svelte/src/componentes/ChamadaVoz.svelte`. Verificação: typecheck global
  passou. Integração em `testes/reconstrucao-svelte/testes-voz-real.py` validou
  áudio RTP nos dois sentidos entre três participantes, mute, saída/reentrada,
  permissão negada e falha do sinalizador.

- [x] **[CONCLUÍDO — R2d]** `perfis/pretextuais-unip.mjs` migrado para `.mts`,
  com tipos para os dados do bloco (`DadosPretextuaisUnip`, com os campos de
  orientação tipados para `apresentacaoOrientador`), os blocos consultados
  (`BlocoPretextual`/`LinhaPranchaPretextual`), as folhas geradas e os elementos
  pós-textuais. Imports atualizados em `ui/listas.js`, `paginar.js` e
  `blocks/registry/blocos/pretextuais-unip.ts`. Verificações: typecheck global
  limpo, lint limpo, build passa; suíte unitária mantém o baseline exato (408
  testes, 7 falhas preexistentes — 4 de `paginar` + 3 de `traducao-resumo`).

- [x] **[CONCLUÍDO — C2]** `cola/figuras.js` migrado para `.ts` (canal P2P de
  figuras: metadados no Y.Doc, bytes no IndexedDB e RTCDataChannel), com tipos
  para `MetaFigura`, as mensagens do canal, a sinalização WebSocket, o estado
  dos pares, os eventos de `aoAtualizar` e a API pública `CanalFiguras`. O
  módulo não tem imports de produção e só era consumido por `app.js`; imports
  atualizados em `app.js` e no teste `figuras.test.mjs`. Verificações: os 3
  testes de `figuras` e os 62 testes de `cola/*.test.mjs` passam, lint e build
  passam; typecheck limpo nos arquivos do lote (resta um erro pendente em
  `blocks/registry/equacao-figura.ts`, de outro lote em andamento).

- [x] **[CONCLUÍDO — C1]** `cola/sala.js` migrado para `.ts`, com contratos
  explícitos para entrada da sala, armazenamento, sinalização, provider,
  persistência e estado público da sessão. A superfície usada de
  `WebrtcProvider`/`IndexeddbPersistence` foi declarada junto ao bundle Yjs.
  Verificações: teste focado de sala e typecheck global passaram.

- [x] **[CONCLUÍDO — UI-COMODIDADES]** `comodidades-campos.mjs` foi migrado
  para `.mts` e commitado em `e30c3a9`.
- [x] **[CONCLUÍDO — U1g]** `empilhar-pretextuais.mjs`
  migrado para `.mts`, com folhas, controles, storage e observers tipados;
  entradas atualizadas em `editor.html`, `app.js` e
  `svelte/src/motor/editorCompleto.ts`. Typecheck global passou.

- [x] **[CONCLUÍDO — D2]** `exemplo.js` migrado para `.ts`, com tipos para os
  blocos de demonstração e o documento retornado; import atualizado em `app.js`.
  Verificação: typecheck global passou.

- [x] **[CONCLUÍDO — C2a]** `cola/figuras-editor.mjs` migrado para `.mts`, com
  tipos para referências P2P, blobs, blocos preparados e dependências de URL.
  Imports atualizados em `app.js` e no teste. Verificações: teste focado e
  typecheck global passaram.

- [x] **[CONCLUÍDO — D1]** Diagnóstico local migrado para `diagnostico.mts`;
  imports atualizados nos sete consumidores diretos e três testes adicionados.
- [x] **[CONCLUÍDO — U1a]** `figura-controles.mjs` migrado para `.mts`, com
  imports atualizados e 29 testes focados passando.
- [x] **[CONCLUÍDO — U1b]** `painel-tabs.mjs` migrado para `.mts`, com entrada
  HTML e teste atualizados; 7 testes focados passaram.
- [x] **[CONCLUÍDO — U1c]** `navegador-paginas.mjs` migrado para `.mts`, com
  entradas Vanilla/Svelte e teste atualizados; 9 testes focados passaram.
- [x] **[CONCLUÍDO — U1d]** `menus-barra.mjs` migrado para `.mts`; os testes
  Chromium passaram e entradas Vanilla/Svelte foram atualizadas.
- [x] **[CONCLUÍDO — U1e]** `tooltip-campos.mjs` migrado para `.mts` e entradas
  atualizadas; typecheck, build e 8 cenários Chromium passaram.
- [x] **[CONCLUÍDO — UI-COMODIDADES]** `comodidades-campos.mjs` migrado para
  `.mts`; lint, build e 8 cenários Chromium passaram.
- [x] **[CONCLUÍDO — U1e]** `palette.js` e `midia.js` migrados para `.ts`; o
  contrato injetado pelo app (estado, `renderizar`, `guardarImagem`,
  `rolarAteBloco`) e o item de colagem/solta (`File`/`DataTransferItem`) ficaram
  explícitos. Imports atualizados em `app.js`, `midia.test.mjs` e no comentário
  de `svelte/src/motor/adapterVanilla.ts`. Verificações: typecheck limpo nos
  arquivos do lote, lint, build e suíte do navegador (8 cenários, incluindo a
  inserção pela paleta) passam; suíte unitária mantém o baseline (408 testes,
  7 falhas preexistentes). `src/app.js` fica livre para o próximo lote.
- [x] **[CONCLUÍDO — U1f]** `perfis/ativacao.mjs` migrado para `.mts`; o
  contrato do ativador (`preparar`/`lerAtual`/`aplicar`/`restaurar`, evento de
  diagnóstico) e o resultado da ativação (`ok`/`obsoleta`/`erro`) ficaram
  explícitos, com o contrato de `validarSelecaoPerfil` declarado localmente
  porque `documento.mjs` ainda é JS. Imports atualizados em `app.js` e no teste.
  Verificações: typecheck global limpo, lint, build e suíte do navegador
  (8 cenários, incluindo a troca de perfil) passam; suíte unitária mantém o
  baseline (408 testes, 7 falhas preexistentes). `src/app.js` segue livre.
- [x] **[CONCLUÍDO — R2b]** `perfis/traducao-resumo.mjs` migrado para `.mts`,
  com tipos para os campos crus do resumo/abstract, o resultado de
  `gerarAbstract` (`gerado`/`motivo`) e a opção de progresso do tradutor
  (reaproveitando `OpcoesProgressoBergamot`). Imports atualizados em
  `ui/inspetor.js` e no teste. Comportamento preservado de propósito: as 3
  falhas de `traducao-resumo` do baseline continuam (o teste descreve um
  comportamento ainda não implementado no módulo). Verificações: typecheck
  global limpo, lint, build e suíte do navegador (8 cenários) passam; suíte
  unitária mantém o baseline (408 testes, 7 falhas preexistentes).
- [x] **[CONCLUÍDO — P2]** Módulos puros e helpers de cola pequenos do
  `frontend/src`: `cola/modo.ts`, `cola/ponte.mts`, `math/figuras-campo.mts`,
  `math/figuras.ts`, `bibliografia.ts`, `inline.ts` e `projeto.mts`. Imports
  atualizados em todos os consumidores (incluindo `app.js`, `ui/persistencia.mjs`,
  `svelte/src/motor/adapterVanilla.ts` e os testes). Os `.js`/`.mjs` antigos
  foram arquivados em `teste/conversao-typescript/backup-js/` (lotes 1, 2 e 4) e
  removidos. Verificações: typecheck global, lint, build e testes de
  `figuras`/`ponte`/`inline`/`exportar`/`projeto` passam. **Atenção:** `src/app.js`
  importa `./cola/ponte.mts` e `./cola/modo.ts`, e `src/ui/persistencia.mjs`
  importa `../projeto.mts` (os `.mjs`/`.js` foram removidos); se um buffer antigo
  sobrescrever esses specifiers, o build quebra.
- [x] **[CONCLUÍDO — R2a]** `perfis/pretextuais-ita-folhas.mjs` migrado para
  `.mts` (helpers de nome/curso e folhas ITA), com imports atualizados em
  `pretextuais-ita.mjs`, `pretextuais-unip.mjs`, `ui/inspetor.js` e no teste.
  Antigo arquivado em `.../originais-pre-migracao-p2-lote3-2026-10-04.tar.gz`.
  Verificações: typecheck global, lint, build e 21 testes de
  `pretextuais-ita.test.mjs` passam.
- [x] **[CONCLUÍDO — B3a]** `blocks/prancha.mjs` migrado para `.mts` (modelos,
  linhas, normalização e conversões bloco↔linha), com tipos `Modelo`,
  `LinhaPrancha`, `CelulaFigura`, `CelulaCodigo` e entradas parciais. Imports
  atualizados em `app.js`, `paginar.js`, `exportar.js`, `ui/inspetor.js`,
  `ui/listas.js`, `blocks/registry/*`, `perfis/figura-composta-ita.mts`,
  `projeto.mts` e nos testes. Antigo arquivado em
  `.../originais-pre-migracao-p2-lote5-2026-10-04.tar.gz`. Verificações:
  typecheck global, lint, build e 16 testes de `prancha.test.mjs` +
  `prancha-ita.test.mjs` passam.
- [x] **[CONCLUÍDO — U1d]** `paginas-dos-blocos.mjs` e
  `referencia-controles.mjs` migrados para `.mts`, com tipos para a página do
  paginador, o bloco `referencia` e o formulário; imports atualizados em
  `ui/listas.js`, `ui/painel-tabs.mts`, `ui/inspetor.js` e no teste. Adicionado
  `ui/referencia-controles.test.mjs` (8 testes focados, que antes não existia).
  Verificações: typecheck limpo nos arquivos do lote, lint, build e suíte do
  navegador (8 cenários) passam; suíte unitária mantém o baseline (4 falhas de
  paginação + 3 de `traducao-resumo`). Os consumidores reservados
  `src/ui/listas.js` e `src/ui/inspetor.js` estão liberados para o lote P2.
- Para delegar outro lote agora, escolha arquivos fora dessa lista. O lote
  anterior (`tabela.mts`, `inspetor-stats.mts` e `traducao-bergamot.mts`) já
  passou pelas verificações e está no working tree, aguardando organização em
  commit. D1 também passou nas verificações; nenhuma dessas alterações foi
  commitada nesta etapa.

## Ordem de migração

### Mapa de dependências para distribuir trabalho

Use estes rótulos ao abrir tarefas:

- **[CONCLUÍDO]** — já está no código e validado.
- **[DEP: X]** — espere a tarefa `X` fornecer contratos/exports antes de começar.
- **[PAR: grupo]** — pode avançar ao mesmo tempo que os outros itens do grupo,
  desde que cada agente tenha arquivos exclusivos.
- **[SERIAL]** — execute depois das dependências e integre um lote por vez.

As tarefas paralelas compartilham o mesmo checkout. Para evitar sobrescrita,
atribua a cada agente uma lista explícita de arquivos. Não peça a dois agentes
para editar `app.js`, `state.js`, o registro central de blocos, o mesmo teste ou
um arquivo de tipos compartilhados ao mesmo tempo. O dono dos contratos deve
publicá-los primeiro; depois, agentes diferentes podem tipar consumidores em
arquivos separados.

| ID | Trabalho | Dependência | Paralelismo recomendado |
| --- | --- | --- | --- |
| T0 | TypeScript estrito, ESLint TS, typecheck/build | — | **[CONCLUÍDO]** Base disponível para todos os lotes. |
| T1 | Contratos do Y.Doc, bloco-base e tipos do bundle Yjs | T0 | Yjs básico **[CONCLUÍDO]** em `cola/doc.ts`; contrato completo de blocos ainda deve ser refinado pelo domínio. |
| P1 | Utilitários matemáticos, constantes e funções puras remanescentes | T0 | **[CONCLUÍDO]** Matemática e utilitários puros de produção migrados; codecs vendorizados/gerados permanecem JavaScript. |
| P2 | Parser BibTeX e utilitários de bibliografia sem dependência de UI | T0 | **[CONCLUÍDO]** `bibtex.mts`, `bibliografia.ts`, `inline.ts` e helpers puros de cola migrados; imports atualizados. |
| C1 | Ciclo de vida de sala e tipo público de sessão | T1 | **[CONCLUÍDO]** `cola/sala.ts` e superfície Yjs para provider/persistência declaradas. |
| C2 | Canal de transferência de figuras | T1 + contratos de sinalização de C1 | **[CONCLUÍDO]** `cola/figuras.ts` e `figuras-editor.mts`, com formatos de rede/persistência tipados. |
| C3 | Sinalização e mídia de voz WebRTC | C1 + contrato de mensagens de colaboração | **[CONCLUÍDO]** `cola/voz.ts` e integração de áudio com três participantes verificadas no Chromium. |
| B1 | Tipos dos dados de bloco e interface dos renderizadores | T1 | **[PARCIAL]** Cada bloco tem contratos locais em `registry/comum.ts`; a união discriminada de dados ainda precisa ser refinada. |
| B2 | Registro central e adaptadores de renderização | B1 | **[CONCLUÍDO — B2a]** `blocks/registry.ts` compõe o catálogo tipado e importa os renderizadores TS. |
| B3 | Módulos de blocos por família | B1 + contrato estável do registro | **[CONCLUÍDO]** `blocks/` está 100% em TS; contratos comuns ainda podem ser refinados em B1. |
| R1 | Contratos de perfil e ativação do documento | B1 | **[CONCLUÍDO]** `perfis/documento.mts` e `ativacao.mts` definem catálogo, seleção e resultado da ativação. |
| R2 | Perfis por família (ITA, UNIP, tradução, prancha) | R1 | **[CONCLUÍDO]** Módulos de perfil de produção migrados por família; imports atualizados. |
| U1 | Helpers de UI isolados (stats, controles, menus, mídia) | T0 e contratos consumidos por cada helper | **[PAR: UI isolada]** `inspetor-stats.mts`, `figura-controles.mts`, `painel-tabs.mts`, `navegador-paginas.mts`, `menus-barra.mts`, `tooltip-campos.mts`, `comodidades-campos.mts` e `empilhar-pretextuais.mts` concluídos. |
| D1 | Diagnóstico local e seus consumidores | T0 | **[CONCLUÍDO]** `diagnostico.mts`, imports e testes de storage/evento. |
| U1d | Agrupamento por página e controles de referência | T0 | **[CONCLUÍDO]** `paginas-dos-blocos.mts` e `referencia-controles.mts` com teste novo; `listas.js`/`inspetor.js` liberados para P2. |
| U1e | Paleta de blocos e gestão de mídia | T0 | **[CONCLUÍDO]** `palette.ts` e `midia.ts`; consumidor `app.js` atualizado. |
| U1f | Ativador de perfis | T0 | **[CONCLUÍDO]** `ativacao.mts`; consumidor `app.js` atualizado. |
| R2b | Tradução local do resumo | T0 | **[CONCLUÍDO]** `traducao-resumo.mts`; consumidor `inspetor.js` atualizado. |
| R2c | Catálogo de perfis documentais | T0 | **[CONCLUÍDO]** `documento.mts`; tipos reaproveitados em `ativacao.mts`. |
| U1h | Figuras de equação no `.tex` | T0 | **[CONCLUÍDO]** `figura-export.mts` + alargamento do tipo em `math/figuras.ts`. |
| B2a | Montagem do catálogo de blocos | B1 (parcial) | **[CONCLUÍDO]** `registry.ts`; `blocks` inferido, contrato de bloco fica para B1. |
| E1a | Exportação `.tex`/`.bib` | B2a + P2 | **[CONCLUÍDO]** `exportar.ts`; documento exportável tipado. |
| U1i | Inserter inline (guia + menu) | T0 | **[CONCLUÍDO]** `inserter-inline.ts`; consumidor `app.js` atualizado. |
| U1k | Satélite de figuras (Plotly/canvas) | T0 | **[CONCLUÍDO]** `figura-plot.mts` + `start`/`stop` no contrato do motor. (ID renomeado de U1j: outro lote reusou U1j para o wiring de `bancada.js`.) |
| U2a | Listas da barra (fluxo e referências) | T0 | **[CONCLUÍDO]** `listas.ts` (versão final de Codex; colisão registrada acima). |
| U2c | Editor de texto da folha | T0 | **[CONCLUÍDO]** `editar.ts`; shim `editar.js` removido no A1. |
| U2 | Inspetor, listas e persistência | B2 + R1 + T1 conforme o fluxo | **[PAR: UI de domínio]** Podem ser agentes separados depois de publicados os contratos; cada um fica no seu módulo e testes. |
| S1 | Estado central e ações/invariantes | B1 + contratos de documento | **[EM ANDAMENTO — S1]** Migração serial ativa; reservar `state.js`/`.ts` para um agente por vez. |
| S2 | Edição, seleção e histórico | S1 + B1 | **[DEP]** Pode paralelizar com paginação somente após definir interfaces estáveis e manter arquivos/testes separados. |
| S3 | Paginação e medidas do documento | B1 + S1 | **[DEP]** Pode paralelizar com S2 após contrato; testes de layout/navegador próprios. |
| E1 | Exportação TeX/BibTeX e bibliografia final | B1 + P2 + R1 | **[CONCLUÍDO — E1a]** `exportar.ts`, `bibliografia.ts` e `bibtex.mts`; documento exportável e referências tipados. |
| A1 | Orquestração de `app.js` e imports de entrada | C1–C3, B2–B3, R1–R2, S1–S3, U2, E1 | **[ÚLTIMO]** Um agente integra `app.js` depois que as APIs das áreas estiverem estáveis. |

#### Lotes paralelos que já podem ser distribuídos

1. **Puros:** módulos restantes de matemática/opções e parser BibTeX, cada um
   com seu teste e imports locais. Evitar mudar o registro de blocos neste lote.
2. **Colaboração após contrato:** sala, voz e canal de figuras podem ter agentes
   separados somente depois de aprovar um arquivo comum com tipos de sessão,
   ICE e mensagens. Antes disso, a criação do contrato é uma tarefa serial.
3. **Blocos após interfaces:** distribuir blocos por arquivos ou famílias. Deixar
   o registro central para um agente; os demais não devem editá-lo.
4. **Perfis após contrato:** distribuir grupos de perfil sem dois agentes tocarem
   na mesma família, no estado central ou no registro.
5. **UI:** helpers independentes podem avançar em paralelo. Inspetor, listas e
   persistência também podem ser delegados separadamente depois que os tipos de
   bloco/documento e as callbacks de UI estiverem definidos.

Em cada tarefa delegada, pedir: arquivos autorizados, dependência que precisa
estar pronta, API que será exportada, testes a executar e confirmação de que
typecheck/lint/build passaram. Se a tarefa descobrir que precisa mudar um
contrato compartilhado, deve propor a interface e parar antes de editar arquivos
de outro agente.

### Princípio transversal — Clean Code e tamanho dos módulos

- [ ] Registrar um inventário inicial de linhas, exports, imports e funções
  principais dos módulos da área. Atualizar os números ao concluir lotes grandes.
- [ ] Identificar sinais de responsabilidade misturada: módulo que coordena UI,
  rede e persistência; muitas funções que mudam o mesmo estado global; dependência
  circular; funções longas com vários níveis de decisão; ou testes que exigem
  montar a aplicação toda para cobrir uma regra isolada.
- [ ] Desenhar o limite antes de extrair: qual módulo será dono dos dados, quais
  operações exporta e quais dependências recebe. Preferir dependências explícitas
  a imports circulares e efeitos globais escondidos.
- [ ] Extrair grupos coesos, por exemplo: regras puras de domínio, integração com
  APIs/WebSocket, persistência, estado e renderização/DOM. Usar esses exemplos
  apenas quando correspondem às responsabilidades existentes no arquivo.
- [ ] Dar nomes que descrevam o domínio e a ação dos módulos e funções. Evitar
  arquivos genéricos como `helpers.ts`, `utils.ts` ou `misc.ts` para código que
  pertence a uma área específica.
- [ ] Manter uma única fonte de verdade para cada estado; definir quem cria,
  atualiza e limpa recursos como listeners, timers, sockets e conexões.
- [ ] Não dividir apenas para atingir um limite arbitrário de linhas. O tamanho é
  um sinal para investigar; coesão, dependências simples e facilidade de teste
  são os critérios da extração.
- [ ] Refatorar em passos pequenos. Quando possível, separar a extração estrutural
  da conversão de tipos para que cada diff seja fácil de revisar; atualizar os
  consumidores no mesmo lote quando a mudança de API exigir.
- [ ] Antes de alterar comportamento, rodar os testes que cobrem o módulo e
  registrar o baseline. Depois da extração, repetir os testes e conferir o diff.

#### Arquivos prioritários observados

Contagem de linhas no estado atual do repositório; atualizar esta lista conforme
os módulos forem divididos:

| Arquivo | Linhas | Investigação inicial |
| --- | ---: | --- |
| `frontend/src/app.js` | 2.672 | Já extraiu o controle de zoom (195 linhas). Próxima análise: coordenação de colaboração, eventos de UI, renderização e inicialização conforme as dependências reais. |
| `frontend/src/ui/inspetor.js` | 1.000 | Já extraiu o cartão de imagem (46 linhas). Próxima análise: agrupar responsabilidades por painel/área de domínio e conferir auxiliares existentes. |
| `frontend/src/editar.js` | 781 | Avaliar limites entre edição de texto, seleção/cursor, histórico e integração com DOM. |
| `frontend/src/ui/listas.js` | 688 | Avaliar separação entre operações sobre listas, interação de arrastar/soltar e renderização. |
| `frontend/src/state.js` | 419 | Identificar estado central, regras de atualização e consumidores; evitar espalhar estado mutável em novos módulos. |
| `frontend/src/cola/sala.js` | 356 | Separar contratos/estado da sessão do ciclo de vida e integração do provider, se os limites ficarem claros. |
| `frontend/src/cola/figuras.js` | 341 | Distinguir protocolo/transporte, transferência de dados e gestão de conexões. |

Os limites acima são hipóteses para investigação, não instruções para criar um
arquivo por função. Não extrair código sem entender a direção das dependências e
sem preservar os fluxos existentes.

#### Fluxo recomendado para cada módulo grande

1. [ ] Ler o módulo e os consumidores; anotar exports públicos, estado alterado,
   listeners, timers, rede e persistência.
2. [ ] Encontrar os testes existentes e executar a menor suíte relevante para
   guardar o comportamento de referência.
3. [ ] Escolher uma responsabilidade coesa e definir a interface de entrada e
   saída antes de mover o código.
4. [ ] Extrair essa responsabilidade sem mudanças funcionais; atualizar imports
   e manter um ponto de entrada simples enquanto os consumidores migram.
5. [ ] Confirmar que não há dependência circular, estado duplicado nem listener,
   socket ou timer sem encerramento definido.
6. [ ] Executar testes, typecheck, lint e build; revisar se o novo limite tornou
   o fluxo mais fácil de entender e testar.
7. [ ] Converter o módulo extraído para TS, eliminar tipos provisórios e repetir
   as verificações. Remover o arquivo JS antigo apenas quando não houver
   consumidores restantes.

### 1. Base de tipos e ferramentas — [T0; dependência para todos]

- [x] Corrigir a configuração do ESLint para `.ts`, `.mts` e `.svelte.ts`.
- [x] Fazer o lint verificar os módulos Svelte já convertidos.
- [ ] Identificar os contratos que atravessam mais de uma área: bloco, documento,
  perfil, resultado de exportação, configuração da API e mensagens de colaboração.
- [ ] Definir tipos junto ao módulo que é dono do contrato; criar tipos
  compartilhados apenas quando dois ou mais consumidores realmente precisam
  deles.
- [ ] Evitar um arquivo global de tipos que vire depósito de definições sem dono.
- [ ] Definir tratamento de bibliotecas sem declarações: usar tipos locais
  estreitos (`.d.ts`/`.d.mts`) e registrar suposições externas em vez de propagar
  `any`.
- [ ] Manter `strict: true`; evitar introduzir `any` ou diretivas de supressão
  como atalho para fazer o compilador passar.
- [ ] Definir um lote pequeno por PR/commit, com arquivos consumidores atualizados
  junto da mudança de extensão.
- [ ] Tornar typecheck e lint parte do fluxo normal de validação/CI, se já houver
  pipeline adequado para o frontend.

### 2. Utilitários puros e módulos isolados — [DEP: T0; PAR: P1 + P2]

- [x] Converter `formatar.js` para `formatar.ts` e o parser BibTeX para
  `bibtex.mts`; atualizar seus consumidores e testes.
- [x] Converter `constants.js` para `constants.ts` com literais constantes e
  predicados tipados para os campos e colunas; migrar também o catálogo isolado
  `perfis/cursos-unip.mts`.
- [ ] Converter constantes e funções restantes sem dependência de DOM ou estado
  compartilhado.
- [ ] Converter os demais módulos de matemática e normalização de opções;
  modelar explicitamente entradas inválidas, valores opcionais e resultados.
- [ ] Manter funções puras quando possível para que possam ser testadas sem
  navegador ou servidor.
- [ ] Atualizar imports `.js`/`.mjs` para `.ts`/`.mts` nos consumidores.
- [ ] Rodar testes unitários próximos, typecheck, lint e build.

### 3. Modelo de documento e colaboração — [T1 concluído; C1 antes de C2/C3]

- [x] Converter os contratos e funções de dados mais isolados:
  `frontend/src/cola/doc.ts`, `estrutura.ts` e `dados.ts`.
- [x] Converter `cola/compressao-figura.ts`, incluindo testes para o ciclo de
  vida de canvas/bitmap e erros do codec.
- [ ] Converter módulos de codec próprios; manter código de codec de terceiros
  ou gerado fora da migração.
- [ ] Preservar exatamente os formatos persistidos e de rede, ou fornecer uma
  migração de formato versionada com testes de compatibilidade.
- [x] Definir tipos para mensagens de sinalização, identidade, estado da sala e
  configuração ICE.
- [x] Converter `sala.js`, `voz.js` e `figuras.js` depois que esses contratos
  estiverem definidos.
- [x] Tipar fronteiras não confiáveis como `unknown` e validar mensagens JSON
  recebidas antes de tratá-las como mensagens válidas.
- [x] Verificar criação/entrada/saída de sala, reconexão, sincronização e chamada
  entre participantes no Chromium integrado.
- [x] Cobrir conexões com mais de dois participantes, encerramento de chamada,
  permissão de microfone negada e comportamento sem TURN, quando aplicável.
- [x] Manter dependências vendorizadas e código gerado em JavaScript.

### 4. Blocos e perfis — [B1 → B2 → B3; R1 → R2]

- [ ] Tipar a interface comum dos blocos e o registro em
  `frontend/src/blocks/`; distinguir tipos de bloco conhecidos de dados externos
  ou ainda não validados.
- [ ] Migrar primeiro blocos independentes e depois os blocos que dependem de
  perfis, referências ou renderizadores especializados.
- [ ] Migrar módulos específicos de perfil em lotes por família (por exemplo,
  pré-textuais ou figuras), preservando as regras e saídas existentes.
- [x] Migrar o helper puro de divisão de listas do pré-textual ITA para
  `pretextuais-ita-listas.mts`; a migração dos demais módulos de perfil continua.
- [x] Migrar os helpers puros de orientação, espaçamentos e figuras compostas
  dos perfis ITA/UNIP para TS; os módulos de renderização e ativação de perfil
  continuam em JavaScript.
- [x] Tipar o modelo de tabela e os helpers de estatística independentes da UI;
  a integração local de tradução foi tipada sem alterar o tradutor vendorizado.
- [ ] Tipar dados de entrada e saída dos perfis em `frontend/src/perfis/`.
- [ ] Rodar testes de blocos, perfis, exportação e documentos representativos.

### 5. Interface, edição e estado — [DEP: B1 + R1; S1 antes de S2/S3]

- [ ] Migrar módulos de `frontend/src/ui/`, agrupados por fluxo (listas,
  inspetor, mídia, persistência, controles de figura).
- [ ] Refatorar `inspetor.js`, `listas.js` e `editar.js` antes ou durante a
  migração quando o inventário demonstrar responsabilidades que possam ser
  separadas com contratos simples.
- [x] Migrar `state.js` depois de mapear quem pode ler e alterar cada parte do
  estado; documentar ações e invariantes em vez de apenas tipar objetos mutáveis.
- [ ] Migrar paginação depois de tipar os contratos de bloco e documento; manter
  regras de layout testáveis fora do DOM quando possível.
- [ ] Preservar seleção, edição, undo/redo, paginação, arrastar e soltar e
  persistência nos testes de navegador.

### 6. Entrada da aplicação e exportação — [DEP: contratos anteriores; A1 por último]

- [x] Tipar contratos de exportação e então migrar bibliografia, BibTeX e
  exportação TeX; verificar escaping e compatibilidade de documentos.
- [x] Antes de migrar `app.js`, extrair coordenadores de domínio que já tenham
  interfaces estáveis (por exemplo, ciclo de vida de colaboração ou comandos de
  aplicação), sem criar novos singletons globais. (Extraídos durante a migração:
  `ui/zoom.ts`, `ui/persistencia.mts`, `ui/inspetor.ts`, `ui/listas.ts`,
  `ui/inserter-inline.ts`, `ui/midia.ts`, `cola/sala.ts`.)
- [x] Migrar `app.js` por último, quando as interfaces das áreas que coordena
  estiverem estáveis. Manter nele apenas composição e coordenação que realmente
  pertençam ao ponto de entrada. → ver `[CONCLUÍDO — A1]`.
- [x] Atualizar imports e pontos de entrada para as extensões definitivas.
  (`editor.html` → `src/app.ts`; `editorCompleto.ts` → `src/app.ts`; shims
  `paginar.js`/`editar.js`/`inspetor.js`/`persistencia.mjs` removidos.)
- [x] Rodar a suíte completa de testes, typecheck, lint e build de produção.
  (typecheck limpo, lint limpo, build passa, 8/8 cenários Chromium, suíte Node
  no baseline: 408 testes / 401 passam / 7 falhas preexistentes.)

### Estado final da migração (2026-10-04)

`frontend/src` tem **só dois** arquivos `.js`/`.mjs` de produção, ambos
intencionais e fora do escopo:

- `bancada.js` — entrada fina de EFEITOS COLATERAIS do wiring DOM; exigida pelo
  shell Svelte (`editorCompleto.ts` importa `bancada.js`, nunca `bancada.mts`).
- `cola/codec/webp-entry.js` — codec Emscripten gerado/terceirizado.

Os testes continuam `.mjs` (permitido). Todo o resto do código de produção está
em `.ts`/`.mts`.

## Critério para concluir cada módulo

- [ ] O módulo usa `.ts` ou `.mts` (manter `.mts` para substituir `.mjs`).
- [ ] Todos os consumidores apontam para a extensão correta.
- [ ] `npm run typecheck` passa sem adicionar `any` ou supressões artificiais.
- [ ] ESLint cobre o módulo e passa.
- [ ] Testes relevantes passam; módulos com DOM ou rede têm verificação de
  integração adequada.
- [ ] `npm run build` passa e o diff não altera formatos persistidos ou APIs sem
  uma migração explícita.
- [ ] O módulo tem propósito compreensível pelo nome e não mistura novas
  responsabilidades; se foi extraído, seus consumidores e dependências estão
  explícitos.
- [ ] Não foram adicionadas camadas, abstrações ou arquivos sem um consumidor ou
  caso de uso concreto.

## Critérios de qualidade da refatoração

- [ ] Nomes de funções, tipos e módulos descrevem o domínio, sem siglas locais
  obscuras ou nomes genéricos que escondam a responsabilidade.
- [ ] Funções fazem uma tarefa coerente e mantêm efeitos colaterais visíveis nas
  fronteiras (DOM, armazenamento, rede, timers e mídia).
- [ ] Regras condicionais importantes têm nomes ou funções próprias quando isso
  torna a intenção mais clara; evitar extrair uma função para cada linha.
- [ ] Erros são tratados no limite correto e preservam informação útil; não
  engolir exceções silenciosamente para deixar tipos ou testes passarem.
- [ ] Tipos representam estados válidos e distinguem ausência, erro e sucesso
  quando esses estados mudam o comportamento do produto.
- [ ] A extração reduz acoplamento e permite testar a regra afetada sem montar
  subsistemas não relacionados.
- [ ] A revisão compara responsabilidade e dependências antes/depois, além do
  número de linhas. Redução de linhas isolada não comprova melhoria.

## Fora do escopo por padrão

- Testes `.mjs`: podem permanecer em JavaScript; converter testes não é requisito
  para tipar o código de produção.
- `frontend/vendor/` e bundles gerados: manter em JavaScript para preservar a
  origem e evitar divergência com versões upstream.
- Componentes `.svelte`: podem continuar com extensão `.svelte`; usar
  `<script lang="ts">` quando houver benefício concreto de tipagem.
- O espelho experimental em `teste/conversao-typescript/transcricao/` não é código
  de produção nem deve ser copiado integralmente para o frontend ativo.

## Verificação por lote

Executar a partir de `frontend/`:

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

Além desses comandos, executar os testes específicos da área alterada. Para uma
refatoração de módulo grande, manter uma lista curta de cenários de comportamento
visíveis ao usuário (ações, estado esperado e resultado) e conferir esses mesmos
cenários depois da extração. Inspecionar também listeners, timers, sockets e
conexões WebRTC para confirmar que são encerrados no ciclo de vida correto.

Para mudanças em colaboração ou WebRTC, acrescentar os testes de integração
correspondentes e validar com dois participantes. Registrar no PR quais cenários
foram executados e qualquer limitação de ambiente (por exemplo, ausência de TURN).
