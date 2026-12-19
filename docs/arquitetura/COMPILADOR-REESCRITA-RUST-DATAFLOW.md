# Compilador LaTeX: dataflow/incremental e Rust→WASM

**Data:** 2026-12-19  
**Estado:** pesquisa e desenho técnico. Nenhum arquivo de produção foi alterado; as provas de conceito ficaram em `/tmp/latex-prof`.  
**Escopo:** o compilador BusyTeX/LuaHBTeX usado na importação de ZIP LaTeX para medir a página e gerar `arvore.json` (glifos, linhas, figuras, réguas e fórmulas). O alvo do produto é HTML/CSS editável, não PDF.

## 0. Resumo executivo

1. **O tempo está em passagens inteiras do LuaTeX (75% a 95% do total), e dentro de cada passagem em preâmbulo/pacotes/fontes e no corpo do documento.** Na UCD (77 páginas), uma passagem quente leva cerca de 10,3 s: 4,4 s de preâmbulo, 5,5 s de corpo, 0,33 s de captura e 0,05 s de quebra de linha (Knuth–Plass). O line breaking que uma reescrita em Rust atacaria vale menos de 0,5% da passagem. A captura de `arvore.json`, que às vezes se pensa ser o gargalo, vale 3% a 7%.
2. **O primeiro uso é caro por causa de fontes e inicialização de pacotes, não da captura.** A primeira passagem da UCD é cerca de 6,5 s mais lenta que as seguintes; o preâmbulo sobe 8,1 s e o corpo até fica 1,7 s mais leve, de modo que o excesso líquido está todo no preâmbulo. Por arquivo, `tex/classicthesis-config.tex` leva 11,66 s na primeira passagem e 3,67 s nas quentes; `libertinus.sty` leva 4,99 s e 1,60 s. No Tufte, `tufte-book.cls`/`tufte-common.def` levam 1,43 s na primeira e 0,47 s nas quentes.
3. **O ganho de estar quente vive no estado do worker/módulo, não só em arquivos de cache.** Passagens quentes no mesmo worker derrubam o preâmbulo da UCD de 12,45 s para 4,38 s. Copiar os 33 arquivos (8.041.162 bytes) do diretório `luatex-cache` de um worker para outro **não** reproduziu o ganho (preâmbulo 2,095 s contra 2,071 s no Tufte). Persistir apenas esse diretório é uma falsa pista; reutilizar o motor quente e evitar reexecutar o preâmbulo são as alavancas reais.
4. **Dataflow é útil no nível do pipeline, não dentro do TeX.** O pipeline (arquivos → passagens → auxiliares → biber → captura → parser) pode ganhar grafo de dependências dinâmicas, conteúdo endereçado por hash, early cutoff e cache de resultados. O núcleo do TeX é global e impuro (macros, registradores, catcodes, contadores, páginas e floats dependem de todo o documento); Salsa, Adapton e o comemo do Typst pressupõem funções puras e não podem ser plugados sob o LuaTeX. Uma arquitetura dataflow fina dentro do TeX exigiria escrever outro motor.
5. **Não vale reescrever o LuaTeX, a quebra de linha, o shaping ou a captura em Rust.** Tectonic é XeTeX em Rust, gera PDF e não tem callbacks Lua; não substitui `capture.lua`. O build WASM existente (glyphtex-engine) também não tem Biber e não expõe a árvore de nós. Typst é outro modelo de documento e de linguagem; serve como referência de incrementalidade e de Knuth–Plass otimizado, não como substituto de classes ABNT/Tufte, biblatex e do nosso extrator. `texlang`/Texcraft é pesquisa, sem composição tipográfica completa. `latexml-oxide` é leitura sem paginação.

**Recomendação:** ficar com o BusyTeX (opção A) e tratá-lo como oráculo de layout; investir em (a) **capturar na passagem que estabiliza** e evitar a passagem final só de captura, (b) **manter o motor quente** e, se os PoCs confirmarem, pré-aquecer/reutilizar workers e um formato de preâmbulo, (c) cachear biber/resultados por hash de conteúdo e (d) medir de novo antes de escrever qualquer componente Rust. Um componente Rust só se justifica se, depois dessas mudanças, ainda houver um hotspot de CPU isolado e reproduzível (candidato mais provável: carga de fontes; nunca layout).

## 1. Escopo, método e limites

### 1.1 O que o produto faz hoje

- A compilação LaTeX roda no Worker `/busytex/compilar.js` e é chamada pelo fluxo de importação (`persistencia.mts` → `compilarNavegador`). O parser próprio converte o texto em blocos/HTML; o TeX só fornece a geometria e as medidas.
- A sessão de compilação é mantida por `[nome do ZIP, arquivo principal]` e o worker é encerrado quando essa chave muda; ocioso, ele expira em 5 minutos. Assim, recompilar o mesmo projeto dentro da janela já aproveita o estado quente do worker.
- No código atual, a edição acontece no documento HTML/CSS e **não dispara** o compilador LaTeX. O caminho incremental do worker (semente de auxiliares + uma passagem, com a heurística `compativel`) existe, mas hoje é usado por recompilações do mesmo projeto, não por um modo de edição de `.tex` ao vivo.
- O parser custa 10–80 ms nos três projetos de referência, 0,4% a 1,2% do tempo total de importação (relatório do parser).

### 1.2 Como medimos

As medições de fim a fim vêm dos arquivos `testes/profiling-latex/` e do contexto atualizado da investigação. Além delas, esta investigação injetou uma sonda fora do repositório:

- uma cópia do worker e uma cópia de `capture.lua` foram servidas por interceptação de rota do Playwright, sem alterar `frontend/`;
- a sonda `MT_PROF` registrou, com `os.clock()` do LuaTeX, o tempo total, o preâmbulo e o corpo; envolveu `dumpbox` para medir a captura; usou `pre_linebreak_filter`/`post_linebreak_filter` para medir a quebra de linha; usou os callbacks `start_file`/`stop_file` para atribuir tempo por arquivo de entrada (inclusivo, com filhos);
- os números de tempo por passagem abaixo são do Chrome headless, Vite em `http://127.0.0.1:5273`, service worker bloqueado, com uma cópia instrumentada do worker. Foram coletados 3 passagens do Tufte (40 páginas) e 3 da UCD (77 páginas).

### 1.3 Limites das medições

