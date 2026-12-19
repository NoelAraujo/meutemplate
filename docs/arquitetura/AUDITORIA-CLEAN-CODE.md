# Auditoria de clean code — editor fora da área LaTeX/arquivos

**Data:** 2026-12-19
**Natureza:** auditoria somente leitura. Nenhum arquivo de produção foi alterado; o único arquivo criado é este documento.
**Base:** working tree da branch `main` com as alterações não commitadas do Claude (área LaTeX/arquivos/editor), o mockup em `docs/design/mockups/icones-coloridos/` e os arquivos novos de terceiros, todos preservados. Não houve commit, stash, reset, build ou deploy.

## Resumo executivo

A dívida principal não é sintática: é estrutural. O repositório tem 319 arquivos `.ts`/`.mts` de produção no frontend (78.282 linhas, sem contar testes) e 182 arquivos de teste; quase não há `TODO`, `FIXME` ou `@ts-ignore`, e as anotações `any` estão concentradas na paginação. O problema é que grandes fábricas de interface acumulam estado, DOM, eventos, regras de negócio e HTML no mesmo fechamento, enquanto as partes puras já extraídas (por exemplo `ui/figura-gerador.mts`, `ui/inspetor-folha.mts`) são justamente as que têm teste.

Os cinco candidatos de maior retorno são, nesta ordem de prioridade: `ui/inspetor.ts`, `ui/listas.ts`, a duplicação de `perfis/pretextuais-*.mts`, `paginar/capitulos.ts` e `app/colaboracao.ts`. O primeiro passo seguro recomendado é a extração dos helpers duplicados dos perfis pré-textuais para `perfis/pretextuais-comum.mts`, porque é código puro, coberto por 124 testes que passam hoje e não colide com a área do Claude. Em seguida, extrair os construtores de HTML de `ui/inspetor.ts` para `ui/inspetor-campos.mts`.

Há dois vazamentos reais de recursos em `ui/figura-gerador-painel.ts` (contexto WebGL e URLs de objeto) e um risco transversal de IDs não escapados em seletores CSS; estão registrados na seção 6, sem correção nesta rodada.

## 1. Metodologia

1. Li `AGENTS.md`, `docs/arquitetura/FILA-DE-TRABALHO.md`, `PLANO-OPEN-CORE.md` e `COLABORACAO-FLUXO-E-PENDENCIAS.md` para entender contratos, armadilhas e o que já está fora de escopo. Consultei também o histórico dos commits de revisão de hoje para confirmar quais arquivos já foram tratados.
2. Inventariei tamanho por arquivo, funções exportadas e internas, imports, contagem de importadores, chaves de `localStorage`, globais `window`, uso de `innerHTML`, listeners, tratamentos de erro e correspondência com testes.
3. Rodei ferramentas somente de leitura:

```
cd frontend
npx eslint .
npm run typecheck
node --test src/perfis/pretextuais-ita.test.mjs src/perfis/pretextuais-unip.test.mjs src/perfis/pretextuais-usp-ifsc.test.mjs src/perfis/pretextuais-tese-unifesp.test.mjs src/paginar.pos-textuais.test.mjs src/paginar.documento.test.mjs
```

Resultados:

- `npx eslint .`: 19 erros. Parte está na área em andamento do Claude (`latex/compilar-navegador.mts`, `latex/projeto-vivo.mts`, `svelte/src/componentes/ArvoreArquivos.svelte`) ou em `blocks/`; fora dela há erros pequenos listados na seção 6. Nada foi corrigido.
- `npm run typecheck`: na execução inicial falhou com 3 erros transitórios do trabalho em andamento (`ui/modo-latex-painel.ts` importando `latex-janela.mts`, apagado do working tree, e o uso de `marcadoresDosBlocos`). Uma reverificação ao final da auditoria passou, porque o trabalho em andamento avançou. Não é uma falha causada por esta auditoria.
- Testes Node direcionados: 124 passando, 0 falhas. Não rodei a suíte completa nem os testes de navegador.
- Buscas: não há `TODO`/`FIXME` reais (as ocorrências são a palavra "TODO" em português), não há `ts-ignore`/`@ts-expect-error` e há 6 usos de `as any` fora das áreas excluídas, 3 deles em `paginar/capitulos.ts`. As ~90 anotações `: any` fora das áreas excluídas concentram-se em `paginar/capitulos.ts` (33), `paginar/paginas.ts` (15) e `paginar/numeracao.ts` (14).
- Não rodei `npm run build` para não interferir no trabalho em andamento.

Limitações: `testes/` é local e os testes de navegador não foram executados. O caminho `testes/nuvem/modal-recursos.py` é citado em `ui/figura-gerador-painel.ts:708` e `docs/arquitetura/BLOCOS-DE-NUVEM.md:117`, mas não existe neste checkout; quem for validar a nuvem deve confirmar com o dono do ambiente. A suíte Node completa tem falhas pré-existentes conhecidas (seis) que não foram reavaliadas.

### Fora do escopo desta rodada (não tocar no plano de edição)

- `frontend/src/latex/**` em geral, exceto os pontos citados como dependência de leitura.
- `frontend/src/ui/modo-latex*`, `ui/persistencia.mts`, `ui/importar-latex-imagens.mts`, `ui/estrutura-modos.mts`.
- `frontend/src/blocks/**` e `frontend/src/constants.ts` quando a mudança for relacionada à área do Claude.
- `docs/design/mockups/**`.
- Clientes vendorizados/gerados: `frontend/vendor/**`, `frontend/src/cola/codec/webp-entry.js` e o template `frontend/src/ia/cli-python.mts`. O `cli-python.mts` é fonte de geração do `artbook.py` e tem regra própria de template; não é dívida de refatoração comum.
- Dados e textos de fonte única: `perfis/cursos-unip-localidades.mts`, `perfis/cursos.mts`, `ui/ribbon-icones.mts`, `ia/pasta-instrucoes.mts` e `ia/instrucoes.mts`. Mexer neles é decisão de dados/conteúdo, não de clean code.

## 2. Mapa dos módulos

### 2.1 Como o editor se monta

O caminho real é `editor.html` como template -> `svelte/src/componentes/EditorCompleto.svelte` -> `svelte/src/motor/editorCompleto.ts`. Este último monta os menus Svelte (que criam IDs como `#literal` e `#salvar-menu`) antes de importar `src/app.ts`. O `app.ts` é o ponto de composição: cria widgets, liga colaboração, persistência, perfis, folhas, lista, inspetor, editor e menu. O `app/estado.ts` é o estado compartilhado desses widgets e o `state.ts` é o estado de domínio (documento, seleção, undo/redo, persistência local). Essa separação já é melhor do que a de um `app.js` monolítico, mas ainda deixa o `app.ts` como um grande ponto de integração e `app/estado.ts` como um "saco de campos" sem tipos por área.

