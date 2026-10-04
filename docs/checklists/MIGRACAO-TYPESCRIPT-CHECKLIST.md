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
- [x] Passar typecheck, lint, build e suíte do navegador (8 cenários) após o lote;
  120 testes unitários próximos também passaram.
- [x] Verificar manualmente no Chromium os modos Largura, Página inteira e Livre.
- [ ] Repetir E2E de upload e metadados de imagem no harness atual; a tentativa
  desta sessão excedeu o timeout durante o upload.
- [ ] Automatizar testes de integração da chamada de voz entre pares; a suíte
  atual de reconstrução não valida áudio WebRTC.

### Escopo ativo reservado para agentes
- [x] **[CONCLUÍDO — M1]** `frontend/src/matematica.js` migrado para `.ts`.
  Tipos adicionados para renderização, alvo do editor MathLive, bloco de equação,
  estado dos controles Plotly e elementos/eventos DOM. Imports diretos atualizados
  em `app.js`, `inline.js`, renderizadores de bloco e perfil ITA; UNIP já consumia
  `matematica.ts`. Build, ESLint focado, 25 testes relacionados e 8 cenários
  Chromium passaram. O typecheck global permanece bloqueado por erros em
  `bancada.ts` e `ui/listas.ts`, fora deste lote.


- [x] **[CONCLUÍDO — R2d]** `perfis/pretextuais-unip.mjs` migrado para `.mts`,
  com tipos para os dados do bloco (`DadosPretextuaisUnip`, com os campos de
  orientação tipados para `apresentacaoOrientador`), os blocos consultados
  (`BlocoPretextual`/`LinhaPranchaPretextual`), as folhas geradas e os elementos
  pós-textuais. Imports atualizados em `ui/listas.js`, `paginar.js` e
  `blocks/registry/blocos/pretextuais-unip.ts`. Verificações: typecheck global
  limpo, lint limpo, build passa; suíte unitária mantém o baseline exato (408
  testes, 7 falhas preexistentes — 4 de `paginar` + 3 de `traducao-resumo`).

- [ ] **[EM ANDAMENTO — U1j]** Migrar o wiring DOM de `frontend/src/bancada.js`
  para `.ts`, tipando controles, persistência e observação da lista. Manter
  `bancada.js` como entrada fina de efeitos colaterais para os pontos de entrada
  existentes, inclusive `editorCompleto.ts`; o módulo puro segue em
  `bancada.mts`. Arquivos reservados: `src/bancada.js`/`.ts`.

- [x] **[CONCLUÍDO — C2]** `cola/figuras.js` migrado para `.ts` (canal P2P de
  figuras: metadados no Y.Doc, bytes no IndexedDB e RTCDataChannel), com tipos
  para `MetaFigura`, as mensagens do canal, a sinalização WebSocket, o estado
  dos pares, os eventos de `aoAtualizar` e a API pública `CanalFiguras`. O
  módulo não tem imports de produção e só era consumido por `app.js`; imports
  atualizados em `app.js` e no teste `figuras.test.mjs`. Verificações: os 3
  testes de `figuras` e os 62 testes de `cola/*.test.mjs` passam, lint e build
  passam; typecheck limpo nos arquivos do lote (resta um erro pendente em
  `blocks/registry/equacao-figura.ts`, de outro lote em andamento).

- [ ] **[EM ANDAMENTO — D3]** Migrar o documento de fidelidade da Aula 01
  `frontend/src/exemplo-aula01.js` para `.ts`, tipando os blocos de exemplo e
  mantendo a geração de IDs determinística por chamada. Arquivos reservados:
  `src/exemplo-aula01.js`/`.ts` e `src/paginar.documento.test.mjs`; agente atual:
  Codex.

- [ ] **[EM ANDAMENTO — D2]** Migrar o documento demonstrativo
  `frontend/src/exemplo.js` para `.ts`, tipando a criação dos blocos e o
  documento retornado. Arquivos reservados: `src/exemplo.js`/`.ts` e o import
  correspondente em `src/app.js`; agente atual: Codex.