- A sonda soma trabalho Lua e trabalho C do processo; **a medição não altera o layout**, mas adiciona alguma sobrecarga. Os tempos absolutos não são idênticos aos do relatório; a leitura segura é a proporção entre fases e passagens.
- `os.clock()` é tempo de CPU do processo WASM. A quebra de linha medida é a do algoritmo C entre os callbacks; o shaping do HarfBuzz não foi isolado com confiança (os callbacks Lua de pré-quebra somam apenas alguns milissegundos). Não afirmamos que shaping seja barato; afirmamos que **line breaking** é.
- O tempo de preâmbulo inclui eventuais downloads de fontes/pacotes feitos pelo resolver do engine. A rodada de referência, com service worker local, mediu menos de 0,5 s de downloads; portanto o excesso de primeira passagem é majoritariamente trabalho interno de fontes/pacotes. O experimento de cache da seção 2.4 compara dois workers com as mesmas condições de rede.
- A tentativa de reutilizar o mesmo worker para dois projetos diferentes (Tufte e depois UCD) não devolveu mensagem final no harness e foi encerrada; não há número utilizável. O código atual encerra o worker ao mudar o ZIP, o que evita esse risco. A reutilização entre projetos precisa de um PoC controlado (ver seção 8).
- `UCDThesis.listing` aparece com 24 aberturas e cerca de 0,11 s; é um arquivo de índice do pacote, não conteúdo do usuário.

## 2. Onde o tempo está dentro do LuaTeX

### 2.1 Números atuais de fim a fim

| Projeto | Páginas | Passagens LuaTeX | Total quente | LuaTeX | Biber | Outros |
|---|---:|---:|---:|---:|---:|---|
| Tufte | 40 | 3 | ~9,2 s | ~6,9 s (75%) | ~1,1 s (12%) | motor ~1,0 s; captura +~0,15 s; parser 10–80 ms |
| UNIP | 13 | 3 | ~4,6 s | ~3,5 s (76%) | — (BibTeX8 ~0,02 s) | motor ~1,0 s; captura +~0,02 s |
| UCD | 77 | 3 | ~41 s | ~38 s (93%) | ~1,5 s | motor ~1,0 s; captura +~0,15–0,33 s; parser 10–80 ms |

O relatório de profiling registrou originalmente 4 passagens para UNIP e UCD; a redução de 4 para 3 já foi feita. A nossa reprodução com o código atual executou 3 passagens nos dois projetos. A primeira passagem do UCD era ~6,6 s mais lenta; a reprodução confirma ~6,5 s.

### 2.2 Decomposição por passagem (sonda, ms)

| Projeto | Passagem | LuaTeX (ms) | Preâmbulo (s) | Corpo (s) | Captura (s) | Quebra de linha (s) | Resto (s) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Tufte | 1 | 3035,5 | 2,03 | 0,64 | — | 0,005 | 0,37 |
| Tufte | 2 | 2052,0 | 1,06 | 0,70 | 0,14 | 0,005 | 0,29 |
| Tufte | 3 | 2105,4 | 1,08 | 0,72 | 0,15 | 0,004 | 0,30 |
| UCD | 1 | 16775,7 | 12,45 | 3,84 | — | 0,045 | 0,49 |
| UCD | 2 | 10283,6 | 4,38 | 5,51 | 0,33 | 0,046 | 0,39 |
| UCD | 3 | 10353,3 | 4,45 | 5,50 | 0,34 | 0,047 | 0,40 |

Leitura:

- O preâmbulo domina a primeira passagem (67% no Tufte, 74% na UCD) e continua sendo 43%–52% das passagens quentes.
- O corpo é a maior parte do resto (54% das passagens quentes da UCD), mas inclui expansão de macros, tokenização, leitura de capítulos, shaping, montagem de páginas e floats; não é só quebra de linha.
- O **line breaking** custa ~0,3%–0,5% da passagem (0,045 s na UCD). A **captura** custa 3,2%–3,4% (UCD) e 6,8%–6,9% (Tufte) quando se mede só o `dumpbox`; o relatório de fim a fim mede o delta da passagem final (~0,15–0,33 s conforme o projeto), métrica parecida. O resto (0,3–0,5 s) é startup/encerramento do processo TeX fora do arquivo principal.
- A primeira passagem da UCD: preâmbulo +8,07 s, corpo −1,67 s, resultado líquido +6,50 s. Não é a captura nem a quebra de linha que explicam a primeira passagem.

### 2.3 Por arquivo: o preâmbulo e as fontes

Tempo inclusivo dos arquivos (um arquivo que carrega filhos contabiliza os filhos; os totais não são aditivos).

| Arquivo | UCD 1ª (s) | UCD quente (s) | Tufte 1ª (s) | Tufte quente (s) |
|---|---:|---:|---:|---:|
| `tex/classicthesis-config.tex` | 11,66 | 3,67 | — | — |
| `libertinus.sty` | 4,99 | 1,60 | — | — |
| `libertinus-otf.sty` | 4,99 | 1,60 | — | — |
| `Chapters/LaTeXTutorial.tex` | 1,10 | 1,19 | — | — |
| `Chapters/Background.tex` | 0,99 | 1,08 | — | — |
| `Chapters/UsingTheTemplate.tex` | 0,47 | 0,48 | — | — |
| `UCDThesis.toc` | — | 0,39 | — | — |
| `classicthesis.sty` | 0,78 | 0,39 | — | — |
| `tufte-book.cls` | — | — | 1,43 | 0,47 |
| `tufte-common.def` | — | — | 1,43 | 0,47 |
| `biblatex.sty` | 0,45 | 0,44 | 0,45 | 0,44 |
| `fontspec.sty` | 0,16 | 0,11 | 0,16 | 0,10 |
| `koma-script/scrreprt.cls` | 0,48 | 0,39 | — | — |

O padrão é claro: o arquivo de configuração do projeto carrega o pacote de fontes (`libertinus`), e é aí que quase todo o excesso da primeira passagem se concentra. `libertinus.sty` também é caro nas passagens quentes (1,60 s na UCD), porque cada passagem é um processo TeX novo e precisa redefinir fontes e pacotes. O Tufte mostra o mesmo com `tufte-common.def` (1,43 s → 0,47 s) e `biblatex` (0,45 s → 0,44 s, quase todo custo de carga de pacote, não de fontes).

### 2.4 O experimento de cache de fontes

Depois de uma compilação do Tufte, o diretório `/texlive/texmf-dist/texmf-var/luatex-cache` tinha **33 arquivos e 8.041.162 bytes** (nomes de fontes, `.lua`/`.luc` de cada fonte usada). Em um worker novo, injetamos exatamente esses arquivos no FS antes da primeira passagem:

| Condição | Passagem 1 (ms) | Preâmbulo (s) | Passagem 2 (ms) | Preâmbulo quente (s) |
|---|---:|---:|---:|---:|
| Worker novo, sem cache injetado | 3089,4 | 2,071 | 2120,8 | 1,090 |
| Worker novo, com os 33 arquivos de cache | 3016,2 | 2,095 | 2108,7 | 1,105 |