### 2.2 Mapa resumido

| Área / arquivo | Tamanho e papel | Acoplamento e testes |
| --- | --- | --- |
| `frontend/src/app.ts` | 1.389 linhas. Composição, boot, perfis, `renderizar` (689-856), inserção (1043), carregamento de documento, retrato e janela de nuvem. | Importa quase todo o editor e as áreas do Claude (`modo-latex-painel`, `persistencia`, `blocks`, `constants`). Sem teste unitário direto; coberto por E2E. |
| `frontend/src/state.ts` + `app/estado.ts` | 666 + 114 linhas. Documento global, seleção, undo/redo por snapshot JSON, observers, persistência local; estado de UI e widgets no `app/estado.ts`. | `state.ts` é importado por 41 módulos; `app/estado.ts` por 13. Testes indiretos em `projeto`, `cola/dados`, `revisoes`, `perfis/state` etc. |
| `frontend/src/ui/inspetor.ts` | 1.843 linhas. Fábrica `criarInspetor` (364-1842) com formulário de bloco, células de prancha, material, pré-textuais, referência, figuras, tradução, catálogos e delegação de eventos. | Depende diretamente de `state`, `estado`, `blocks/registry` e de cerca de 30 módulos de domínio. Sem teste unitário do arquivo; há testes para helpers já extraídos (`inspetor-folha`, `inspetor-lacunas`, `inspetor-stats`, `inspetor-imagem`, `figura-controles`, `referencia-controles`). |
| `frontend/src/ui/listas.ts` | 1.442 linhas. Fábrica `criarListasDeBlocos` (169-1442): lista de blocos/referências, sublistas de prancha, arrasto Sortable, reconciliação de DOM, plano de árvore. | Lê o estado e o DOM como fonte de verdade (`planoDaArvore`, 1262); integra `blocks/prancha`, `material`, `paginas-dos-blocos`. Sem teste unitário próprio. |
| `frontend/src/ui/figura-gerador-painel.ts` | 1.097 linhas. Wiring do diálogo de recursos (catálogo, formulário, prévia, inserção). A lógica pura já está em `figura-gerador.mts` (644), `figura-gerador-campos.ts` (701) e `figura-gerador-cena.ts` (279). | 22 `innerHTML`, `<style>` embutido, `esc` local duplicado, sem testes Node para o wiring; há testes para a lógica pura. |
| `frontend/src/ui/edicao-fluida.ts` | 859 linhas. Fábrica única de teclado, seleção, Enter/Backspace, Tab, menu "/", colagem e conversão entre blocos. | Depende de `state`, DOM, `atalhos-bloco` e `lista-niveis`. Sem teste unitário. |
| `frontend/src/ui/reguas-pagina.ts` | 832 linhas. Réguas e paquímetro sobrepostos às páginas; objeto `FolhaOverlay` com dezenas de campos e criação manual de DOM. | Isolado da paginação (não altera `.papel`). Sem teste unitário. |
| `frontend/src/paginar/capitulos.ts` | 608 linhas. `montarCapitulos` (129-608) transforma blocos em capítulos/fatias e monta páginas de referências e pré/pós-textuais dos perfis ITA, UNIP, UNIFESP e USP. | 33 anotações `any`, dois renderizadores internos (`montarFolhaTextoIta`, `montarFolhaPosTextual`) e ramificações por perfil. Coberto por `paginar.*.test.mjs`, `paginar.perfis-academicos` etc., mas sem teste unitário do arquivo. |
| `frontend/src/perfis/pretextuais-*.mts` | HTML: ITA 679, UNIP 460, USP 510, Tese UNIFESP 445, Tese ITA 357. Há ainda os espelhos `*-tex.mts`. | Cinco cópias de `editavel` e `autoresEditaveis`, quatro de `itemSumario`, cópias de `fichaCatalografica`, `linhas`, `paginasDeLista` e `htmlCodigoLista`. Testes por perfil existem e passam. |
| `frontend/src/app/colaboracao.ts` | 979 linhas. Fábrica `criarColaboracao` (82-959): sala WebRTC, awareness, cursores, undo compartilhado, IME, estrutura, figuras P2P, status, botões e API de teste. | Depende de `Y` vendorizado, `cola/*`, `state`, `estado`, DOM e `persistencia`. Sem teste unitário; E2E de `testes/cola-*`. |
| `frontend/src/ui/empilhar-pretextuais.mts` | 559 linhas. Preferência e empilhamento visual de pré/pós-textuais e capítulos. | Apesar de `.mts`, tem efeitos de DOM e `localStorage` na importação; é usado também por `ui/modo-latex-painel.ts` (área do Claude). Testes existem com DOM falso. |
| `frontend/src/ui/ambientes/motor.js` + `frontend/fundo-webgl.js` | 2.280 + 577 linhas. Motor de fundos animados em canvas/WebGL. | NÃO é legado nem código morto: é carregado por import dinâmico em `ui/ambientes/painel.ts:64` e usado também em `mockup-fundo.html`. Sem teste automatizado próprio. |
| `frontend/svelte/src/motor/adapterVanilla.ts` | 522 linhas. Ponte do protótipo Svelte para o motor Vanilla; reimplementa `preencherColuna` (80) e desenho de folhas que existem em `src/app/folhas.ts:341`. | Muitos `any`; usado pelo store Svelte e pelo modal de projetos. Decidir dono antes de unificar. |
| Vendor/gerado/dados | `cola/codec/webp-entry.js` (3.034), `ia/cli-python.mts` (3.148), `perfis/cursos-unip-localidades.mts` (1.943), `ia/pasta-instrucoes.mts` (685), `ia/instrucoes.mts` (581), `ui/ribbon-icones.mts` (246, com linhas muito longas). | Não refatorar como se fossem lógica comum. |

### 2.3 Dívidas transversais