- [ ] **[EM ANDAMENTO — C2a]** Migrar `frontend/src/cola/figuras-editor.mjs`
  para `.mts`, tipando referências P2P, blobs e blocos preparados. Arquivos
  reservados: `src/cola/figuras-editor.mjs`/`.mts`,
  `src/cola/figuras-editor.test.mjs` e o import correspondente em `src/app.js`;
  agente atual: Codex.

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
- [ ] **[EM ANDAMENTO — U1f]** Migrar `frontend/src/ui/comodidades-campos.mjs`
  para `.mts`. Arquivos reservados: `src/ui/comodidades-campos.mjs`/`.mts`,
  `frontend/editor.html` e `svelte/src/motor/editorCompleto.ts`; próximo agente:
  `comodidades_campos_ts`.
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
- [ ] **[EM ANDAMENTO — R2b]** Migrar `frontend/src/perfis/traducao-resumo.mjs`
  para `.mts`, tipando os campos crus do resumo/abstract, o resultado de
  `gerarAbstract` e a opção de progresso do tradutor. Arquivos reservados:
  `src/perfis/traducao-resumo.mjs`/`traducao-resumo.mts`,
  `src/perfis/traducao-resumo.test.mjs` e `src/ui/inspetor.js`; agente atual:
  `perfis_traducao_ts`. As 3 falhas de `traducao-resumo` do baseline são
  anteriores e devem permanecer (o teste descreve comportamento ainda não
  implementado no módulo).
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
| P1 | Utilitários matemáticos, constantes e funções puras remanescentes | T0 | **[PAR: puros]** Arquivos independentes; atualize imports e testes do próprio módulo. |
| P2 | Parser BibTeX e utilitários de bibliografia sem dependência de UI | T0 | **[PAR: puros]** Pode rodar junto de P1; exportação final aguarda os tipos de blocos. |
| C1 | Ciclo de vida de sala e tipo público de sessão | T1 | **[SERIAL]** Primeiro defina `SalaSessao`, identidade e ICE que serão consumidos por voz e figuras. |
| C2 | Canal de transferência de figuras | T1 + contratos de sinalização de C1 | **[PAR: colaboração]** Pode rodar junto de C3 depois que os tipos compartilhados estiverem congelados; arquivos próprios. |
| C3 | Sinalização e mídia de voz WebRTC | C1 + contrato de mensagens de colaboração | **[PAR: colaboração]** Pode rodar junto de C2 depois do contrato; precisa de testes de pares/ICE próprios. |
| B1 | Tipos dos dados de bloco e interface dos renderizadores | T1 | **[SERIAL]** Definir a união de tipos dos blocos antes de migrar o registro. |
| B2 | Registro central e adaptadores de renderização | B1 | **[SERIAL]** O registro importa a maioria dos blocos; mantenha um responsável. |
| B3 | Módulos de blocos por família | B1 + contrato estável do registro | **[PAR: blocos]** Divida por arquivos/famílias sem compartilhar o mesmo registro ou arquivo. |
| R1 | Contratos de perfil e ativação do documento | B1 | **[SERIAL]** Defina entrada/saída comuns dos perfis. |
| R2 | Perfis por família (ITA, UNIP, tradução, prancha) | R1 | **[PAR: perfis]** Um agente por família e arquivos exclusivos. |
| U1 | Helpers de UI isolados (stats, controles, menus, mídia) | T0 e contratos consumidos por cada helper | **[PAR: UI isolada]** `inspetor-stats.mts`, `figura-controles.mts`, `painel-tabs.mts`, `navegador-paginas.mts`, `menus-barra.mts` e `tooltip-campos.mts` concluídos; `comodidades-campos.mts` em andamento no escopo U1f acima. |
| D1 | Diagnóstico local e seus consumidores | T0 | **[CONCLUÍDO]** `diagnostico.mts`, imports e testes de storage/evento. |
| U1d | Agrupamento por página e controles de referência | T0 | **[CONCLUÍDO]** `paginas-dos-blocos.mts` e `referencia-controles.mts` com teste novo; `listas.js`/`inspetor.js` liberados para P2. |
| U1e | Paleta de blocos e gestão de mídia | T0 | **[CONCLUÍDO]** `palette.ts` e `midia.ts`; consumidor `app.js` atualizado. |
| U1f | Ativador de perfis | T0 | **[CONCLUÍDO]** `ativacao.mts`; consumidor `app.js` atualizado. |
| R2b | Tradução local do resumo | T0 | **[EM ANDAMENTO]** `traducao-resumo.mts`; consumidor `inspetor.js`. |
| U2 | Inspetor, listas e persistência | B2 + R1 + T1 conforme o fluxo | **[PAR: UI de domínio]** Podem ser agentes separados depois de publicados os contratos; cada um fica no seu módulo e testes. |
| S1 | Estado central e ações/invariantes | B1 + contratos de documento | **[SERIAL]** Centraliza muitos consumidores; um agente por vez. |
| S2 | Edição, seleção e histórico | S1 + B1 | **[DEP]** Pode paralelizar com paginação somente após definir interfaces estáveis e manter arquivos/testes separados. |
| S3 | Paginação e medidas do documento | B1 + S1 | **[DEP]** Pode paralelizar com S2 após contrato; testes de layout/navegador próprios. |
| E1 | Exportação TeX/BibTeX e bibliografia final | B1 + P2 + R1 | **[DEP]** Conversores puros de BibTeX podem começar antes; geração completa espera modelo de bloco/perfil. |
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
- [ ] Definir tipos para mensagens de sinalização, identidade, estado da sala e
  configuração ICE.