Conclusão negativa e importante: **transportar o diretório de cache não reduziu o preâmbulo**. O ganho de passar de 2,07 s para 1,06 s de preâmbulo só apareceu quando as passagens rodavam no mesmo worker/módulo; o experimento mostra que o conjunto de arquivos em `luatex-cache` não é suficiente e que o ganho depende de estado adicional do worker/módulo (carregamento de Lua/fontes/pacotes e caches do kpse em memória). Um cache persistente de fontes só vale se for integrado ao carregamento do engine e reproduzir esse estado; exportar `luatex-cache` sozinho é armadilha.

### 2.5 O que os números eliminam como alvo

- **Reescrever a quebra de linha em Rust:** ataca ~0,05 s de uma passagem de 10 s (UCD) e ~0,005 s de uma passagem de 2 s (Tufte). Mesmo que ficasse de graça, não pagaria a perda de fidelidade e o custo de manter outro motor.
- **Reescrever a captura/extração de geometria:** ela custa 0,15–0,34 s, e trocar node lists do LuaTeX por parsing de PDF ou SyncTeX perderia a semântica de fórmulas, fontes e discricionários que hoje distinguimos.
- **Otimizar o parser próprio:** 10–80 ms.
- **Otimizar o tráfego de pacotes em cache:** o relatório mede <0,5 s de downloads; o grosso do preâmbulo é CPU de carregar pacotes/fontes, não rede. O resolver remoto continua sendo importante para cobertura, não para a fração principal do tempo.

## 3. Dataflow e incremental

### 3.1 O que um dataflow pode significar aqui

Dataflow, no sentido útil, é uma rede de tarefas com entradas e saídas que guarda resultados e invalida apenas o que depende de uma mudança. Não é sinônimo de paralelismo nem de um framework: pode ser um grafo pequeno e uma tabela de cache.

No nosso caso há dois níveis:

1. **Pipeline de compilação:** resolver arquivos e pacotes, carregar o motor, rodar passagens até os auxiliares estabilizarem, rodar biber/BibTeX/makeindex, capturar páginas e entregar a árvore. As tarefas naturais são: `Resolve(project)`, `Pass(project, aux_in, bbl_in, warm_engine) → aux_out, log, pagina_se_capturada`, `Bib(bcf, bib, estilo) → bbl`, `Capture` e `Parse(arvore) → blocos`. O grafo é **dinâmico**: os arquivos lidos por uma passagem (pacotes, fontes, `.aux`, `.toc`, `.bbl`, imagens) só são conhecidos durante a execução, e uma linha de `.tex` pode mudar o conjunto de pacotes da passagem seguinte.
2. **Edição de um documento:** gravar porções do texto/AST, saber o que precisa ser reprocessado e recompilar o mínimo. Esse nível é o que Typst faz com comemo; no TeX atual não existe uma unidade pura menor que a passagem inteira (ver 3.3).

Os conceitos de *build systems à la carte* se aplicam bem ao nível 1: dependências dinâmicas (arquivos descobertos em tempo de execução), **early cutoff** (parar quando a saída de uma tarefa não mudou, mesmo que a entrada tenha mudado) e *constructive traces* (guardar o que foi realmente lido e qual foi a saída observada, para decidir a invalidação). O `start_file`/`stop_file` e o tracing do kpathsea já nos dão as dependências; o `aux` é justamente uma saída observada que realimenta a passagem.

### 3.2 O que pode ser memoizado com segurança

| Unidade | Chave de cache | Ganho | Risco / observação |
|---|---|---|---|
| Resultado final de uma importação idêntica | hashes dos arquivos do projeto + versão/format do motor + arquivos resolvidos (pacotes e fontes, por conteúdo) + versão do biber + opções relevantes | evitar toda a recompilação de um ZIP já visto | baixo, se a chave cobrir todas as dependências; sem isso, cache incorreto |
| Passagem intermediária (auxiliares, `.toc`, `.bbl` etc.) | hash das entradas da passagem, incluindo o `.aux` anterior | semear a próxima importação/edição e talvez pular a 1ª passagem | o TeX pode ler arquivos que não estão no hash; é preciso registrar dependências lidas |
| Saída do biber/BibTeX/makeindex | `.bcf` + `.bib` + estilo + configuração; para BibTeX, `.aux` | pular ~1,1–1,5 s por compilação com bibliografia | baixo para biblatex; mudanças de estilo/arquivos precisam entrar na chave |
| Estado do motor (worker) | mesmo worker + mesmo projeto | remove ~6,5 s da 1ª passagem da UCD nas passagens seguintes (já acontece entre passagens) | memória cresce com o worker; worker entre projetos é outro problema |
| Estado de fontes/pacotes por formato de preâmbulo | conteúdo do preâmbulo + pacotes/fontes + versão | candidato de maior ganho nas compilações repetidas | depende de o BusyTeX permitir formatos/snapshots; validar |
| Layout de parágrafo/página | — | teoricamente alto em edição | **não é possível sem reescrever o TeX**: o layout de cada página depende do documento inteiro |

A chave precisa ser de **conteúdo**, não de caminho ou mtime: pacotes e fontes resolvidos remotamente mudam com a versão do bundle; um mesmo projeto pode reaproveitar caches de forma segura apenas se essa versão estiver na chave. O `caption`/`texmf` atual já tem um catálogo de versões e o service worker cacheia respostas; isso deve ser explícito no cache de compilação.

### 3.3 O que o TeX impede

O TeX não é uma coleção de funções puras. Praticamente tudo é estado global e mutável: definições de macros e catcodes, registradores e contadores, fontes selecionadas, flags de pacotes, `everypar`, estado da quebra de linha, lista vertical/página, floats e inserções. Pacotes alteram comandos internos do kernel (o `classicthesis` e o `tufte` fazem isso), e `input`/`include` escolhem arquivos em tempo de execução. Referências cruzadas são um ponto fixo do documento inteiro: mudar uma linha pode mudar a paginação de todas as páginas seguintes, o que realimenta `.toc`, índices, bibliografia e citações.

Por isso:

- um Salsa/Adapton/comemo **dentro** do TeX exigiria tornar cada etapa uma query pura, com interceptação completa de leituras e escritas de estado. Isso não é uma biblioteca que se encaixa por cima; é outro motor. O modelo do comemo funciona no Typst porque a linguagem e o compilador foram desenhados juntos para isso, e mesmo lá é um sistema de memoização com rastreamento de acessos, não um dataflow genérico plugado no compilador.
- uma dependência fina por parágrafo ou por fonte invalidaria quase tudo na prática, porque quase todo estado administrativo é global. O ganho real de memoização fina seria pequeno comparado ao custo de instrumentar e validar.
- o pipeline, ao contrário, tem poucas tarefas e entradas bem definidas. Um grafo simples com hashes, dependências lidas e early cutoff já captura o que há de ganho; não há motivo para trazer Salsa/Adapton ao projeto só para isso. Se um dia houver um motor Rust novo, aí sim desenhar incrementabilidade desde a linguagem, inspirado em comemo.