1. **Fábricas que capturam DOM, estado e eventos.** `criarInspetor`, `criarListasDeBlocos`, `criarEdicaoFluida`, `criarColaboracao` e `criarReguasDePagina` são funções gigantes com centenas de linhas e muitos fechamentos. O motivo é histórico: cada uma junta o dono do estado, o desenho e o comportamento. O padrão que já funciona no repositório é separar a lógica pura em `.mts` testável (ex.: `figura-gerador.mts`) e deixar o `.ts` como wiring.
2. **HTML em strings.** O inspetor, a lista, o painel de figuras e os perfis montam HTML por template literal. A maior parte escapa com `esc`/`escapar`, mas há várias cópias locais do helper de escape (`perfis/pretextuais-*.mts`, `ui/figura-gerador-painel.ts`, `paginar/capitulos.ts`) e a convenção de qual helper usar não está uniforme.
3. **Estado global e contratos implícitos.** `state.doc` é mutado por muitos módulos; `app/estado.ts` reúne dezenas de campos de UI. O `window.__artbook`, `window.__artbookCollab` e as chaves `artbook-*` são contratos de teste/debug que não podem ser quebrados por um refactor de fachada.
4. **DOM como fonte de verdade no arrasto.** `planoDaArvore` lê a árvore renderizada para decidir o novo documento. Isso mistura regra de negócio com marcação e é o principal motivo de não haver teste unitário da lista.
5. **Cobertura concentrada no puro.** Os módulos de lógica já extraídos têm teste Node; os wiring e fábricas grandes não. O caminho seguro é sempre "extrair o puro, testar, depois mexer no wiring".
6. **Convivência de `.mts` e `.ts`.** O `.mts` nem sempre é puro (ex.: `ui/empilhar-pretextuais.mts` tem efeitos de importação). Ao extrair, preservar a convenção e o alerta do `AGENTS.md` sobre `.mjs`/`.js`.
7. **Lint e typecheck têm baseline instável por causa do trabalho em andamento.** Na varredura o `typecheck` falhou por arquivos do Claude; na reverificação final passou. O `eslint` tem 19 erros, a maioria na área do Claude, alguns antigos e pequenos fora dela. Ambos devem ser parte do critério de aceite depois que a árvore ficar consistente.

## 3. Lista priorizada (top 10)

A ordem da tabela é a ordem de prioridade de **valor de refatoração**, não necessariamente a ordem de execução; a ordem de execução sugerida está na seção 5.

| # | Alvo | Evidência principal | Impacto | Risco | Esforço | Pode agora? |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `ui/inspetor.ts` | `criarInspetor` 364-1842; `htmlDoBloco` 795-1168; clique 1523 em diante; sem teste do arquivo. | Alto: todo campo, tipo de bloco e painel passa por aqui. | Alto: foco, cursor, eventos e ordem de desenho. | L | Sim; não altera arquivos de `blocks/`/`constants`. |
| 2 | `ui/listas.ts` | Fábrica 169-1442; `planoDaArvore` 1262 lê DOM; `ligarArrasto` 1160; 16 listeners. | Alto: arrasto, seleção, prancha e estrutura do livro. | Alto: Sortable, foco e reconciliação de DOM. | L | Sim. |
| 3 | `perfis/pretextuais-*.mts` | 5 `editavel`, 5 `autoresEditaveis`, 4 `itemSumario`; duplicação também em `*-tex.mts`. | Médio: manutenção dos modelos e risco de divergência entre perfis. | Baixo/Médio: código puro e muito coberto. | M | Sim; área sem trabalho do Claude. |
| 4 | `paginar/capitulos.ts` | `montarCapitulos` 129-608; 33 `any`; `montarFolhaTextoIta`/`montarFolhaPosTextual` internos. | Médio-Alto: paginação de perfis e páginas geradas. | Alto: saída de paginação e contratos de perfis. | L | Sim, mas sem tocar em `paginar.ts` e demais arquivos já revisados. |
| 5 | `app/colaboracao.ts` | Fábrica 82-959; IME, awareness, sala, botões e API de teste no mesmo lugar; sem teste unitário. | Alto: edição remota, estado da sala e UX. | Alto: WebRTC/Yjs, eventos assíncronos e E2E frágil. | L | Sim, com E2E de `testes/cola-*` antes/depois. |
| 6 | `app.ts` | `renderizar` 689-856; boot 1277-1388; estado de módulo e 60+ imports. | Alto: todo o boot e todo desenho do editor. | Muito alto: ordem de efeitos e integração com a área do Claude. | L | Não: deixar para depois do Claude. |
| 7 | `state.ts` + `app/estado.ts` | `doc`/`selecao` globais; snapshot JSON (91); 41 e 13 importadores; vários contratos de teste. | Alto: domínio inteiro. | Muito alto: regressão ampla e concorrência com o trabalho em andamento. | L | Depois do Claude e com testes de caracterização. |
| 8 | `ui/figura-gerador-painel.ts` | 1.097 linhas de wiring; `<style>` embutido; `esc` local; vazamentos em 852-880. | Médio: painel de nuvem e inserção de figuras. | Médio: fluxo assíncrono e rede. | M | Sim. |
| 9 | `ui/edicao-fluida.ts` | Fábrica 81-859; teclado, seleção e conversão de blocos sem teste unitário. | Alto: digitação e estrutura do texto. | Alto: comportamento de edição e foco. | L | Sim, mas depois de 1/2. |
| 10 | `ui/reguas-pagina.ts` | `FolhaOverlay` 62; `criarFolhaOverlay` 302; `atualizarAgora` 448; sem teste. | Baixo: recurso visual isolado. | Médio: geometria e medição. | M | Sim, baixa prioridade. |

## 4. Plano concreto por candidato

### 1. `frontend/src/ui/inspetor.ts` (P1)

**Evidência.** O arquivo tem 1.843 linhas. A fábrica `criarInspetor` começa em 364 e termina em 1842; `htmlDoBloco` ocupa 795-1168 e mistura cabeçalho, material, folha de atividade, pré-textuais, catálogos, prancha, figuras, referências e tradução. Os listeners de `click`, `change`, `input` e `mousedown` estão em blocos grandes (por exemplo `click` em 1523 e `change` em 1733), com `if/return` em cadeia. Os helpers já extraídos (`inspetor-folha`, `inspetor-lacunas`, `inspetor-stats`, `inspetor-imagem`, `figura-controles`, `referencia-controles`) mostram que a casa já aceita esse padrão.

**Plano em passos pequenos.**

1. **Testes de caracterização dos helpers puros.** Criar `ui/inspetor-campos.test.mjs` (ou ampliar os testes existentes) para as funções que serão movidas. Cobrir: campo texto/área/escolha/alternância/arquivo, campo de modelos, definição de campos por tipo, célula de prancha, catálogo e opções do catálogo. Usar o DOM falso de `src/test-dom.mts` quando houver DOM.
2. **Extrair os construtores de HTML puros para `ui/inspetor-campos.mts`.** Mover `campoHTML`, `campoModelos`, `rotuloDoCampo`, `camposDaCelula`, `camposDoFormulario`, `htmlDaCelula`, `htmlDaConfiguracaoGrafico`, `desenhoDoModelo`, `avisoDoModeloDaPrancha`, `usaUmaColuna`, `campoColuna` e `ajudaEtiquetas`. Quando dependerem de estado do fechamento, passar um contexto mínimo tipado (`{ abertos, definicao, estado }`) em vez de importar globais. Manter a mesma assinatura pública do inspetor.
3. **Extrair o corpo de `htmlDoBloco` em blocos de seção:** `ui/inspetor-material.mts` (papel/grupo/botões de grupo), `ui/inspetor-prancha.mts` (modelo, células, aviso), `ui/inspetor-pretextuais.mts` (catálogos e listas ITA/UNIP), `ui/inspetor-referencia.ts` (parte que depende do DOM de referência). O `htmlDoBloco` remanescente deve apenas concatenar seções e decidir a ordem.
4. **Extrair o wiring da figura:** `ui/inspetor-figura.ts` com `cargasDaFigura`, `buscandoFigura`, `alvoDaFigura`, `buscarFigurasDaEquacao`, `aplicarAcaoDeFigura` e `repintarCaixaDaFigura`. Manter o cache e a condição de corrida atuais.
5. **Separar a delegação de eventos:** criar `ui/inspetor-eventos.ts` com funções `aoClicarNoInspetor`, `aoMudarNoInspetor`, `aoDigitarNoInspetor` e helper comum de alvo. O `criarInspetor` registra os listeners e passa um contexto explícito (`estado`, `desenhar`, `redesenhar`, `celulaPrancha`, `aoEscolherImagem` etc.).
6. **Reduzir a fábrica a orquestração.** `ui/inspetor.ts` fica com `criarInspetor`, estado local do painel (cache de imagem, abertos), `desenhar` e a ligação dos listeners. Alvo: menos de 400 linhas no arquivo; nenhum helper de HTML de bloco mora nele.