- [ ] Converter `sala.js`, `voz.js` e `figuras.js` depois que esses contratos
  estiverem definidos.
- [ ] Tipar fronteiras não confiáveis como `unknown` e validar mensagens JSON
  recebidas antes de tratá-las como mensagens válidas.
- [ ] Verificar criação/entrada/saída de sala, reconexão, sincronização e chamada
  entre dois participantes; os testes atuais do editor não cobrem áudio WebRTC.
- [ ] Cobrir conexões com mais de dois participantes, encerramento de chamada,
  permissão de microfone negada e comportamento sem TURN, quando aplicável.
- [ ] Manter dependências vendorizadas e código gerado em JavaScript.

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
- [ ] Migrar `state.js` depois de mapear quem pode ler e alterar cada parte do
  estado; documentar ações e invariantes em vez de apenas tipar objetos mutáveis.
- [ ] Migrar paginação depois de tipar os contratos de bloco e documento; manter
  regras de layout testáveis fora do DOM quando possível.
- [ ] Preservar seleção, edição, undo/redo, paginação, arrastar e soltar e
  persistência nos testes de navegador.

### 6. Entrada da aplicação e exportação — [DEP: contratos anteriores; A1 por último]

- [ ] Tipar contratos de exportação e então migrar bibliografia, BibTeX e
  exportação TeX; verificar escaping e compatibilidade de documentos.
- [ ] Antes de migrar `app.js`, extrair coordenadores de domínio que já tenham
  interfaces estáveis (por exemplo, ciclo de vida de colaboração ou comandos de
  aplicação), sem criar novos singletons globais.
- [ ] Migrar `app.js` por último, quando as interfaces das áreas que coordena
  estiverem estáveis. Manter nele apenas composição e coordenação que realmente
  pertençam ao ponto de entrada.
- [ ] Atualizar imports e pontos de entrada para as extensões definitivas.
- [ ] Rodar a suíte completa de testes, typecheck, lint e build de produção.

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