### 3.4 Incremental de edição

Se e quando existir um modo de edição de `.tex` ao vivo, o que é viável com o TeX atual é uma **recompilação de uma passagem com os auxiliares da compilação anterior e verificação**: rodar a passagem, comparar os auxiliares; se mudaram, continuar até estabilizar. É o caminho que o worker já tem (semeadura de auxiliares e a heurística `compativel`), mas com uma decisão de invalidação baseada em hashes e dependências registradas, não só em uma comparação de spans.

O limite é o tamanho do documento: uma passagem quente da UCD leva ~10 s, sendo ~5,5 s de corpo e ~4,4 s de preâmbulo. Mesmo que o preâmbulo fosse eliminado, uma edição no meio de uma tese de 77 páginas ainda custaria vários segundos e mudaria a paginação depois do ponto editado. Isso não é uma base para pré-visualização a cada tecla. O caminho interativo do produto é a edição HTML/CSS, que não executa TeX; o TeX continua sendo oráculo de importação. Um modo de edição de fonte com pré-visualização aproximada seria outro produto/arquitetura, não uma otimização deste.

### 3.5 Paralelismo

- As passagens são serialmente dependentes (a passagem 2 lê o `.aux` da 1; o biber lê o `.bcf` da 1 e o `.bbl` entra na 2; a passagem que estabiliza é a que autoriza a captura). Não há como sobrepor duas passagens do mesmo documento.
- Dentro de uma passagem, o LuaTeX é single-thread e o estado global impede paralelizar páginas. Habilitar pthreads no WASM exigiria build multi-thread, `SharedArrayBuffer` e COOP/COEP, além de reestruturar o motor; o custo de compatibilidade é alto e ninguém mediu ganho.
- O que é paralelizável de verdade é externo: dois projetos em workers separados; pré-busca/pré-aquecimento de pacotes/fontes no worker ocioso; o parser em outro worker (já é). Nada disso acelera uma passagem isolada, mas pode esconder latência percebida em um fluxo com vários documentos.
- O biber (1,1–1,5 s) é o único trabalho pesado que às vezes pode rodar em paralelo com trabalho preliminar? Não com a passagem 2, que depende do `.bbl`; pode ser adiantado apenas se o `.bcf` de uma compilação anterior estiver disponível e o usuário estiver só editando texto que não muda a bibliografia — um caso de cache, não de paralelismo dentro de uma compilação nova.

### 3.6 Estruturas e algoritmos que valem (e os que não valem)

| Problema concreto | Técnica | Vale agora? |
|---|---|---|
| Descobrir por que uma compilação repetida é lenta | conteúdo endereçado por hash, dependências lidas (`start_file`/kpse), early cutoff e cache de passagem | **Sim**, no nível do pipeline, com estruturas simples (`Map`, hashes) no Worker; não precisa de framework |
| Evitar a passagem final sem propósito | captura oportunista na passagem que estabiliza; hashes dos auxiliares | **Sim**, provável ganho concreto (uma passagem) |
| Reutilizar texto/AST durante edição | ropes/piece tables, vetores persistentes, parser incremental | Só com edição ao vivo; hoje o parser custa 10–80 ms e não precisa |
| Invalidar grafo de dependências grande | árvores red-green, Salsa, Adapton | Nosso grafo tem dezenas de nós; não compensa a complexidade |
| Acelerar a execução do TeX | arenas, interning, tokens compactos, SIMD | Só em um motor novo; no LuaTeX atual não há onde plugar |
| Acelerar shaping/carregamento de fontes | cache de shaping, planos HarfBuzz, `rustybuzz` com `shape_with_plan` | Só em motor novo; o LuaTeX já usa HarfBuzz; nosso cache em arquivo não ajudou |
| Reduzir memória | estruturas compactas de nós, arenas, interning | Só em motor novo; antes, medir se memória é problema (não foi o foco desta rodada) |

Em resumo: red-green trees e frameworks de queries (Salsa/Adapton) só se pagariam com um grafo grande e tarefas puras, que não temos; ropes e vetores persistentes só com edição de fonte ao vivo; arenas, interning e nós compactos só existiriam dentro de um motor novo. O que vale no pipeline atual é hash de conteúdo, um pequeno grafo de dependências e caches persistentes, com estruturas comuns (Map/Set), mais as técnicas de build system (dependências dinâmicas, early cutoff, constructive traces).

## 4. Rust→WASM: o que é viável

### 4.1 Engines comparados

| Candidato | Estado | O que entrega | Por que não substitui o BusyTeX na importação | Veredito |
|---|---|---|---|---|
| **BusyTeX (LuaHBTeX)** | atual; TeX Live 2026; Biber WASM no build TeXlyre | LuaTeX, Lua, callbacks de nós, `capture.lua`, formatos TeX, pacotes e fontes | é o único que nos dá a árvore de nós; tem custo de passagem e de preâmbulo | **manter** |
| **Tectonic** | 0.17.0 (jul/2026); Rust; XeTeX; build WASM de terceiros (glyphtex-engine: ~3,5 MB de wasm + bundle de ~15 MB) | PDF autocontido, reruns automáticos, SyncTeX, cache de bundle; MIT | XeTeX não executa `capture.lua`; não há callbacks Lua equivalentes; no WASM não há Biber (Perl) nem shell escape; extrair geometria exigiria PDF/SyncTeX, perdendo semântica. Serve para **PDF**, não para medir a página | **não usar na importação**; opcional para PDF no desktop |
| **Typst** | Rust; incremental (comemo); multi-thread; Knuth–Plass otimizado; Apache-2.0 | motor próprio, rápido e incremental, com layout de alta qualidade | é outra linguagem/modelo; não compila LaTeX, não carrega classes/pacotes ABNT/Tufte, não tem biber; adotar é trocar o formato do documento | **não**; usar como referência de projeto |
| **texlang / Texcraft** | pesquisa; interpretador modular e Boxworks | primitivas TeX, quebra de linha/hifenização, playground WASM | subconjunto limitado; ainda sem PDF/DVI e longe de LaTeX/pacotes; MIT | **não**; acompanhar |
| **latexml-oxide** | Rust; CC0; WASM apenas planejado | conversão semântica LaTeX→HTML5+MathML para leitura | sem paginação, sem edição/round-trip e sem classes brasileiras garantidas | **não** para layout; possível leitura de alta fidelidade |
| **SwiftLaTeX** | mais antigo, sem Lua | TeX em WASM | menos ativo, TeX Live antigo, sem `capture.lua` | **não** |
| **Reescrever o LuaTeX em Rust** | projeto novo | potencial de controle e velocidade | linguagem TeX, LaTeX, 23 mil arquivos, classes, biblatex, fontes OTF, matemática, Lua callbacks e Biber; anos de esforço e divergência constante | **não** |