**Testes e critério de aceite.**

- Os 124 testes direcionados de perfis/paginação continuam passando; o teste Node novo das funções puras passa.
- E2E de campo/inspetor (`testes/check-campo.py`, `testes/perfis/browser_flow.py`, `testes/reconstrucao-svelte/testes-isolados.py`) sem regressão.
- Comportamentos manuais preservados: digitar em campo não reconstrói o painel; mudar seleção reconstrói; `artbook:documento-renderizado` atualiza lacunas sem perder foco; ações de material, grupo, prancha, referência, figura e tradução continuam disparando os mesmos eventos e gravações.
- `npx eslint` nos arquivos tocados sem erro; `npm run typecheck` sem novos erros (quando a árvore do Claude estiver consistente).
- Não alterar exports consumidos por outros módulos (`opcoesDoCatalogo`, `sincronizarCatalogos`, `limparCatalogosIncompativeis`, `htmlDoCatalogoDeCursos`).

**Não tocar neste passo.** `blocks/registry.ts`, `constants.ts`, `material.mts`, `ui/inspetor-folha.mts` e a ordem de `buscarFigurasDaEquacao`/redesenho (são contratos de foco e concorrência).

### 2. `frontend/src/ui/listas.ts` (P1)

**Evidência.** A fábrica ocupa 169-1442. `desenharSemMedida` (256) e `ligarArrasto` (1160) convivem com renderização, reconciliação de DOM e 16 listeners. `planoDaArvore` (1262) lê `li` e `ol.prancha-filhos` do DOM para montar o documento, e ainda chama `st.novoIdBloco`. Não há `ui/listas*.test.mjs`.

**Plano.** Primeiro separar o puro do DOM, sem mudar o comportamento do arrasto:

1. Criar `ui/listas-plano.mts` com o núcleo de `planoDaArvore` na forma `planejarArvore({ blocos, arvore, selecao, novosIds })`. A árvore entra como dados (ids de blocos, linhas, hierarquia), não como `HTMLElement`. Levar para lá `reordenarLocal`, `subirEscada`, `idSeguido` e a conversão de célula em bloco. `ui/listas.ts` coleta a árvore do DOM e chama a função pura.
2. Criar `ui/listas-render.ts` com `grupoDePagina`, `linhaDeBloco`, `linhaDeCelula`, `marcaMaterial` e `resumoDaLinha` (funções que produzem `HTMLElement` ou HTML), mantendo o uso de `esc`.
3. Deixar `ui/listas.ts` com `criarListasDeBlocos`, sincronização/acordeão, `ligarArrasto` e a ponte com `Sortable`. Em uma segunda etapa, separar `ui/listas-arrasto.ts` se o acoplamento com `Sortable` continuar grande.
4. Corrigir de passagem os seletores com ID interpolado (ver seção 6.2) usando `CSS.escape` nos pontos de `listas.ts`, sem mudar o formato dos `data-*`.

**Testes e critério de aceite.**

- Novo `ui/listas-plano.test.mjs` cobrindo: reordenação simples, reordenação com referências no fim, conversão de célula em bloco(s), movimento de célula entre pranchas, remoção de linha da prancha, subida de escada de modelo, seleção final e `idSeguido`. Pode usar dados sintéticos, sem DOM.
- Testes existentes de paginação/perfis continuam verdes; E2E de arrasto (`testes/cola-estrutura-browser.py` e outros que exercitam `#lista-blocos`) sem regressão.
- `criarListasDeBlocos` mantém a API pública devolvida (`desenhar`, `atualizarSelecao`, `ligarArrasto`, `estaArrastando`).
- Sem mudança no conjunto de opções passadas ao `Sortable` nem na ordem dos eventos `onStart/onChange/onEnd`.

**Não tocar.** `blocks/prancha.mts` (área do Claude), `ui/paginas-dos-blocos.mts` e o comportamento de `Sortable` na primeira extração. A lista não deve passar a importar `app/estado.ts` (ela já recebe dependências por parâmetro).

### 3. `frontend/src/perfis/pretextuais-*.mts` (P1)

**Evidência.** Há cinco `editavel` (ITA 79, UNIP 96, USP 72, Tese UNIFESP 48, Tese ITA 60), cinco `autoresEditaveis` (ITA 91, UNIP 192, USP 90, Tese UNIFESP 71, Tese ITA 78), quatro `itemSumario` (ITA 101, USP 209, Tese UNIFESP 111, Tese ITA 103) e cópias de `fichaCatalografica`, `linhas`, `paginasDeLista` e `htmlCodigoLista`. Os testes por perfil existem (`perfis/pretextuais-ita.test.mjs`, `-unip`, `-usp-ifsc`, `-tese-unifesp` etc.) e 124 casos passaram nesta auditoria. As diferenças são pequenas, mas reais: ITA aceita itálico em campos de texto corrido e atributos extras; UNIP usa o rótulo "aluno" e classes próprias; USP e UNIFESP têm regras de `unica`/`tag` e texto de botão diferentes.

**Plano.** Começar pelo subconjunto de menor risco e maior repetição:

1. Criar `perfis/pretextuais-comum.mts` com versões configuráveis de `editavel`, `autoresEditaveis` e `itemSumario`. Em vez de unificar "na marra", a API recebe opções explícitas: `rotuloAutor`, `classeExtra`, `aceitaItalico`, `camposComItalico`, `atributos`, `aoRemover`. O HTML produzido deve ser byte a byte o mesmo dos testes atuais.
2. Migrar primeiro `editavel` e `autoresEditaveis` nos cinco arquivos. Rodar os testes de cada perfil após cada arquivo. Corrigir os resíduos que o lint já acusa (`linhaUnica` em `pretextuais-tese-ita.mts:58` e `pretextuais-tese-unifesp.mts:46`).
3. Migrar `itemSumario` e `paginasDeLista`, que são repetidamente idênticos. Depois avaliar `htmlCodigoLista` e `tabelaEditavelLista`.
4. Em etapa separada, aplicar o mesmo exercício aos `*-tex.mts` (`linhas`, `fichaCatalografica`, `folhaDeAprovacao`, `resumoEstruturado`), criando `perfis/pretextuais-tex-comum.mts`. Não misturar TeX com HTML no mesmo módulo.
5. Parar antes de `perfis/pretextuais-ita-folhas.mts` (área sensível de layout ITA e de `texto-em-folhas`).

**Testes e critério de aceite.**

- Todos os testes de `perfis/pretextuais-*` continuam passando sem alteração de expectativa.
- Novo `perfis/pretextuais-comum.test.mjs` para as opções de cada variante (incluindo plural de autores, limite de 5, botão desabilitado e itálico).
- `npx eslint` sem os erros de variáveis não usadas nesses arquivos.
- Nenhum arquivo `*-tex.mts` ou `perfis/cursos` é alterado nesta fase.

### 4. `frontend/src/paginar/capitulos.ts` (P2)

**Evidência.** `montarCapitulos` ocupa 129-608. O tipo de entrada é `any` e o retorno é `any[]`; `blocoTemConteudo` e `linhaDaReferencia` também usam `any`. Há dois renderizadores definidos dentro da função (`montarFolhaTextoIta`, 362, e `montarFolhaPosTextual`, 413) e cópias locais de `escHtml`. O arquivo não foi tocado no commit de revisão de paginação de hoje; `paginar.ts` foi. É coberto por testes de documento, frente/verso, pós-textuais e perfis acadêmicos.

**Plano.** Não reescrever `paginar.ts`. Isolar e tipar este arquivo:

1. Criar tipos intermediários no próprio `capitulos.ts` ou em `paginar/capitulos-tipos.mts`: `BlocoDeCapitulo` (a partir de `BlocoEstado`), `ContextoDeMontagem` (registry, ctx, contadorNotas, refsCitadas, citacoes, numerosCitacao, estiloCitacao, rotulos, composicao, colunaDoGrupo, fluxoEntreColunas), `CapituloMontado` e `PaginaMontada`. Começar pelos pontos de entrada e saída; `any` interno pode cair aos poucos.
2. Extrair `montarFolhaTextoIta` e `marcaCorrenteIta` para `paginar/folhas-ita.ts`; `montarFolhaPosTextual` para `paginar/folhas-pos-textuais.ts`. Passar dependências explícitas em vez de fechamento.
3. Extrair `blocoTemConteudo`, `documentoTemConteudo`, `frenteVersoAtivo`, `linhaDaReferencia` e `PERFIS_ACADEMICOS` para um módulo de regras (`paginar/regras-capitulos.mts`) ou manter os exports atuais como fachada.
4. Deixar `montarCapitulos` como orquestrador (alvo: menos de 150 linhas), chamando construtores de capítulo, referências, pré-textuais e pós-textuais. Trocar os três `as any` de `def.fatias(...)` pelo tipo `Fatia` já existente em `paginar/tipos.ts` (o registry de blocos declara o que cada tipo devolve; ver `blocks/registry/comum.ts`).
5. Só então substituir os `any` restantes com tipos estruturais e testes de tipo; não é necessário tipar tudo de uma vez.

**Testes e critério de aceite.**

- `node --test` dos testes de paginação que já tocam `montarCapitulos` (`paginar.documento`, `paginar.perfis-academicos`, `paginar.pos-textuais`, `paginar.frente-verso` e correlatos) sem mudança de saída.
- Novos testes unitários para os helpers extraídos: `blocoTemConteudo` (campos vazios/metadados), `linhaDaReferencia` (quatro estilos) e `frenteVersoAtivo` (perfis ligados/desligados).
- `npx eslint` sem erro no arquivo; `npm run typecheck` sem novo erro (com a ressalva do trabalho do Claude).
- Nenhuma alteração em `paginar.ts`, `paginar/medidas.ts`, `paginar/fatias.ts` ou `paginar/paginas.ts` nesta rodada.

### 5. `frontend/src/app/colaboracao.ts` (P2)

**Evidência.** A fábrica `criarColaboracao` ocupa 82-959 e junta: status (`atualizarStatusColaboracao`, 83), undo compartilhado (120), hidratação (136), publicação de estrutura (244), pos-textual (258-409), movimento (410), publicação de campo (425), cursores (436-503), IME (513-571), sala (601-706), convite (707-797), saída (798), API de teste e botões (915-959). Há duas anotações `any`, uma delas `performance as any` em 881. `$` sem checagem aparece em 933-938. Os testes de browser em `testes/cola-navegador.py`, `cola-estrutura-browser.py`, `cola-campos.py`, `cola-ime-*.py` e `testes/teste-titulo-sync-e-link.py` são a rede de segurança.

**Plano.**

1. Congelar o contrato externo: `window.__artbookCollab` e o objeto devolvido por `criarColaboracao` devem manter os mesmos métodos e campos. Criar um teste Node (com Y.Doc real, sem WebRTC) para os helpers puros de awareness/estrutura usando transporte simulado; os de browser continuam cobrindo o resto.
2. Extrair `app/colaboracao-sala.ts` (iniciar, criar, entrar, sair, convite) recebendo `DepsDaColaboracao` e o estado compartilhado. Manter as mesmas chamadas de `renderizar`, `avisoRapido` e `registrarDiagnostico` na mesma ordem.
3. Extrair `app/colaboracao-ime.ts` (iniciar/finalizar composição), `app/colaboracao-awareness.ts` (publicar cursor, atualizar cursores remotos) e `app/colaboracao-estrutura.ts` (inserir/mover/pos-textual).
4. Extrair `app/colaboracao-status.ts` e `app/colaboracao-botoes.ts`. Trocar os `$` sem guarda por um helper que falhe com mensagem nomeando o ID ou por `document.getElementById` com retorno explícito; não capturar erro em silêncio.
5. Deixar `app/colaboracao.ts` como fiação dos módulos, com menos de 250 linhas, e manter a publicação de `window.__artbookCollab` em um único lugar (`app/colaboracao-api.ts`), não em dois (hoje há atribuição em 692 e em 911).
6. Tipar `evento: { tipo: string; [campo: string]: any }` em 572 e o `performance.memory` em 881 com interfaces locais.

**Testes e critério de aceite.**

- E2E de colaboração existentes passando (ou, se o ambiente não tiver WebRTC, os mesmos testes que já rodam na máquina).
- Testes Node novos para `publicarCursorColaborativo`/`atualizarCursoresRemotos` (com `awareness` falso) e para a composição IME.
- Nenhuma mudança em `window.__artbookCollab`, nas rotas, nos eventos de diagnóstico ou na ordem em que o estado local é aplicado.
- Nenhum novo listener global sem `AbortSignal`/limpeza quando houver ciclo de sala.