Detalhes que importam para a decisão:

- **Tectonic** é uma reimplementação de XeTeX em Rust, não de LuaTeX. A própria documentação o descreve como derivado do XeTeX; Lua não está embutido. No build WASM, `glyphtex-engine` documenta as limitações: sem `minted`, sem Biber (usa BibTeX), sem shell escape, sem fontes do sistema. O SyncTeX existe no Tectonic, mas é grosseiro comparado aos nós do `capture.lua` (glifos, fórmulas, discricionários, figuras e réguas).
- **Typst** é o melhor exemplo de motor incremental, mas a incrementalidade é uma propriedade de projeto: a linguagem é pura o suficiente, o compilador rastreia acessos com comemo e o layout é próprio. Nada disso se transfere para o TeX sem reescrevê-lo. A tese de mestrado de Martin Haug descreve o parser incremental e a reutilização de artefatos; a palestra de Laurenz Mädje (RustWeek 2026) discute a incrementabilidade como decisão de design. O Knuth–Plass do Typst usa uma aproximação de custos numa primeira fase para podar a busca e depois calcula o custo exato; é uma boa referência se algum dia houver um motor novo, não um componente plugável no TeX.
- **texlang/Texcraft** é pesquisa com objetivo de reimplementar TeX de forma modular; o README diz que ainda não há suporte a PDF/DVI e que o subconjunto de comandos é limitado. Não é uma base para produção hoje.

### 4.2 Componentes bem delimitados

| Componente | Onde está hoje | Candidato a Rust/WASM? | Motivo |
|---|---|---|---|
| Quebra de linha e hifenização | LuaTeX (Knuth–Plass, Liang) | **não** | medida em ~0,05 s de uma passagem de 10 s; qualquer ganho seria ruído e há risco de divergência de layout |
| Shaping OpenType | HarfBuzz dentro do LuaTeX/luaotfload | **não** | `rustybuzz`/`harfbuzz` são bons, mas o motor já usa HarfBuzz; trocar exigiria um motor novo |
| Matemática OpenType | LuaTeX | **não** | já resolvido no motor; reimplementar é alto custo e baixo ganho |
| Extração de geometria | `capture.lua` (LuaTeX) | **não** | o acesso à lista de nós só existe dentro do LuaTeX; parsing de PDF/SyncTeX perde semântica |
| Parser LaTeX→HTML | TypeScript; 10–80 ms | **não agora** | não é o gargalo; só faria sentido com edição ao vivo e corpus de equivalência |
| Orquestração/dataflow | TypeScript no Worker | **não** (por desempenho) | o grafo é pequeno; o custo está no TeX, não no código de cola |
| Biber | Perl compilado para WASM | **não agora** | substituir Biber é reimplementar um estilo/semântica enorme; primeiro cachear o `.bbl` e pular execuções |
| Carga de fontes/cache | luaotfload | **condicional** | é a maior fatia do preâmbulo; porém nosso PoC mostrou que exportar o cache em disco não basta. Um componente Rust só valeria se um PoC isolasse o custo dentro do luaotfload e provasse ganho no motor |
| Formato/pré-compilação do preâmbulo | TeX (formatos) | não é Rust; é um mecanismo do TeX | candidato a PoC de maior impacto, se o BusyTeX permitir gerar/carregar formatos por projeto |

### 4.3 LuaTeX como oráculo + caminho rápido em Rust

A ideia de manter o LuaTeX como oráculo e criar um caminho rápido para interatividade é coerente, mas hoje não fecha: um caminho rápido em Rust precisaria reproduzir fontes, classes, macros, matemática e quebra de linha para dar coordenadas equivalentes. Se ele for aproximado, o usuário vê uma pré-visualização que difere do resultado final e o próprio produto precisa deixar clara a diferença. Se for fiel, é essencialmente outro motor TeX. O caminho rápido só se justifica se houver um requisito de produto de pré-visualização sub-segundo de `.tex`; nesse cenário, a decisão é de arquitetura do produto (motor novo, provavelmente fora do TeX), não uma otimização do compilador atual. Hoje o loop interativo é o HTML/CSS, e o TeX pode continuar sendo executado só na importação e em recompilações pontuais.

### 4.4 Veredito da parte Rust

Não há evidência de que reescrever o motor, a quebra de linha, o shaping ou o extrator em Rust melhore o tempo de importação de forma perceptível. Há um candidato condicional (carga de fontes/cache) e um candidato de plataforma (gerar PDF com Tectonic fora da importação). Recomenda-se manter o LuaTeX como fonte de verdade e só iniciar um componente Rust depois que os PoCs de pipeline/warm-up mostrarem um hotspot remanescente, com critério de sucesso numérico e corpus de equivalência.

## 5. Algoritmos e estruturas recentes: o que resolveria um problema concreto

| Problema real medido | Técnica moderna | Efeito esperado | Vale investir? |
|---|---|---|---|
| 1ª passagem 6,5 s mais lenta (UCD); preâmbulo quente de 4,4 s | formato TeX do preâmbulo, worker pré-aquecido, cache de fontes bem integrado | pode economizar até ~8 s na 1ª passagem e ~4,4 s por passagem quente, se o formato for viável | **sim, é o maior alvo**; validar viabilidade no BusyTeX |
| Passagem final só para capturar | early cutoff + captura oportunista na passagem que estabiliza | pode eliminar 1 passagem (~2 s no Tufte, ~10 s na UCD) | **sim**, baixo esforço |
| Reexecução de biber em importações repetidas | cache por hash do `.bcf`/`.bib`/estilo | até ~1,5 s por importação com bibliografia | **sim**, baixo risco |
| Compilação repetida do mesmo ZIP | cache de resultado por conteúdo | próxima de zero | **sim**, se houver repetição real |
| Quebra de linha | Knuth–Plass otimizado (a variante do Typst usa custo aproximado para podar) versus guloso | só importa se o motor for substituído; aqui <0,5% | **não** |
| Hifenização | Liang (padrões) é O(n) no tamanho da palavra e já é usada; padrões podem ser carregados sob demanda | não é gargalo | **não** |
| Shaping incremental | cache de shaping por fonte/features/texto; planos HarfBuzz | não medido no LuaTeX; exigiria integração interna | **não agora** |
| Microtipografia | microtype/primitivas do LuaTeX | mantém-se no TeX; não há ganho em Rust | **não** |
| Edição ao vivo | parser incremental com ropes/persistentes; comemo/red-green para grafo de queries | só relevante se o produto passar a editar `.tex` ao vivo com resposta sub-segundo; o TeX ainda teria uma passagem de segundos | **não agora** |
| Dependências e invalidação | build systems à la carte: dependências dinâmicas, constructive traces, early cutoff | melhora a correção e evita trabalho repetido no pipeline | **sim, em escala pequena**; frameworks são overkill |
| Memória/tokens compactos, interning, arenas, SIMD | estruturas de motor | só têm onde atuar em um motor novo | **não** |
| Threads/WASM | pthreads, SharedArrayBuffer, SIMD | o motor é single-thread; custo COOP/COEP e sem ganho medido | **não** |

## 6. Arquiteturas comparadas

| Arquitetura | Como funciona | Ganho esperado | Esforço | Risco | Bundle/memória | Veredito |
|---|---|---|---|---|---|---|
| **A. Continuar no LuaTeX e otimizar pipeline, hook e caches** | mesmo motor e `capture.lua`; worker quente, captura oportunista, cache por conteúdo, cache de biber, formato de preâmbulo se viável | remove passagens repetidas e parte do preâmbulo; preserva 100% da fidelidade e dos pacotes | baixo a médio (semanas) | baixo; o maior risco é cache inválido, mitigado com hashes completos | sem mudança no bundle; mais memória no worker e caches persistidos | **recomendado como base** |
| **B. LuaTeX como oráculo + componentes Rust/WASM** | manter o TeX para layout; reescrever em Rust peças isoladas, como carga de fontes ou biber | depende da peça; só compensa se um hotspot isolado sobrar depois de A | médio a alto (meses) | integração com luaotfload e duplicação de regras; corpus de equivalência | adiciona wasm e manutenção; pode reduzir tempo de preâmbulo | **condicional**; só após PoC de A e medição |
| **C. Motor TeX-compatível próprio em Rust/WASM** | reimplementar linguagem TeX, kernel LaTeX, pacotes, fontes, matemática e bibliografia; manter compatibilidade com ABNT/Tufte | controle e possibilidade de incrementalidade fina | anos-pessoa | altíssimo: compatibilidade, segurança, correção, manutenção; perda dos callbacks Lua | outro bundle e uma superfície enorme | **não** |
| **D. Adotar Tectonic ou Typst** | trocar o motor de importação | Tectonic: PDF moderno; Typst: velocidade e incrementalidade | médio para PDF; alto para trocar o modelo | Tectonic perde `capture.lua` e não tem Lua; Typst não é TeX e perde classes/pacotes | Tectonic ~3,5 MB wasm + ~15 MB bundle (WASM); Typst outro ecossistema | **não para importação**; Tectonic pode ser opção de PDF no desktop |
| **E. Híbrido A + B + D periférico** | A como coluna vertebral; B apenas se um PoC provar um componente; D só para PDF (Tectonic), fora do fluxo de medição | combina o que é seguro com o que é comprovado | incremental | gerenciável se cada peça tiver PoC e critério de saída | soma de A com eventuais componentes | **recomendado como evolução**; na prática é A com portas abertas |

A diferença entre A e E é de disciplina: E só adiciona uma peça depois que A esgotar o ganho sem custo de compatibilidade. A decisão de curto prazo é A.

## 7. Recomendação

**Não reescreva o LuaTeX inteiro. Ataque o número de passagens e o custo de acordar o preâmbulo/fontes.** O BusyTeX é a única peça que entrega, hoje, a geometria exata e a compatibilidade com os documentos reais; substituí-lo trocaria um problema de desempenho por um problema de compatibilidade. As maiores alavancas são de pipeline e de estado quente, não de algoritmos de layout.

### 7.1 Fazer, em ordem

1. **Captura oportunista na passagem que estabiliza** (PoC P4). O código atual só captura na passagem final; quando uma passagem não final já estabiliza os auxiliares, ele ainda roda uma passagem extra só para capturar. Capturar a partir da passagem 2 pode eliminar essa passagem, ao custo de ~0,15–0,34 s de captura nas passagens que não estabilizam. É a mudança de melhor relação custo/benefício.
2. **Manter o motor quente e, se o PoC P6 confirmar, pré-aquecer/reutilizar workers.** O mesmo worker já reaproveita o estado entre passagens e entre recompilações do mesmo ZIP (sessão de 5 minutos). Estender isso para pré-aquecimento de fontes/pacotes ou um pool entre projetos exige medir memória e o risco de estado residual; a tentativa Tufte→UCD nesta rodada ficou sem resposta e é um alerta, não um resultado.
3. **PoC de formato/snapshot de preâmbulo (P5).** É o único caminho identificado para cortar o preâmbulo quente (1,06 s no Tufte, 4,38 s na UCD a cada passagem). Só vale se o BusyTeX permitir gerar e carregar esse formato no navegador e se o resultado for idêntico; caso contrário, abandonar.
4. **Dataflow-lite no pipeline (P7), em TypeScript:** hashes de conteúdo, hashes dos arquivos resolvidos, cache de resultado final, cache de `.bbl`, early cutoff dos auxiliares e registro das dependências lidas. Sem Salsa, Adapton ou grafo de queries; o grafo é pequeno e o trabalho pesado é externo.
5. **Biber:** antes de qualquer reescrita, cachear o `.bbl` por `.bcf` + `.bib` + estilo e evitar reexecuções quando a bibliografia não mudou. Em projetos com bibliografia, isso vale ~1,1–1,5 s por importação.
6. **Só depois, avaliar Rust/WASM em componentes isolados (P8)** se um perfil de CPU remanescente apontar um hotspot de fontes/bibliografia. Line breaking, shaping, matemática, extração e parser não são candidatos.
7. **Tectonic** pode continuar como opção de geração de PDF no desktop (decisão já prevista em `APP-DESKTOP-RUST.md`), separada da importação; **Typst** fica como referência.

### 7.2 Não fazer (e por quê)