### 6. `frontend/src/app.ts` (P3; depois do Claude)

**Evidência.** `renderizar` (689-856) tem 168 linhas e mistura normalização de documento, composição, diagnóstico, paginação, decisão de prévia, desenho de folhas, restauração de âncora, lista, inspetor, salvamento, imagens, TikZ, revisões e evento final. O `boot` (1277-1388) também é um bloco único. Há cerca de 30 variáveis de módulo e `window.__artbook`/`window.__artbookPerfisDiagnostico` como contrato de teste.

**Por que fica para depois.** O `app.ts` é o ponto onde `iniciarModoLatex` (entrada 88, chamada 1377), `persistencia`, `blocks/` e `constants.ts` se encontram; são justamente os arquivos que o Claude pode alterar para a área de arquivos/editor. Refatorar antes aumenta o conflito sem ganho imediato.

**Plano (quando liberar).**

1. Criar `app/renderizar.ts` com uma fábrica `criarRenderizador(deps)` e separar fases puras/observáveis: `prepararDocumentoParaDesenho` (normalização de prancha/tabela), `paginarDocumento`, `aplicarResultadoNaTela`, `sincronizarPainéis`. Manter a ordem exata atual e o retorno booleano de `renderizar` (usado por `definirAtualizadorDaInterface`).
2. Extrair `app/boot.ts` com a sequência de boot (carregar CUDA, estado, perfis, fontes, matemática, retrato, persistência, mídia, nuvem, LaTeX) e deixar `app.ts` como composição.
3. Extrair `app/perfil.ts` (`prepararEstilosDoPerfil`, `ativarPerfil`, `fixarPerfilNaTela`, `sincronizarOpcoesDoEstilo`) e `app/insercao.ts` (`inserirNaFolha`).
4. Manter `window.__artbook`, `window.__artbookPerfisDiagnostico`, `estado.tela` e os eventos `artbook:documento-renderizado` idênticos.

**Testes e critério de aceite.** E2E de boot e perfis (`testes/perfis/browser_flow.py`, `testes/retrato-app.py`, `testes/reconstrucao-svelte/testes-isolados.py`) passando; `renderizar` abaixo de 100 linhas; `app.ts` abaixo de 500 linhas; nenhum novo import circular; nenhuma mudança na ordem de `document.dispatchEvent`, `st.agendarSalvar`, `agendarAutoSalvar`, `imagens.observarImagens` e `tikzAutomatico.verificar`.

### 7. `frontend/src/state.ts` + `frontend/src/app/estado.ts` (P3)

**Evidência.** `state.ts` mantém `doc` mutável (60), `selecao` (81), undo/redo por `JSON.stringify` (91), observadores e persistência local; é importado por 41 módulos. `app/estado.ts` guarda campos de UI, widgets, sala, imagens e render; é importado por 13 módulos e tem `location.search` na importação (114).

**Plano conservador.** Não tentar substituir o singleton. Primeiro criar caracterização:

1. Novo `state-historico.test.mjs` provando `checkpoint`, `undo`, `redo`, `semHistorico`, restauração de fonte e limite da pilha nos mesmos moldes atuais.
2. Extrair apenas o motor de histórico para `state-historico.mts` (funções puras recebendo `snapshot` e `aplicar`), mantendo `state.ts` como fachada com os mesmos exports. `state.ts` continua dono do documento.
3. Só depois avaliar extração de persistência (`salvar`, `textoSalvo`, `agendarSalvar`, `carregar`) para `state-persistencia.mts`. Chaves de `localStorage` não podem mudar (ver T3 da fila).
4. Em `app/estado.ts`, apenas adicionar interfaces por área e remover campos que tenham um único consumidor; não redistribuir o estado em vários singletons novos.

**Testes e critério de aceite.** Todos os testes que usam `state` indiretamente (projeto, cola/dados, revisões, perfis/state, tikz) sem regressão; novos testes de histórico; API exportada igual; nenhuma mudança de chave de armazenamento.

### 8. `frontend/src/ui/figura-gerador-painel.ts` (P2)

**Evidência.** 1.097 linhas de wiring; o diálogo é montado com `innerHTML` e um bloco `<style>` embutido (257); `esc` local (83); `let alvo` gera erro de lint (163); estado assíncrono e prévia em `desenharPrevia` (852) com vazamentos descritos na seção 6.1. A lógica pura já está separada em `figura-gerador.mts`, `figura-gerador-campos.ts` e `figura-gerador-cena.ts`.

**Plano.** Primeiro corrigir os vazamentos em um PR pequeno (destruir o visualizador anterior em `desenharPrevia`; guardar e revogar o `objectURL` da prévia). Depois:

1. Extrair o markup/estrutura do diálogo para `ui/figura-gerador-dialogo.ts` (`montarDialogo`, `mostrarInicial`), ou substituir por componente Svelte com estilo escopado em `@layer componentes`, conforme `AGENTS.md`. Enquanto não houver componente, manter o CSS em arquivo de camada, não em `<style>` dentro de string.
2. Extrair o fluxo de prévia/inserção para `ui/figura-gerador-previa.ts`; `criarGeradorDeFiguras` fica com ciclo de vida do diálogo, catálogo e ligação com o botão.
3. Trocar `esc` local por `import { esc } from '../esc.ts'` e remover o `esc` não usado em `figura-gerador.mts:24`.
4. Opcional: usar `Dialogo`/`Modal` existente em Svelte como alvo final, sem misturar com a migração da área do Claude.

**Testes e critério de aceite.** Testes Node da lógica pura continuam verdes; teste de fumaça de diálogo (abrir, filtrar, escolher, prévia, inserir, fechar) no navegador; `esc` único; lint sem erro; nenhum contexto WebGL/`objectURL` antigo vivo após trocar de prévia (pode ser coberto com `createObjectURL`/`revokeObjectURL` mockados em teste unitário).

### 9. `frontend/src/ui/edicao-fluida.ts` (P2, depois de 1/2)

**Evidência.** Fábrica 81-859; 11 listeners; casos de Enter/Backspace/Delete/Tab/listas/menu/colagem interligados a `atalhos-bloco.mts`, `blocks/lista-niveis.mts`, `editar.ts` e `inserter-inline.ts`. Sem teste unitário do arquivo. Não convém reescrever teclado sem caracterização.

**Plano.** Começar pelo que é puro ou quase:

1. Extrair `ui/edicao-fluida-paragrafo.ts` com `dividirTexto`, `juntarTextos`, `fimDoBloco`, `partesDoParagrafo` (funções de texto, sem DOM) e cobrir com os testes de `atalhos-bloco`/`lista-niveis` existentes.
2. Extrair `ui/edicao-fluida-menu.ts` (abrir/fechar/escolher item do menu "/") e `ui/edicao-fluida-colagem.ts` (tratamento de texto colado), deixando o listener global na fábrica.
3. Só depois separar o posicionamento/foco em `ui/edicao-fluida-dominio.ts` (seleção de `Range`, `Ponto`, fragmentos).
4. Não mover `editar.ts` nem `inserter-inline.ts` no mesmo passo; eles são a base de seleção e edição.

**Testes e critério de aceite.** Testes novos de texto puro; E2E de digitação/estrutura (se existirem no ambiente) e os testes da área de edição; sem alterar os atalhos existentes; `criarEdicaoFluida` mantém a assinatura.

### 10. `frontend/src/ui/reguas-pagina.ts` (P3, baixa prioridade)

**Evidência.** `FolhaOverlay` (62) tem dezenas de campos e é construído manualmente em `criarFolhaOverlay` (302); `atualizarAgora` (448) mede e projeta tudo. Sem teste unitário. O recurso é isolado e não interfere em paginação/impressão (comentário do módulo), o que torna a extração segura, mas o ganho é menor.

**Plano.** Extrair `ui/reguas-metricas.mts` (conversão cm/mm, formatação, posições de marcas e de projeção) e testar sem DOM. Depois quebrar `criarFolhaOverlay` em `criarReguaHorizontal`, `criarReguaVertical`, `criarProjecoes` e `criarPaquimetro`, mantendo a mesma estrutura de nós. Só no fim avaliar trocar o objeto único do overlay por um tipo menor. **Aceite:** testes das métricas; nenhuma mudança visual nas réguas; `npx eslint` sem erro; sem tocar em CSS nesta etapa.

## 5. Ordem sugerida de execução

| Fase | Itens | Dependência do Claude | Observação |
| --- | --- | --- | --- |
| 0 — preparação segura | 3 (perfis pré-textuais) e 8 (vazamentos do painel de figuras) | Nenhuma | Primeiro PR recomendado: `perfis/pretextuais-comum.mts` para `editavel`/`autoresEditaveis`. É puro, teste já existe, não toca em área do Claude e elimina cópias e erros de lint. |
| 1 — maior retorno, sem Claude | 1 (inspetor) e 2 (listas) | Nenhuma para os arquivos-alvo | Começar pela extração de funções puras e testes; a delegação de eventos e o DOM vêm depois. |
| 2 — domínio e UI de apoio | 4 (capítulos), 5 (colaboração), 9 (edição fluida), 10 (réguas) | Nenhuma para os arquivos-alvo | `capitulos.ts` e `colaboracao.ts` pedem E2E antes/depois. `ui/edicao-fluida` depende de `listas` e `inspetor` estáveis para não misturar regressões. |
| 3 — depois do Claude | 6 (`app.ts`) e 7 (`state.ts`/`app/estado.ts`) | Alta | O `app.ts` integra `modo-latex`/`persistencia`/`blocks`; `state`/`estado` são base de tudo. Só depois de a árvore do Claude estar commitada e de os testes existentes estarem verdes. |
| 4 — decisões de produto | `svelte/src/motor/adapterVanilla.ts`, `ui/ambientes/motor.js` | Não é do Claude | Primeiro decidir se o adaptador Svelte continua sendo o caminho; não unificar renderização por conta própria. |

**Pode ser feito sem depender do Claude:** itens 1, 2, 3, 4, 5, 8, 9 e 10, desde que não se alterem `blocks/**`, `constants.ts`, `ui/modo-latex*`, `persistencia.mts`, `estrutura-modos` ou `importar-latex-imagens`. **Fica para depois:** 6 e 7 e qualquer mudança no `adapterVanilla`/motor de fundos.

## 6. Bugs e riscos encontrados incidentalmente

Não corrigi nada. Os itens abaixo têm caminho e linha para triagem.

### 6.1 Vazamentos reais no painel de figuras

1. **Contexto WebGL/visualizador antigo não é destruído ao trocar a prévia.** Em `frontend/src/ui/figura-gerador-painel.ts:852-861`, `desenharPrevia` faz `visualizador = criarVisualizador3D()` sem chamar `destruirVisualizador()`. O `destruirVisualizador` só é chamado em `abrirDetalhe` (por volta de 572), ao fechar o diálogo (474) e ao voltar ao inicial; o comentário em 472-481 registra que não destruir o palco WebGL foi um vazamento real. Trocar parâmetros de um recurso 3D, ou ir de 3D para imagem/tabela, deixa o contexto anterior vivo até fechar o diálogo. Sugestão: chamar `destruirVisualizador()` no início de `desenharPrevia` (ou antes de criar um novo visualizador) e cobrir a troca de prévia em teste de fumaça.
2. **`objectURL` da prévia de imagem nunca é revogado.** Em `ui/figura-gerador-painel.ts:878-880`, `URL.createObjectURL(atual.imagem)` vai para o `src` do `img`; o único `revokeObjectURL` do arquivo (149) é do SVG temporário de rasterização. Cada prévia nova deixa um Blob URL vivo até a página ser descarregada. Sugestão: guardar a URL da prévia e revogá-la ao substituir o conteúdo, ao voltar ao inicial e ao fechar o diálogo.

### 6.2 IDs interpolados em seletores CSS sem `CSS.escape`

O schema de bloco exige apenas `i: { type: 'string', minLength: 1 }` (`frontend/src/ia/schema.mts:199`) e `state.ts:632` só verifica `typeof id === 'string'`. Um projeto importado com ID contendo aspas, colchete ou barra pode fazer `querySelector` lançar `SyntaxError` e derrubar a seleção/rolagem. Já há usos corretos com `CSS.escape` (ex.: `app.ts:673`, `ui/arrastar-blocos.ts:155`), mas há vários pontos sem escape:

- `ui/listas.ts:585`, `ui/listas.ts:1424-1425`, `ui/listas.ts:1431`.
- `app.ts:605`, `app.ts:1084-1096` (e `app.ts:338`, `app.ts:609`).
- `app/colaboracao.ts:291-293`, `app/colaboracao.ts:371`, `app/colaboracao.ts:405-406`.
- `app/lista.ts:256-257`, `app/lista.ts:311`, `app/lista.ts:351`.
- `app/selecao.ts:48`, `app/cronograma.ts:21/37/57/65/70`, `app/linha-do-tempo.ts:97/118`.
- `matematica.ts:513-514`, `editar.ts:304-311/419/499/543`.

Sugestão: criar um helper único de seletor (por exemplo `seletorDeId(id)`) ou usar sempre `CSS.escape` nos trechos acima; adicionar um teste com ID sintético contendo `"` e `]`. Não é execução de script (não achei XSS nos builders auditados), mas é robustez e pode derrubar a interface com projeto malformado.

### 6.3 Fragilidades de DOM e contrato