- **Reescrever o motor em Rust:** não há ganho demonstrado que compense compatibilidade, anos de esforço e perda dos hooks Lua; o custo real está em TeX/LaTeX e fontes, que uma reescrita teria que reproduzir.
- **Trocar a quebra de linha, hifenização ou shaping por Rust/WASM:** juntos, line breaking e hifenização medidos valem menos de 0,5% da passagem; o shaping já roda em HarfBuzz dentro do LuaTeX. O ganho seria invisível e o risco de layout diferente, real.
- **Trocar a captura por parsing de PDF/SyncTeX:** perde a semântica de fórmulas, glifos e discricionários; a captura atual custa 0,15–0,34 s.
- **Adotar Tectonic ou Typst como motor de importação:** Tectonic não executa `capture.lua` (XeTeX, sem Lua) e, no WASM, não tem Biber; Typst é outro formato, sem classes/pacotes LaTeX. Tectonic é uma opção para PDF; Typst seria uma mudança de produto.
- **Persistir apenas `luatex-cache`:** o PoC mostrou que isso não reproduz o ganho de preâmbulo. O estado quente precisa estar no motor/worker ou em um snapshot de formato que inclua o preâmbulo.
- **Colocar Salsa/Adapton/comemo por cima do TeX:** o TeX é impuro e global; a invalidação fina seria inválida ou exigiria um motor novo. No pipeline, um mapa de hashes resolve.
- **Threads/SharedArrayBuffer/COOP/COEP:** o BusyTeX é single-thread; não há trabalho paralelizável dentro de uma passagem sem reescrever o motor. O custo de compatibilidade é alto.
- **Otimizar o parser ou o `capture.lua` antes do pipeline:** são 10–80 ms e 0,15–0,34 s; o relógio está nas passagens e no preâmbulo.

### 7.3 Impacto esperado (tetos estimados a partir das medições, não promessas)

| Ação | Cenário | Ganho máximo estimado | Condição para valer |
|---|---|---:|---|
| Eliminar uma passagem | documento que estabiliza na passagem 2 | ~2,05 s (Tufte) / ~10,28 s (UCD) por passagem quente | P4 mostrar que algum documento do corpus realmente estabiliza antes da final; o custo extra de captura é ~0,15–0,34 s nas demais |
| Formato de preâmbulo | 2 passagens quentes poupam o preâmbulo | ~2,1 s (Tufte) / ~8,8 s (UCD) por compilação completa | P5 ser viável no BusyTeX e produzir layout idêntico |
| Estado quente na 1ª passagem | depois de um worker já aquecido (mesmo projeto ou fontes comuns) | ~1,0 s (Tufte) / ~6,5 s (UCD) | P6 provar que o aquecimento é reutilizável sem vazamento/estado errado |
| Cache de compilação idêntica | reimportar o mesmo ZIP | até o tempo total | P7 ter chave completa; invalidar quando bundle/engine/fontes mudarem |
| Cache de biber | bibliografia inalterada | ~1,1–1,5 s | P7 |
| Quebra de linha em Rust | — | <0,5% da passagem | não vale |

O bundle atual não aumenta com A (a não ser por caches persistidos). Um motor Rust ou o Tectonic WASM adicionaria um wasm e um bundle de pacotes; Tectonic não resolveria a importação e o Typst não compilaria os documentos atuais. A memória do worker tende a crescer com sessões longas; isso deve ser medido junto com o ganho.

## 8. Roteiro de PoCs e experimentos

| ID | Pergunta | Como | Critério de sucesso | Estado |
|---|---|---|---|---|
| P1 | Onde estão as fases dentro da passagem? | sonda `MT_PROF` em worker copiado, sem tocar no repositório; medir preâmbulo, corpo, captura e line break | números reproduzíveis; perfil quente e frio | **feito**; resultados na seção 2 |
| P2 | Persistir `luatex-cache` acelera um worker novo? | exportar os 33 arquivos do Tufte e injetar em worker novo | redução de preâmbulo ≥20% ou ≥0,5 s | **feito; negativo** (sem ganho) |
| P3 | Reutilizar o mesmo worker entre projetos diferentes? | Tufte e depois UCD no mesmo worker; medir passagem 1 e memória | não travar; redução mensurável; memória limitada | **inconclusivo**: o harness não recebeu resposta; processo encerrado. O código atual encerra o worker ao trocar ZIP/main |
| P4 | Capturar antes da passagem final elimina uma passagem? | capturar a partir da passagem 2; comparar número de passagens e `arvore.json` com o fluxo atual nos 3 projetos | pelo menos um projeto com uma passagem a menos; `arvore.json` equivalente; sem regressão de tempo | **pendente** |
| P5 | Um formato de preâmbulo é viável no BusyTeX e corta o preâmbulo? | primeiro em LuaTeX nativo com um preâmbulo de tamanho real; depois verificar se o BusyTeX gera/carrega formatos ou snapshot equivalente | redução ≥50% do preâmbulo, layout idêntico, funcionamento no navegador sem shell | **pendente** |
| P6 | Pré-aquecer fontes/pacotes reduz a 1ª passagem? | manter worker ocioso aquecido com classes/fontes comuns ou reutilizar worker entre importações; medir memória | redução ≥20% ou ≥1 s na 1ª passagem de projetos que compartilham fontes; sem vazamento | **pendente** |
| P7 | Cache por conteúdo/biber é correto e economiza? | hash dos arquivos + dependências registradas; cache de resultado e de `.bbl`; invalidar com mudança de bundle/engine/fonte | acerto de cache com saída idêntica; invalidação comprovada; ganho em reimportação | **pendente** |
| P8 | Resta hotspot para um componente Rust/WASM? | depois de P4–P6, perfil de CPU e tempo por arquivo; candidatos: carga de fontes, biber | ganho ≥10% em parte mensurável do tempo, com equivalência e custo de manutenção aceitável | **condicional** |
| P9 | Tectonic/Typst servem para algum caso? | avaliar Tectonic para PDF no desktop e Typst como referência; não para importação | cobertura de classes/pacotes, Biber, extração de layout e licenças | **não recomendado para importação**; Tectonic segue para PDF |

Observações de execução para P4–P7:

- P4 pode ser experimentado sem reconstruir o pipeline: basta capturar nas passagens não finais e comparar; a captura não deve alterar o layout (o callback só lê a lista), mas o `arvore.json` precisa ser apagado antes de cada captura e o resultado tem de ser comparado com o fluxo atual.
- P5 deve ser tentado primeiro em LuaTeX nativo, para separar o custo/benefício do formato da viabilidade no WASM. Se gerar o formato exigir `-ini` ou shell escape que o BusyTeX não oferece no navegador, a ideia morre sem contaminar o produto.
- P6 tem de incluir um limite de memória e um teste de contaminação entre projetos; a tentativa P3 já mostrou que estado residual é um risco real, não teórico.
- P7 deve usar hashes, não mtimes, e registrar os arquivos lidos em cada passagem (por exemplo, com os callbacks de arquivo do LuaTeX ou o tracing do kpathsea). Sem isso, um pacote atualizado pode servir layout antigo.
- P8 só começa com um perfil que mostre hot spot fora das passagens e do preâmbulo; reescrever uma peça sem esse dado é adivinhação.