- `frontend/src/app/colaboracao.ts:933-938` usa `$<HTMLButtonElement>('#projeto-chip')` e semelhantes sem checagem. Hoje os IDs existem (os botões de menu são montados pelo componente Svelte antes de `app.ts`), mas a armadilha de `$` documentada em `AGENTS.md` está exatamente nesse tipo de chamada: se um ID sumir numa refatoração, o erro aparece longe. Trocar por acesso guardado com mensagem nomeando o ID é defesa barata.
- `frontend/src/app/dom.ts:10` exporta `$` com assertiva não-nula (`!`). É o helper que o `AGENTS.md` manda evitar em módulos de boot que participam de ciclo. Os elementos `select` de topo existem no `editor.html` (verificado), mas manter a regra escrita e usar `document.getElementById` nos pontos novos reduz o risco.
- `frontend/src/ui/figura-gerador-painel.ts:257` injeta um bloco `<style>` via `innerHTML`. Funciona, mas contraria a orientação de componentes Svelte e camadas CSS do `AGENTS.md`; é dívida de arquitetura, não bug visual.

### 6.4 Lint / typecheck já quebrados (sem relação com esta auditoria)

`npx eslint .` acusa 19 erros na árvore atual. Fora da área do Claude, os que interessam ao plano são: `ui/figura-gerador-painel.ts:163` (prefer-const), `ui/figura-gerador-campos.ts:122` (prefer-const), `ui/figura-gerador.mts:24` (`esc` importado e não usado), `perfis/pretextuais-tese-ita.mts:58` e `perfis/pretextuais-tese-unifesp.mts:46` (`linhaUnica` não usado), `perfis/pretextuais-unip-tex.mts:132` e `perfis/pretextuais-usp-ifsc-tex.mts:190` (variáveis não usadas). Os demais são de `blocks/`, `latex/` e dos componentes Svelte em andamento; não foram tocados. O `typecheck` chegou a falhar durante a varredura por causa de `ui/modo-latex-painel.ts`/`latex-janela.mts`, mas passou na reverificação final.

### 6.5 Documentação e referências desatualizadas

- `docs/arquitetura/COLABORACAO-FLUXO-E-PENDENCIAS.md:12` diz "Estado: só testes. Nada abaixo está ligado à interface ainda". O `app/colaboracao.ts` está ligado em `app.ts:448` e os testes de navegador usam `window.__artbookCollab`. O texto precisa ser reconciliado com a realidade; não alterei para não entrar no escopo documental do mockup.
- `testes/nuvem/modal-recursos.py` é citado em `ui/figura-gerador-painel.ts:708`, `ui/figura-gerador.test.mjs:8` e `docs/arquitetura/BLOCOS-DE-NUVEM.md:117`, mas não existe neste checkout. Se o teste mora em outra máquina/ambiente, isso deve ser dito; se foi removido, os comentários estão enganosos.

## 7. Critérios gerais de aceite para qualquer refatoração

- Nenhuma mudança de comportamento observável; os testes E2E/unitários existentes da área passam.
- Todo código puro novo nasce com teste Node próprio; o wiring pode ficar sem teste unitário apenas quando houver E2E que o cubra.
- APIs públicas e contratos de teste preservados: exports de módulos, `window.__artbook`, `window.__artbookCollab`, `window.__artbookPerfisDiagnostico`, chaves `localStorage`, atributos `data-*`, eventos `artbook:*`.
- Nenhum arquivo novo com mais de 300-400 linhas; alvos numéricos de redução indicados por item.
- `npx eslint` sem erros nos arquivos tocados; `npm run typecheck` sem novos erros em relação ao baseline do dia (na reverificação final, o typecheck passou e o lint tinha 19 erros, a maioria fora deste escopo).
- Não introduzir `any`, `@ts-ignore`, novos globais, novos listeners sem limpeza ou novas cópias de `esc`/`escapar`.
- Ao mexer em `.mts`/`.ts`, respeitar a distinção de `AGENTS.md` (módulo puro × wiring) e não trocar imports de `X.js` por `X.mts` sem analisar efeitos colaterais.
- O primeiro diff de cada arquivo grande deve ser só movimentação de código com um smoke test; mudanças de semântica vêm em commits separados.

## 8. Recomendações explícitas de "não tocar"

| Alvo | Por quê |
| --- | --- |
| `frontend/src/latex/**`, `ui/modo-latex*`, `ui/persistencia.mts`, `ui/importar-latex-imagens.mts`, `ui/estrutura-modos.mts`, `blocks/**`, `constants.ts` (quando ligado ao LaTeX), mockups | Trabalho em andamento do Claude; qualquer edição aumentaria conflito. |
| `frontend/vendor/**`, `cola/codec/webp-entry.js`, `ia/cli-python.mts`, `docs/privado/**` (se existir) | Vendorizado/gerado ou fora da fronteira. Não refatoração cega. |
| `perfis/cursos-unip-localidades.mts`, `perfis/cursos.mts`, `ui/ribbon-icones.mts`, `ia/pasta-instrucoes.mts`, `ia/instrucoes.mts` | Dados, ícones e textos de fonte única; alterações são de conteúdo/produto, não clean code. |
| `ui/editar.ts`, `ui/inserter-inline.ts` | Núcleo da edição/seleção; sem rede unitária suficiente; alto risco por baixo ganho imediato. |
| `ui/ambientes/motor.js` + `frontend/fundo-webgl.js` | É runtime vivo (import dinâmico em `ui/ambientes/painel.ts:64`), não legado. 2.280+577 linhas de canvas/WebGL sem teste; baixo impacto de produto e altíssimo custo de migração. Se um dia for tocado, começar por tipar o contrato e isolar as cenas, não por reescrever. |
| `svelte/src/motor/adapterVanilla.ts` | Ponte do protótipo Svelte, com renderização duplicada de `app/folhas.ts:341`. Primeiro é preciso decidir o dono do caminho Svelte; unificar agora pode quebrar o modal de projetos. |
| `ui/empilhar-pretextuais.mts` | Apesar de `.mts` tem efeitos de DOM/`localStorage` na importação e é importado por `ui/modo-latex-painel.ts` (área do Claude). Deixar para depois da área do Claude; seus testes com DOM falso já existem. |

## 9. Conclusão operacional

O caminho de menor risco é tratar a dívida como o próprio repositório já ensina: tirar o puro de dentro das fábricas, testar e só então mexer no wiring. Comece por `perfis/pretextuais-comum.mts` (código puro e bem coberto), depois extraia os construtores de HTML de `ui/inspetor.ts` para `ui/inspetor-campos.mts` e adicione o teste do plano de `ui/listas.ts`. Só depois avance para `paginar/capitulos.ts` e `app/colaboracao.ts`. `app.ts` e `state.ts`/`app/estado.ts` ficam para a fase seguinte, depois que a área do Claude estiver fechada.