## 9. Riscos, licenças e segurança

- **Correção do cache:** a chave precisa incluir o motor, o formato, os arquivos do projeto, os pacotes e fontes efetivamente resolvidos (por conteúdo), a versão do Biber e opções relevantes. Um cache incompleto produz geometria errada sem erro visível; a mitigação é validar e cair para compilação completa em qualquer divergência.
- **Datas e não determinismo:** TeX pode usar data/hora, aleatoriedade e estado de ambiente. Para cache e reprodutibilidade, fixar a data (ou incluí-la na chave); não assumir que a compilação é uma função pura do ZIP sem essas variáveis.
- **Estado residual no worker:** fontes e pacotes carregados em memória e arquivos do projeto anterior podem vazar entre compilações; comprimir/limpar e limitar a sessão (como o timeout atual de 5 minutos) é mais seguro do que reutilizar indefinidamente. O hang de P3 é um lembrete.
- **Memória e cotas:** caches em IndexedDB e no service worker têm cotas; o worker pode crescer. Medir `performance` e o tamanho dos caches, com eviction. Não guardar todos os ZIPs indefinidamente.
- **Segurança:** o TeX executa código não confiável, mesmo sem shell escape (macros e pacotes). Caches devem ser separados por conteúdo/projeto; formatos de preâmbulo são código e só podem vir do próprio projeto ou de fontes confiáveis. Não compartilhar formato entre projetos não relacionados.
- **Licenças:** BusyTeX é AGPL-3.0-or-later, compatível com o projeto; Tectonic é MIT, mas o bundle traz arquivos do TeX Live com licenças próprias; Typst é Apache-2.0; Texcraft/texlang é MIT; latexml-oxide é CC0 com avisos de terceiros. Qualquer adoção exige avisos e auditoria do bundle, como já registrado em `APP-DESKTOP-RUST.md`.
- **Serviço worker / cache:** o service worker e o cache de assets já existem; ao estender o cache de compilação, cuidar de invalidar junto com a versão do bundle e do engine. Um cache de resposta HTTP antigo pode esconder um pacote novo.

## 10. Referências

**Documentos internos**

- [RELATORIO.md](../../testes/profiling-latex/RELATORIO.md) e os JSONs em `testes/profiling-latex/resultados/`.
- [PESQUISA-LATEX-PARA-HTML-CSS.md](./PESQUISA-LATEX-PARA-HTML-CSS.md), [APP-DESKTOP-RUST.md](./APP-DESKTOP-RUST.md), [PACOTES-LATEX-SOB-DEMANDA.md](./PACOTES-LATEX-SOB-DEMANDA.md), [PESQUISA-LATEX-NO-NAVEGADOR.md](./PESQUISA-LATEX-NO-NAVEGADOR.md) e [PARSER-LATEX-MULTITHREAD.md](./PARSER-LATEX-MULTITHREAD.md).
- Código do compilador: [compilar.js](../../frontend/public/busytex/compilar.js), [capture.lua](../../frontend/public/busytex/capture.lua), [captura.tex](../../frontend/public/busytex/captura.tex), [medidas.tex](../../frontend/public/busytex/medidas.tex).
- Fluxo de importação: [compilar-navegador.mts](../../frontend/src/latex/compilar-navegador.mts), [persistencia.mts](../../frontend/src/ui/persistencia.mts).

**Fontes externas**

- TeXlyre BusyTeX: https://github.com/TeXlyre/texlyre-busytex e BusyTeX original: https://github.com/busytex/busytex
- Tectonic: https://tectonic-typesetting.github.io/en-US/ ; build WASM e limitações: https://www.npmjs.com/package/glyphtex-engine
- Typst: https://github.com/typst/typst ; incrementabilidade com comemo: https://docs.rs/comemo/latest/comemo/ ; Knuth–Plass otimizado: https://github.com/typst/typst/blob/main/crates/typst-layout/src/inline/linebreak.rs
- Martin Haug, *Fast typesetting with incremental compilation* (tese, 2022): https://doi.org/10.13140/RG.2.2.15606.88642 ; palestra de Laurenz Mädje, *Typst: Designing for Incrementality*: https://2026.rustweek.org/talks/laurenz/
- Texcraft/texlang: https://github.com/jamespfennell/texcraft ; latexml-oxide: https://github.com/dginev/latexml-oxide
- Salsa (red-green, rust-analyzer): https://salsa-rs.github.io/salsa/overview.html ; Adapton: https://dl.acm.org/doi/10.1145/2594291.2594324 ; *Build Systems à la Carte*: https://doi.org/10.1017/S0956796820000088
- rustybuzz (shaping, WASM e `shape_with_plan`): https://docs.rs/crate/rustybuzz/latest/source/CHANGELOG.md ; luaotfload-tool e caches de fontes: https://manpages.debian.org/testing/texlive-luatex/luaotfload-tool.1.en.html
- Knuth e Plass, *Breaking Paragraphs into Lines* (1981): https://doi.org/10.1002/spe.4380111102
- Licenças: Tectonic (MIT): https://tectonic-typesetting.github.io/en-US/ ; Typst (Apache-2.0): https://github.com/typst/typst ; texlang (MIT): https://crates.io/crates/texlang-stdlib ; latexml-oxide (CC0): https://github.com/dginev/latexml-oxide

## Anexo A — Reprodução das medições desta investigação

Os artefatos estão em `/tmp/latex-prof` (fora do repositório):

- `probe.lua`: sonda `MT_PROF` com callbacks `pre_linebreak_filter`, `post_linebreak_filter`, `start_file`, `stop_file` e `stop_run`; registra tempo total, preâmbulo, corpo, line break, captura (via `capture-wrap.lua`) e os 30 arquivos mais caros.
- `capture-wrap.lua`: envolve `dumpbox` para medir a serialização da captura.
- `worker-prof.js`: cópia de `frontend/public/busytex/compilar.js` com injeção da sonda, registro das passagens e exportação/importação do diretório `luatex-cache`; servida por interceptação de rota do Playwright.
- `run_prof.py` e `run_cache_poc.py`: harness Playwright/Chrome headless, Vite em 5273, service worker bloqueado; `run_prof.py tufte` e `run_prof.py ucd` geram os JSONs usados nas tabelas. `run_cache_poc.py` executa o worker sem cache e depois um worker novo com os 33 arquivos de cache do Tufte.

As sondas não fazem parte do produto e não foram adicionadas ao repositório. Para reproduzir a medição de produção (com service worker e fallback local de arquivos), é preciso repetir o experimento com o cache `/tex-cache.js` ativo; os tempos absolutos podem diferir, mas a decomposição relativa entre preâmbulo, corpo, captura e line break deve se manter.

