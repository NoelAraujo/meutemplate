# Pesquisa — compilar LaTeX em uma passagem: o que existe em 2026 e o que serve ao projeto

**Data:** 2026-12-19  
**Estado:** pesquisa externa e POCs pontuais em `/tmp`; nenhum código de produção alterado.  
**Escopo:** BusyTeX/LuaTeX no navegador; documentos com referências cruzadas, sumário, listas de figuras/tabelas, índice e bibliografia (Biber/BibTeX); classes ABNT/Tufte/UNIP/UCD; geometria exata de página e HTML editável. Complementa [PASSAGENS-LATEX-RAPIDAS.md](./PASSAGENS-LATEX-RAPIDAS.md) e [COMPILADOR-REESCRITA-RUST-DATAFLOW.md](./COMPILADOR-REESCRITA-RUST-DATAFLOW.md); não reabre as decisões sobre reescrever o motor, trocar a quebra de linha ou o `capture.lua`.

**Nota de método.** Buscas e leituras de documentação, código e issues na web em 2026-12-19; o conteúdo externo foi tratado como dado, não como instrução. Versões e datas foram conferidas nas fontes citadas. O piso de 3 passagens e os tempos do corpus vêm de [PASSAGENS-LATEX-RAPIDAS.md](./PASSAGENS-LATEX-RAPIDAS.md), não foram remedidos nesta rodada. Os POCs desta rodada ficaram em `/tmp/pesquisa-monoref`, `/tmp/pesquisa-html` e `/tmp/pesquisa-texpresso`. O Vite de 5273, o backend de 8765 e o sinalizador de 8766 não foram usados nem encerrados. A árvore já tinha alterações não commitadas de outros agentes; não houve stash, reset, commit ou alteração de produção.

## 0. Resumo executivo

1. **Não existe solução consolidada de uma passagem para LaTeX com layout final exato.** O único pacote recente que se apresenta como single-pass é `monoref` (LuaLaTeX, experimental, 2026); ele resolve um subconjunto, mas não preserva o layout quando os valores mudam de largura e não cobre biblatex/Biber, `cleveref`/`autoref`, `titlesec`, `varioref`, listas de figuras/tabelas, índice nem classes que não usem os níveis de seção padrão. POC desta rodada: em Tufte, uma passagem do `monoref` deu 6 páginas e sumário errado contra 5 páginas corretas do LaTeX em 3 passagens; num artigo, mudou quebras de linha em relação à saída convergida.
2. **A barreira é teórica, não só de implementação.** Referências para frente e números de página que realimentam a quebra de linha são um ponto fixo; Jaime Gaspar (TUGboat 35:1, 2014) mostra um documento em que `\pageref` fica errado por mais passagens que se dê. Chamberlin (IBM J. Res. Dev., 1987) já tratava convergência em formatação interativa. Em casos normais são 2 passagens; nos nossos três projetos complexos são 3.
3. **Os motores modernos escondem iterações; não as eliminam.** Typst usa um laço de introspecção com até 5 tentativas e `comemo` para baratear; Tectonic reexecuta até os auxiliares estabilizarem (teto de 6 passagens); TeXpresso, no navegador, diz explicitamente que referências, sumário e citações passam pelos `.aux` e precisam de mais de uma execução, até 4 ao abrir o projeto; WasmTex tem resposta incremental só para pdfTeX e mantém múltiplas passagens para LuaLaTeX. A opção realista é reduzir custo por passagem, não passar de 3 para 1.
4. **A única 'uma passagem' de verdade acontece quando não há paginação TeX.** LaTeX.js resolve referências numa passada porque não faz quebra de página TeX; LaTeXML é single-pass por projeto e resolve referências em pós-processamento sem paginar; TeX4ht continua rodando LaTeX três vezes por padrão. Em HTML/CSS, Paged.js, Vivliostyle, WeasyPrint e Prince resolvem `target-counter()` na composição; o Chrome nativo ainda não resolve (POC). Isso é uma via para documentos **HTML nativos** no nosso paginador/CSS, não para importar LaTeX com a geometria exata do TeX.
5. **Para o nosso fluxo:** manter as 3 passagens na primeira importação de Tufte/UNIP/UCD; não adotar `monoref` nem pós-patch de referências de corpo como se fosse equivalente; preservar o caminho incremental de uma passagem com auxiliares anteriores, cache de resultado/`.bbl` e worker quente. Novo eixo a acompanhar: reuso de estado do motor (snapshots de processo, JSPI, retomada) e prévia progressiva ('primeiro PDF antes de as referências assentarem'). Uma ideia in-house ainda não descartada, mas condicionada a experimento, é pós-processar apenas as listas de números de página (TOC/LOF/LOT/índice); ela não fecha enquanto houver `\pageref`/`\Cpageref` no corpo e citações BibTeX pendentes.

## 1. O problema e o critério de comparação

### 1.1 O piso atual

O documento interno já mediu o essencial:

| Projeto | Páginas | `arvore.json` P2 / P3 (bytes) | Passagem 2 / 3 (ms) | Total (ms) |
|---|---:|---:|---:|---:|
| Tufte | 40 | 443.789 / 444.211 | 2.034,5 / 2.036,0 | 9.510,2 |
| UNIP | 13 | 32.271 / 32.285 | 855,1 / 835,4 | 4.430,3 |
| UCD | 77 | 1.396.413 / 1.409.482 | 10.120,6 / 10.706,5 | 41.058,0 |

Depois da passagem 2 os auxiliares já estão estáveis, mas a passagem 2 foi composta com os auxiliares da passagem 1; só a passagem 3 compõe com os valores finais. A passagem 3 é composição, não verificação. O worker já intercepta o comando final quando há captura estável ([compilar.js](../../frontend/public/busytex/compilar.js)); o caminho incremental recompila uma vez com os auxiliares anteriores e só aceita o resultado se eles não mudarem e o log não pedir nova passagem. Isso explica por que recompilações estáveis já rodam em uma passagem, enquanto a primeira importação de um documento complexo não roda. Fonte: [PASSAGENS-LATEX-RAPIDAS.md](./PASSAGENS-LATEX-RAPIDAS.md), seções 0, 1 e 2.

### 1.2 O que uma alternativa precisa entregar

1. **Fidelidade de layout:** mesmos glifos, linhas, caixas, quebras de página, posições e contadores da execução convergida do TeX. Uma solução que troca uma palavra ou muda a quebra de uma linha não é 'só mais rápida'.
2. **Cobertura do corpus:** classes e pacotes reais (ABNT/UNIP, Tufte, UCD classicthesis), Biber/BibTeX, `hyperref`, `cleveref`, `titlesec`, listas, índice e as macros de cada classe.
3. **Editabilidade:** o resultado precisa alimentar o HTML/DOM editável e a exportação, não apenas um PDF.
4. **Navegador:** BusyTeX/LuaTeX no worker; alternativas nativas ou que exijam servidor só entram se mudarem essa decisão de produto.

Com esse critério, muitos recursos externos que parecem 'single-pass' na verdade movem o problema (para um renderizador HTML, para um motor com layout próprio, ou para o usuário, que precisa mandar atualizar).

## 2. Limites teóricos e práticos

### 2.1 Referências para frente e o arquivo `.aux`

O próprio manual do LaTeX descreve o mecanismo: o `\label` grava a informação no `.aux`; numa referência para frente, a primeira compilação mostra `??` e avisa 'Label(s) may have changed. Rerun to get cross references right'; 'resolve this by compiling the document a second time' ([Cross references, LaTeX2e unofficial reference manual](https://latexref.xyz/Cross-references.html)). O mesmo vale para `\pageref`, entradas de sumário, listas de figuras/tabelas, índice e citações: todos são valores de uma execução anterior.

O ponto que importa para nós é que **o número de página não é um dado independente do layout**: ele resulta da quebra de páginas, que depende da altura do texto, que depende das quebras de linha, que dependem da largura do texto das referências. Quando o valor de uma referência muda de largura, ele pode mudar uma quebra de linha no parágrafo; isso pode mudar a página seguinte; a página seguinte pode mudar de novo o valor da referência. É um ponto fixo.

### 2.2 Nenhum número finito garante convergência

- **Chamberlin, 1987** ([DOI 10.1147/rd.311.0058](https://doi.org/10.1147/rd.311.0058), IBM J. Res. Dev. 31(1):58–72) já descrevia, no sistema ICEF2, que referências para frente costumam exigir duas passagens, algumas exigem mais e havia detecção de convergência. É um problema antigo de formatação interativa, não uma peculiaridade do LaTeX atual.
- **Jaime Gaspar, 2014** ([TUGboat 35:1, p. 16](https://tug.org/TUGboat/tb35-1/tb109gaspar.pdf)) apresenta um arquivo LaTeX em que `\pageref` da última página está errado por qualquer número finito de execuções: o número de páginas é construído com um laço que depende do próprio `\pageref`. A carta cita ainda um contraexemplo mais 'diabólico' sem laço em [tex.stackexchange.com/questions/30674](https://tex.stackexchange.com/questions/30674).

Consequência prática: um sistema sério precisa de convergência, detecção de ciclo e fallback; não pode prometer que 'com uma passagem sempre dá'. O teto de 3 do BusyTeX é uma política de engenharia, não uma lei; o LaTeX pode precisar de mais em casos patológicos. O aviso de rerun e a comparação de auxiliares existem exatamente para isso.

### 2.3 'Uma passagem' de fora costuma ser um laço interno

A distinção que a pesquisa externa torna clara é entre **uma passagem de TeX** e **uma chamada do usuário**.
- **Typst**: o manual [Context — Compiler iterations](https://typst.app/docs/reference/context/) diz que o compilador 'processes your document multiple times'; para `locate`, primeiro fornece uma posição provisória, compõe e recompõe com a posição conhecida; o mesmo para contadores, estados e queries; se não convergir em 5 tentativas, avisa 'document did not converge within five attempts'. O código confirma `MAX_ITERS = 5` ([convergence.rs](https://github.com/typst/typst/blob/d1a58ed3/crates/typst-library/src/introspection/convergence.rs)). O ganho de velocidade vem de `comemo` (memoização incremental), não de eliminar as iterações ([comemo](https://github.com/typst/comemo)).
- **Tectonic**: a documentação diz que ele 'automatically reruns the TeX stage until its output stabilizes' ([Book, First document](https://tectonic-typesetting.github.io/book/latest/getting-started/first-document.html)); o código tem `DEFAULT_MAX_TEX_PASSES = 6` ([driver.rs](https://github.com/tectonic-typesetting/tectonic/blob/0bc95c91ca3f951ff8900f5cbbadb16930899ca5/src/driver.rs)).
- **TeXpresso (2026)**: o manual do editor no navegador diz que referências, sumário e citações 'go through the auxiliary files (`.aux`, `.toc` …), which take more than one run to settle'; ao abrir o projeto, TeX roda até 4 vezes até os arquivos pararem de mudar ([manual, seção Writing](https://edit.texpresso.app/manual.html)).
- **WasmTex**: a API expõe um callback de 'primeiro PDF enquanto referências assentam' e documenta que o resultado final ainda depende de múltiplas passagens; o recorte de passagens não é prometido (`onProgressPdf` é explicitamente provisório) ([Compiler API](https://github.com/corca-ai/wasmtex/blob/main/docs/compiler-api.md)).

Portanto, se o objetivo for 'um clique' no produto, nosso worker já oferece isso: ele executa as passagens internamente. O diferencial que o usuário pede é tempo até o resultado final; nesse ponto, o que a indústria nova oferece é **reaproveitar trabalho entre execuções e mostrar algo antes de o resultado final ficar pronto**, não uma única composição final.

## 3. Análise por solução

### 3.1 `monoref`: o único single-pass com paginação TeX que encontramos

**O que é.** Pacote de [Srikanth Mohankumar](https://ctan.org/pkg/monoref), versão 1.4 (2026/09/29), LPPL 1.3c, marcado como experimental; requer LuaLaTeX. Resolve, numa única execução, `\ref`, `\pageref`, `\lastpage`, um sumário multinível e citações numéricas simples; os links funcionam com `hyperref` usando destinos nomeados próprios. A ideia é elegante: cada página é **segurada** no gancho `shipout` (não é enviada na hora); no `\end{document}` os valores ainda desconhecidos são preenchidos nas páginas retidas e só então enviadas. O README e o fonte estão no [espelho CTAN](https://ctan.ceremade.dauphine.fr/macros/luatex/latex/monoref/README.md).

**Como resolve.** Dois truques: (a) valores desconhecidos viram caixas de largura fixa (slots) dimensionadas por um template (`\monorefpagetemplate`, default `000`, etc.); (b) um `\label` deixa um marcador invisível e, ao segurar a página, o pacote varre os marcadores e carimba a página verdadeira, evitando o deslocamento do `\value{page}` no momento do `\label`. No fim, cada slot é substituído pelo valor natural e a linha é rejustificada, **sem refazer a quebra de linha** ([monoref.lua](https://ctan.ceremade.dauphine.fr/macros/luatex/latex/monoref/monoref.lua)).

**O que promete e o que de fato cobre:**
- Cobre apenas LuaLaTeX; recalcula `\ref`, `\pageref` e `\lastpage`; coleta níveis `section`, `subsection` e `subsubsection`. **Não** cobre `chapter`/`part`, listas de figuras/tabelas nem índice.
- Citações: só `thebibliography`/`.bbl` em estilo numérico simples; quando `natbib`, `cite` ou `biblatex` estão carregados, o suporte a citações é desligado ([README](https://ctan.ceremade.dauphine.fr/macros/luatex/latex/monoref/README.md)).
- Redefine `\label`, `\ref`, `\pageref` e os comandos de seção; por isso `\autoref`, `\nameref` e `cleveref` ficam indisponíveis, e há conflito declarado com `titlesec` e `varioref`. Também é incompatível com outros pacotes que manipulam `shipout`.
- Segura o documento inteiro em memória; um valor maior que o slot estoura a linha (com aviso); um valor menor é absorvido pelo rejuste, mas a quebra de linha original é mantida.
- Por padrão **acrescenta um sumário** ao documento, mesmo que o documento não tivesse um; a opção `notoc` desliga.
- Na nossa execução do exemplo, o aviso `LaTeX Warning: Label(s) may have changed` continuou aparecendo no log. Ferramentas que decidem rerun pelo log, como o nosso worker, continuariam pedindo outra passagem sem um tratamento específico.

**POC 1 (artigo).** Com o `monoref` 1.4 e o LuaHBTeX 1.24.0 do TeX Live 2026, o exemplo `02-article.tex` do pacote gerou sumário e referências corretos em uma execução. O log, porém, manteve o aviso de rerun citado acima.

**POC 2 (quebra de linha).** Gerei artigos curtos variando o número de palavras antes de uma referência `\pageref` para uma etiqueta na página seguinte, e comparei o `monoref` (1 execução) com o mesmo documento sem `monoref`, compilado até estabilizar. Com 29 palavras de preenchimento, as quebras de linha diferem: no `monoref` a primeira linha termina em '... ut labore et'; no LaTeX convergido termina em '... ut labore'. O número de páginas coincidiu nesse caso, mas a linha não; num documento maior isso pode virar página. A causa é o slot: uma composição quebrou com a largura reservada (`000`), a outra com o valor real (`2`); a otimização global de parágrafos do TeX pode deslocar as quebras em qualquer sentido. Isso não é bug de implementação; é o limite do método.

**POC 3 (Tufte).** Um `tufte-book` mínimo com `\tableofcontents`, `\chapter`, `\section`, `\pageref` e `\ref`, com `\usepackage{monoref}`, compilou em uma execução, mas gerou 6 páginas (incluindo um sumário extra injetado pelo próprio pacote) contra 5 do mesmo documento sem `monoref` compilado 3 vezes; o sumário do `monoref` listou só '0.0 Two Sec' (faltaram os capítulos) e o `\ref` para a seção saiu vazio. O Tufte carrega `titlesec` e `natbib`/`biblatex`, exatamente os pontos que o README do `monoref` declara fora do suporte. Esse resultado é coerente com o limite documentado, não uma surpresa.

**Veredito.** O `monoref` é a prova de conceito mais direta de que dá para segurar páginas e preencher referências ao final; para o nosso corpus atual, não é adotável como solução exata. Ele não está no TeX Live 2026 desta máquina (`tlmgr info monoref` não encontrou) e exigiria ser embutido no bundle do BusyTeX, além de resolver todos os conflitos de classe. O que ele ensina é o modelo mental: **fechar a página impede a reflow, mas não desfaz a quebra já decidida**. Se o valor final tem largura diferente do slot, o layout final não é o do TeX convergido.

### 3.2 Automação de passagens: latexmk, arara, rerunfilecheck

- **latexmk** automatiza a sequência e repete a execução até resolver referências; o manual diz que, conforme os pacotes, 'four, or even more, runs may be needed' ([man page](https://manpages.debian.org/testing/latexmk/latexmk.1.en.html)). O `.fdb_latexmk` registra dependências para evitar trabalho em recompilações, mas a passagem adicional de layout continua necessária. O modo `-pvc` reexecuta quando os arquivos-mãe mudam; é automação, não uma passagem.
- **arara** executa regras declaradas em diretivas no próprio `.tex` (`% arara: pdflatex`); o número de execuções é decidido por quem escreveu as diretivas, com limite padrão de laços (10) para não iterar para sempre. Não descobre convergência ([manual](https://ctan.org/pkg/arara)).
- **rerunfilecheck** compara checksums dos arquivos auxiliares e emite avisos de rerun confiáveis; ele **continua precisando que a próxima execução leia os arquivos** ([CTAN](https://ctan.org/pkg/rerunfilecheck)). É uma melhoria de detecção, não uma eliminação de passagem. Nosso worker já combina comparação de auxiliares com avisos do log e captura oportunista.

### 3.3 Pacotes de referências: refcount, zref, cleveref, hyperref, xr, lastpage

Todos operam sobre o que foi escrito em execuções anteriores:
- `refcount` e `zref` expõem valores de rótulos de forma expandível e extensível, mas os valores vêm do `.aux`; não criam uma resolução antecipada ([refcount](https://ctan.org/pkg/refcount), [zref](https://ctan.org/pkg/zref)).
- `cleveref` escolhe o formato da referência conforme o tipo do rótulo; depende dos rótulos já presentes e é mais um consumidor do `.aux` ([CTAN](https://ctan.org/pkg/cleveref)). O UCD carrega `cleveref`, `autoref` e usa `\Cpageref`; o `monoref` não serve para isso.
- `hyperref` cria destinos e links; marcas como `\pageref` e o índice de bookmarks são escritos em arquivos próprios e estabilizam com novas execuções. O `monoref` contorna os links com destinos nomeados próprios, mas deixa de fora as construções que dependem dos comandos que substitui.
- `xr` lê o `.aux` de outro documento; o documento externo precisa ser compilado antes. Ele compartilha referências, não elimina a passagem ([manual, xr](https://latexref.xyz/xr-package.html)).
- `lastpage`/`zref-lastpage` só conhecem o total quando chegam ao fim; é o exemplo canônico de valor que depende da paginação.
- `biblatex`/Biber: o manual mostra que o `.bbl` é lido **no começo do corpo** a partir da segunda execução, portanto as citações já saem na passagem 2 (seqüência: LaTeX → Biber → LaTeX); já o BibTeX tradicional precisa de três execuções de LaTeX para definir os rótulos de citação ([biblatex manual, fluxo de trabalho](https://ctan.org/pkg/biblatex)). Isso importa: no Tufte e no UCD, que usam Biber, a terceira passagem **não** é para citações; é pela dependência de página (sumário/listas/`\pageref`). No UNIP, que usa `abntex2cite`/BibTeX, a terceira passagem pode ser necessária também para as citações. Mesmo assim, o piso medido é 3 nos três.

Nenhum desses pacotes oferece resolução de referências de página em uma passagem; os que tentam (como o `monoref`) são a exceção experimental e limitada.

### 3.4 Motores e estratégias de convergência

**Tectonic.** Reexecuta até os auxiliares estabilizarem; até 6 passagens. É XeTeX, sem Lua, portanto não executa o nosso `capture.lua`; continua sendo uma opção de PDF no desktop, já discutida no documento interno. Não resolve a primeira importação no navegador.

**Typst.** Referência de arquitetura: laço de introspecção com até 5 tentativas, com cache incremental por elemento via `comemo`. O custo das iterações é reduzido, mas a semântica de ponto fixo é a mesma; e o layout não é TeX. Serve de inspiração para um paginador próprio, não de motor para classes ABNT/Tufte.

**SILE.** Usa um arquivo `.toc` e avisa 'Notice: the table of contents has changed, please rerun SILE to update it.' ([fonte do pacote tableofcontents](https://github.com/sile-typesetter/sile/blob/master/packages/tableofcontents/init.lua)). A lógica é a mesma do LaTeX, com outro motor; não é single-pass.

**TeXpresso (editor no navegador, 2026).** ([texpresso.app](https://texpresso.app/)) Roda XeLaTeX ou LuaLaTeX no navegador, com TeX Live e pacotes sob demanda; promete 'compiles again from where you edit, not from the top'. O manual explica o mecanismo: o WebAssembly pode pausar no meio de uma execução (JSPI) e retomar do ponto da edição; mas as referências continuam passando pelos `.aux`: ao abrir o projeto, TeX roda até 4 vezes até os arquivos pararem de mudar; depois de uma edição, compila uma vez com as referências antigas e só atualiza quando o usuário manda. Limitações declaradas: só XeLaTeX/LuaLaTeX (sem pdfLaTeX), **sem Biber** (biblatex/Biber exige rodar Biber em outro lugar e adicionar o `.bbl`), sem makeindex/shell escape. Isso é uma alternativa interessante de *experiência de edição*, mas não resolve nosso caso de Tufte/UCD (Biber) e ainda precisa de passagens. O site diz que o editor é AGPLv3 e os motores são licenciados como XeTeX/LuaTeX; os links para o GitHub da versão do navegador não abriram na data (páginas 404), então não foi possível auditar o código desta rodada. O TeXpresso 'clássico' ([let-def/texpresso](https://github.com/let-def/texpresso)) é um XeTeX modificado com snapshots/rollback nativos (fork), não é a mesma implementação do navegador.

**WasmTex (2026).** SDK de navegador/Node com pdfLaTeX, XeLaTeX e LuaLaTeX, TeX Live sob demanda, SyncTeX e cache persistente ([README](https://github.com/corca-ai/wasmtex)). A documentação é explícita e útil para nós:
- **snapshots de preâmbulo** (técnica `mylatexformat`/`.fmt`) documentados para pdfTeX (o próprio documento diz que LuaLaTeX não os usa); 'LuaLaTeX does not use pdfTeX-style preamble snapshots: luaotfload's Lua state is hostile to `\dump`-based precompilation' ([engine.md](https://github.com/corca-ai/wasmtex/blob/main/docs/engine.md));
- **compilação incremental com checkpoints** também só no pdfTeX; XeLaTeX/LuaLaTeX sempre recompilam tudo; e, mesmo no pdfTeX, edições que tocam rótulos/seções caem para a compilação completa porque 'LaTeX's usual two-pass reconcile still applies' ([compiler-api.md](https://github.com/corca-ai/wasmtex/blob/main/docs/compiler-api.md));
- há um callback de **primeiro PDF enquanto referências assentam**, explicitamente provisório; o resultado final continua vindo da convergência completa;
- o build é MIT para o SDK, com os motores/pacotes sob licenças próprias.
Isso confirma, por outra implementação independente, o que o teste interno de formatos já indicava: para LuaTeX com fontes OpenType, o `.fmt` não resolve o preâmbulo, e a resolução de referências continua sendo um laço. O WasmTex não tem um `capture.lua` conhecido; trocar o BusyTeX por ele hoje significaria perder a extração de nós que sustenta a importação.

**BusyTeX/TeXlyre BusyTeX e SwiftLaTeX.** O TeXlyre BusyTeX expõe `rerun` para resolver referências/sumário/índice em múltiplas passagens ([README](https://github.com/TeXlyre/texlyre-busytex)); o nosso pipeline usa `max_tex_passes = 3` e já intercepta a saída final quando há captura estável ([busytex_pipeline.js](../../frontend/public/busytex/busytex_pipeline.js), [compilar.js](../../frontend/public/busytex/compilar.js)). O SwiftLaTeX é um motor WASM mais antigo (TeX Live 2020 na integração do TeXlyre, sem Lua) e também compila em múltiplas rodadas; não é uma alternativa de uma passagem. Nada nesses projetos oferece um modo single-pass para o layout final.

**`tenkana` (2026, nativo).** ([CTAN](https://ctan.org/pkg/tenkana)) Roda o mesmo comando TeX, mas tira snapshots do **processo** por `fork` antes de `\begin{document}` e antes de cada `\include`; uma edição retoma do último snapshot. Builds são rascunho por padrão; `--final` ainda repete até referências, citações e sumário estarem atualizados. Requer GNU/Linux x86-64 e compilador C; não roda no navegador. É a evidência mais forte de que o caminho para não repagar o preâmbulo é snapshot de processo/estado, não formato LuaTeX. Se um dia o produto tiver um backend nativo Linux, essa técnica poderia reduzir o custo por passagem, mas não eliminar a passagem.

**`rtex`/`texlode` (2026).** ([realtime-tex](https://github.com/HenryXiaoYang/realtime-tex), MIT; palestra [Real-Time LuaTeX, TUG 2026](https://tug.org/tug2026/av/d2-t15-lode-realtime/d2-t15-lode-realtime-slides.pdf)) O `rtex` recompõe ao vivo só o parágrafo editado, em ~1 ms, com um LuaLaTeX sem modificações (o `texlode` é a plataforma que segue a mesma abordagem, segundo os slides da palestra); uma compilação completa roda em segundo plano porque 'page breaks, floats, the table of contents, references and bibliographies' são globais. O `rtex` usa LuaLaTeX sem modificações e afirma que o PDF exportado é idêntico ao de uma compilação normal. Ou seja, mesmo um sistema de edição ao vivo de 2026 mantém a passagem completa para o que é global; ele melhora a latência percebida, não o número de passagens. É nativo, não é navegador.

**Callbacks do LuaTeX/LuaHBTeX.** O `monoref` demonstra que um gancho de `shipout` pode segurar páginas e editar listas de nós no fim. O que não existe é um callback que, depois de conhecer o número da página, refaça retroativamente a quebra de linha dos parágrafos já compostos. Um `pre_linebreak_filter`/`post_linebreak_filter` pode modificar a linha durante a composição, mas o número de página ainda não é conhecido; no `shipout` ele já é, e a linha já foi decidida. É exatamente o limite que o POC 2 mediu. Não encontramos engine ou pacote que contorne isso mantendo o mesmo layout do TeX.

**Formatos de preâmbulo.** A lista do LuaTeX (março/2025) traz a explicação de David Carlisle: 'dumping the format does not save Lua state nor Opentype font information' e, sem reexecutar as definições Lua, qualquer pacote que as use quebra ([thread](https://tug.org/pipermail/luatex/2025-March/008066.html)). O teste interno do projeto já tinha falhado nesse caminho; o WasmTex documenta a mesma limitação para LuaLaTeX; o `tenkana` e o TeXpresso usam estado de processo/execução, não `.fmt`. Não é um caminho de baixo risco no BusyTeX.

### 3.5 Conversores e HTML: quando 'uma passagem' é possível

- **LaTeX.js** ([site](https://latex.js.org/)): 'only needs one pass over the document instead of several. References can be filled in by remembering and later modifying the relevant part of the DOM tree.' Isso funciona porque o LaTeX.js não reproduz a paginação do TeX ('glue cannot be translated to HTML'); referências são números/estruturas de DOM, não números de página de um layout TeX. É um caminho de leitura, sem a geometria que o nosso import exige.
- **LaTeXML / latexml-oxide**: por projeto, são single-pass: o `\label` registra o rótulo para pós-processamento, e não existe o `\r@LABEL` do `.aux` ([PR #610 do latexml-oxide](https://github.com/dginev/latexml-oxide/pull/610)). Também não paginam. A ausência de múltiplas passagens é a mesma ausência de página do TeX; isso é uma limitação de fidelidade, não uma vantagem para nós.
- **TeX4ht/make4ht**: continua rodando LaTeX de verdade. O README do make4ht diz que o `htlatex` faz três chamadas ao LaTeX; existe um modo `draft` que invoca LaTeX uma vez, 'useful for the compilations of the document before its final stage, when it is not important that all cross-references work' ([make4ht README](https://github.com/michal-h21/make4ht)). O HTML resultante é corrente, não a página TeX. O modo `fast` do make4ht usa o `tenkana` para reaproveitar snapshots, o que reforça o mesmo eixo de otimização.
- **Pandoc**: resolve citações com `--citeproc` numa conversão, sem paginação; para PDF delega ao LaTeX, que volta a precisar de passagens. Não é uma fonte de layout de página.
- **plasTeX** e conversores semelhantes: parseiam para um DOM e resolvem referências no pós-processamento; sem paginação TeX. O mesmo raciocínio do LaTeX.js.
- **HTML/CSS paged media**: aqui a resolução de referências acontece no motor de layout, por `target-counter()`/`target-text()`: Paged.js, Vivliostyle, WeasyPrint e Prince suportam; o Chrome nativo (até o 157 desta rodada) não suporta — nosso teste com `print-to-pdf` não gerou nem número nem link e uma simples tabela de suporte de 2026 lista Chrome headless e wkhtmltopdf como 'No', WeasyPrint e Prince como 'Yes' ([tabela](https://dev.to/accreditly/can-i-use-it-in-a-pdf-css-support-across-html-to-pdf-engines-4n53)).

**POC 4 (HTML).** Montei uma página com dois alvos e um sumário ligado por `href`. O Chrome 157.0.8103.38, em `--headless --print-to-pdf`, imprimiu 'Sec one' e 'Sec two' sem números. Com o **Paged.js 0.4.3** carregado na mesma página e o CSS `content: ', page ' target-counter(attr(href url), page)`, o PDF saiu com 'Sec one, page 1' e 'Sec two, page 2'. Ou seja: a resolução no renderizador funciona, mas exige o polyfill/motor de paginação; e o layout passa a ser o do CSS/Paged.js, não o do TeX. Isso é aplicável a documentos HTML nativos do produto, não a uma importação que precise da geometria TeX.

### 3.6 Análise estática de passagens: AuxFlow

**AuxFlow** ([docs](https://auxflow.upayan.dev/), MIT, v1.0.0, 2026) é um analisador/compilador estático que constrói o grafo de dependências de rótulos/citações, detecta ciclos e calcula um limite conservador de passagens; o `auxflow run` verifica o plano contra os auxiliares gerados pelo motor. Não é um mecanismo para reduzir passagens: ele prevê/verifica quantas o documento vai precisar. E o modelo é pequeno: só `article`, `report` e `book` sem classe local; pacotes não modelados (biblatex, tikz, fancyhdr, tabularx etc.) e classes locais resultam em `UNKNOWN` ([pacotes e classes](https://auxflow.upayan.dev/reference/package-support.html)). Os nossos três documentos usam classes/pacotes customizados e cairiam fora. Serve, no máximo, como diagnóstico/CI; não como otimização do import.

## 4. Tabelas comparativas

### 4.1 Soluções e ferramentas externas

| Solução | Mecanismo | Uma passagem? | Fidelidade ao TeX | Serve ao import? |
|---|---|---|---|---|
| `monoref` | segura páginas no `shipout` e preenche slots no fim | sim, para subconjunto | quebra de linha pode divergir; TOC/listas/citações limitados | **não** (experimental; conflitos) |
| Tectonic | reexecuta até `.aux` estabilizar (até 6) | não | XeTeX, sem Lua/`capture.lua` | não |
| Typst | laço de introspecção (até 5) + `comemo` | não (itera) | outro layout | não; referência |
| SILE | arquivo `.toc` + pedido de rerun | não | outro layout | não |
| TeXpresso (navegador) | TeX pausável (JSPI) e retomada por edição; até 4 passagens ao abrir | não | Xe/Lua no navegador, sem Biber e sem `capture.lua` verificada | monitorar |
| WasmTex | TeX no navegador; snapshots/checkpoints documentados para pdfTeX; LuaLaTeX completo | não | TeX, mas sem extração de nós conhecida | avaliar como engine alternativo |
| tenkana | snapshots de processo (fork) antes de `\begin{document}`/`\include`; `--final` repete | não | TeX nativo em Linux | não no navegador; inspiração |
| rtex/texlode | parágrafo ao vivo; passagem completa em segundo plano | não | LuaLaTeX idêntico | não para import; UX |
| BusyTeX/TeXlyre BusyTeX/SwiftLaTeX | laço de múltiplas passagens | não | sim (BusyTeX) | atual |
| latexmk/arara/rerunfilecheck | orquestração, diretivas, checksums | não | não se aplica | não muda o piso |
| refcount/zref/cleveref/hyperref/xr/lastpage | valores via `.aux`/arquivos externos | não | não se aplica | não muda o piso |
| TeX4ht/make4ht | LaTeX real; 3 chamadas por padrão (draft = 1) | não para o final | HTML corrente, sem página TeX | não para geometria |
| LaTeXML/latexml-oxide | passada semântica única; referências em pós-processamento | sim semanticamente | sem paginação | não |
| LaTeX.js | uma passada; referências preenchidas no DOM | sim | sem paginação/glue TeX | não |
| Pandoc/`citeproc` | citações numa conversão; sem layout de página | sim para citações | sem página | não |
| Paged.js/Vivliostyle/WeasyPrint/Prince (`target-counter`) | motor de layout resolve refs de página | sim para o app | outro layout | só para HTML nativo |
| AuxFlow | grafo estático e previsão de passagens | não | não se aplica | baixa prioridade |

### 4.2 Ideias aplicáveis ao nosso fluxo

| Ideia | Por que funcionaria | Risco de incorreção | Esforço | Ganho | Veredito |
|---|---|---|---|---|---|
| Cache de resultado e de `.bbl` + worker quente (já recomendado) | recompõe o mesmo conteúdo ou reaproveita preâmbulo/pacotes; não muda layout | chave incompleta ou estado residual entre documentos | B–M | até 100% em reimportação idêntica; Biber 1,1–1,5 s; worker quente 2,55 s (Tufte) e 3,4–6,6 s (UCD) | **manter/medir** |
| Caminho incremental de uma passagem com auxiliares anteriores (já existe) | a compilação anterior já traz os valores; se nada mudar, uma passagem basta | se os auxiliares mudam, precisa cair para o fluxo completo | já feito | uma passagem por edição estável | **manter** |
| Captura progressiva das páginas da P2 enquanto a P3 roda | o usuário vê algo antes do resultado final, como o 'primeiro PDF' do WasmTex | usar a P2 como final dá geometria errada; precisa rótulo de prévia | B | latência percebida; **0** de redução real | opcional (UX) |
| Pós-processar só listas de números de página (TOC/LOF/LOT/índice) na P2 | entradas com `leader` não mudam de linha quando só o número muda; poderia eliminar a P3 de documentos sem refs de página no corpo | `\pageref`/`\Cpageref` no corpo, índice sem leader, `\lastpage`, classes que redefinem a lista, páginas absolutas do `hyperref`; ainda exige provar equivalência exata | A | no máximo 1 passagem: ~2,0 s (Tufte), ~0,85 s (UNIP), ~10,3 s (UCD) | **só pesquisa, com gate** |
| Pré-semear rótulos estruturais e citações no `.aux` | poderia poupar a passagem de citações em BibTeX (UNIP) | rótulos de seção/figure/equação e citações são estilo-dependentes; no Biber as citações já saem na P2; ainda sobra a dependência de página | M–A | até 1 passagem em documentos com BibTeX e sem refs de página | **não agora** |
| Trocar para um motor com estado retomável (TeXpresso/WasmTex/tenkana) | evita reexecutar preâmbulo e corpo inicial a cada passagem | perda de `capture.lua`, Biber ausente, classes/pacotes, disponibilidade de código e suporte de navegador | M–A | reduz custo por passagem, não o número de passagens | **avaliar como spike** |
| Fixpoint no nosso paginador/HTML/CSS (`target-counter` ou laço próprio) | o layout já é nosso e iterar custa pouco; não depende do TeX | geometria diverge do TeX; classes/perfis teriam de ser reproduzidos; Chrome nativo não tem `target-counter` | M–A | resolve refs de página para documentos nativos; não para importar LaTeX | **trilha separada** |
| Compilar capítulo/página isolado | `\include`/`\includeonly` e auxiliares por capítulo ajudam a recompilar um capítulo depois de uma compilação completa | paginação é global; mudar o comprimento de um capítulo desloca os seguintes; na primeira importação não há auxiliares | M | só edição/preview, não primeira importação | **não para o objetivo** |
| Análise estática de passagens (AuxFlow) | pode prever/limitar passagens e evitar loops | modelo não cobre biblatex/tikz/classes locais; não reduz o trabalho de layout | B | diagnóstico, não tempo de import | **baixa prioridade** |
| Formato de preâmbulo LuaTeX (`.fmt`) | reusar preâmbulo entre passagens | LuaTeX não guarda estado Lua/OpenType; já testado negativo | A | potencial de ~4,4 s/passagem (UCD) mas inviável hoje | **não** |
| Passagens em paralelo / especulativas | tentar adivinhar e verificar | dependências seriais; layout global; risco de layout errado | M–A | nenhum comprovado | **não** |

## 5. Promessa × realidade

| Promessa | O que acontece de fato |
|---|---|
| 'LaTeX em uma passagem' (monoref) | Resolve um subconjunto em LuaLaTeX, com slots de largura fixa; a quebra de linha foi decidida com larguras provisórias. No Tufte, sumário/páginas errados; no artigo, linha diferente do TeX convergido; pacotes do nosso corpus estão fora. |
| 'Compilação automática' (Tectonic/latexmk) | Automatiza e esconde o laço; Tectonic pode fazer até 6 passagens; o resultado final continua sendo o de várias execuções. |
| 'Incremental' (Typst) | O formato e o layout são próprios; a introspecção continua iterando (até 5). Incrementalidade é cache/memoização, não ausência de iteração. |
| 'Typesets as you type' (TeXpresso) | Compila do ponto da edição graças a JSPI/estado retomável; referências, sumário e citações continuam passando por `.aux` (até 4 execuções ao abrir). Sem Biber. |
| 'Snapshots de preâmbulo' (WasmTex) | Só pdfTeX; a documentação diz que LuaLaTeX não é suportado nessa técnica. No pdfTeX, edições de rótulos/seções ainda caem na reconciliação de duas passagens. |
| 'Snapshot de motor' (tenkana) | Snapshot de processo por fork; builds são draft e o modo final ainda reexecuta para referências/sumário/citações. Não funciona no navegador. |
| '1 ms' (rtex/texlode) | Só o parágrafo editado; páginas, floats, sumário, referências e bibliografia são resolvidos numa passagem completa em segundo plano. |
| 'Uma passada' (LaTeX.js/LaTeXML) | Só é possível porque não há paginação TeX; a página/geometria do nosso import não é reproduzida. |
| `target-counter` em HTML | Suportado por Paged.js/Vivliostyle/WeasyPrint/Prince; o Chrome nativo não. Funciona porque o layout pertence ao renderizador, que faz a própria iteração. |
| 'Cache/sessão quente' | Ajuda recompilações e documentos do mesmo template; não elimina a primeira composição de um documento novo. Os números internos mostram ganho condicional, não 3→1. |
| 'Análise estática evita passagens' | Prevê/limita passagens em um subconjunto; não constrói o layout; classes/pacotes do corpus ficam fora. |

## 6. O que pode ser aproveitado no nosso projeto

### 6.1 Manter o TeX como fonte da verdade e atacar custo, não o piso

O documento interno já chegava a essa conclusão; a pesquisa externa reforça que não existe atalho de uma passagem com fidelidade para o nosso corpus. A prioridade continua sendo reduzir o custo das passagens que existem: cache de resultado, cache de `.bbl`, worker/sessão quente e captura oportunista. Nada disso altera a geometria quando as chaves estão completas. O caminho incremental de uma passagem com auxiliares anteriores é correto e alinhado ao que Tectonic e outros fazem.

### 6.2 A única ideia in-house que ainda pode atacar a P3: listas com números de página

Depois da P2, boa parte do que se espera que mude no layout são valores de página em **listas** (sumário, lista de figuras, lista de tabelas e, no Tufte, índice). Essas listas normalmente usam `leader` e têm o número alinhado à direita; trocar '9' por '10' muda o preenchimento do líder, mas não a quebra da linha. Se um documento não tivesse nenhum `\pageref` no corpo, nem `\lastpage`, nem páginas absolutas do `hyperref`, nem índice sem líder, seria concebível reter as páginas da P2 e corrigir só esses números antes de entregar; a P3 deixaria de ser necessária. O `monoref` é a versão desse princípio no dispositivo do TeX, e o nosso POC mostrou por que ele falha quando a largura entra na quebra.

Para nosso corpus, essa condição **não se cumpre hoje**: o UCD tem `\Cpageref` (no capítulo de tutorial) e usa `cleveref`/`autoref`; o Tufte tem quatro `\pageref` no `main.tex` e índice; o UNIP não tem `\pageref` no `.tex`, mas usa BibTeX e tem citações que só definem os rótulos na P3. Mesmo assim, vale um experimento barato antes de descartar definitivamente:
1. Capturar a árvore da P2 e da P3 dos três projetos (com o worker instrumentado, sem tocar em produção).
2. Diferenciar apenas o texto das listas; contar quanto do layout/texto restante muda entre P2 e P3.
3. Se sobrar diferença de páginas ou referências de corpo em Tufte/UCD, o caminho de pós-patch não fecha para o corpus; se sobrar apenas lista, testar em um documento sintético e depois num projeto real.
4. Critério de adoção: o HTML/DOM e as medidas finais precisam ser **idênticos** aos da P3 (não só o número de páginas), e a regra precisa sobreviver a edições que mudem a paginação. Falhando isso, descarta-se.

Esforço: médio-alto para um mecanismo genérico de patches em nós (e alto se for via TeX, por causa dos conflitos de pacote). Ganho se funcionar: uma passagem a menos por importação — os tetos medidos são ~2,0 s (Tufte), ~0,85 s (UNIP) e ~10,3 s (UCD) de passagem quente. Como o ganho não é garantido e o risco de silenciosamente entregar geometria errada é o pior tipo de regressão, isso é pesquisa condicionada, não entrega.

### 6.3 Prévia progressiva e experiência

O WasmTex e o TeXpresso mostram uma ideia de produto que não reduz passagens, mas **reduz a espera percebida**: mostrar uma saída provisória enquanto as referências assentam e deixar claro o que ainda pode mudar. No nosso caso, a captura da P2 já existe (o worker captura nas passagens não iniciais; ver [compilar.js](../../frontend/public/busytex/compilar.js)) e custa 0,15–0,34 s. Publicar essas páginas como **prévia explícita** e substituí-las pela P3 ao final, sem permitir editar/exportar a partir da prévia, seria um ganho de UX; não deve virar o resultado canônico. O TeXpresso é um exemplo de até onde isso pode ir: depois de uma edição, compila uma vez com as referências antigas e só atualiza quando o usuário manda; no nosso fluxo, isso já é o caminho incremental quando os auxiliares não mudam.

### 6.4 Estado de motor: onde o campo está andando

O que realmente mudou entre 2025 e 2026 não foi um algoritmo de uma passagem, e sim a capacidade de **reaproveitar estado do motor**: snapshots de processo por fork no `tenkana`, pausa/retomada com JSPI no TeXpresso/Navegador, checkpoints de heap e snapshots de preâmbulo (pdfTeX) no WasmTex, e recompilação de parágrafo com um LuaLaTeX carregado no `rtex`. O teste interno mostrou que o caminho `.fmt` clássico não serve ao LuaTeX com fontes OpenType; o WasmTex documenta o mesmo; as alternativas que funcionam usam mecanismo de processo/execução, e todas preservam as múltiplas passagens lógicas.

Para o nosso BusyTeX (Emscripten), habilitar pausa/retomada ou snapshot de heap seria um projeto de engine, não uma otimização de pipeline. O TeXpresso é o concorrente mais direto a observar: se a implementação pública confirmar retomada de estado confiável em LuaLaTeX, valeria medir (a) compatibilidade com o `capture.lua` e com classes/pacotes do corpus, (b) custo real de cada passagem depois do preâmbulo, (c) suporte a Biber (hoje ausente) e (d) licença/atribuição. Até lá, não é uma alternativa de produção. O WasmTex é mais uma alternativa de SDK/engine do que de resolução de referências: os snapshots que ele tem não valem para LuaLaTeX.

### 6.5 Trilha separada: página e referências no HTML nativo

Se o produto quiser que documentos **novos**, editados em HTML, tenham sumário e referências corretos sem depender do TeX, a solução natural é o nosso paginador (ou um motor CSS paged media) resolver os valores durante a composição. O Paged.js provou que isso funciona no navegador; o Chrome nativo não tem `target-counter`, então seria necessário polyfill ou motor próprio. As iterações internas do paginador são baratas (milissegundos), diferentes das passagens TeX de segundos. Isso não é uma otimização da importação de LaTeX: troca o motor de layout e, portanto, deixa de reproduzir exatamente a geometria do TeX. A decisão de fazê-lo é de produto, não de compilador; o documento [PESQUISA-LATEX-PARA-HTML-CSS.md](./PESQUISA-LATEX-PARA-HTML-CSS.md) já recomendava não migrar para Paged.js/Vivliostyle agora, e o POC confirma que, se for feito, será uma trilha nova e limitada aos documentos nativos.

### 6.6 Ideias descartadas (e o motivo)

- **`monoref` como solução do corpus:** cobre subconjunto pequeno e não é layout-equivalente; os pacotes/classes que usamos (Biber, `cleveref`, `titlesec`, `natbib`, capítulos, listas) estão fora ou em conflito. A POC mostrou a divergência.
- **Pós-patch de referências de corpo em geral:** a largura do número muda a quebra de linha (POC 2); sem refazer a composição, não há garantia.
- **Pré-semear `.aux` para resolver tudo:** resolve rótulos estruturais que já são estáveis, não os números de página; no corpus, todos têm dependência de página (listas/`\pageref`) e o UNIP ainda tem BibTeX. No Biber, as citações já saem na P2.
- **Trocar o motor por Typst/Tectonic:** perde classes/pacotes e `capture.lua`; não é uma forma de uma passagem. Tectonic segue como opção de PDF no desktop.
- **Reescrever a resolução de refs em JS e pular a P3:** já refutado pelas medições internas; a pesquisa externa mostra que até os motores novos iteram.
- **Formatos de preâmbulo no BusyTeX:** o `\dump` não preserva Lua/OpenType; experimento interno negativo; WasmTex documenta o mesmo.
- **Capítulo/página isolado na primeira importação:** layout global e necessidade de auxiliares de todo o documento.
- **Slots de largura fixa no nosso próprio template:** reservar largura para referências só seria seguro se o documento original também tivesse sido desenhado assim; o layout deixaria de ser o do TeX para aquele documento. Pode ser uma decisão de design para documentos **novos** do produto, não para importar um `.tex` existente.
- **Medir no TeX e resolver referências no cliente:** só seria fiel se a composição fosse imutável (linhas/páginas fixas como no PDF); aí o HTML deixa de refluir e de ser editável. Se o HTML reflui, o cliente precisa recompor e a geometria muda (POC 2). Não escala para o nosso import.
- **Separar 'labels/citações' do layout e achar que isso elimina a terceira passagem:** no Biber as citações já saem na P2; o que sobra é a dependência de página. No BibTeX, pré-semear rótulos de citação pode poupar uma passagem, mas não fecha enquanto houver listas/`\pageref` defasados. As duas coisas precisam ser resolvidas juntas, e é isso que o experimento de 6.2 mede.
- **Paralelizar/especular passagens:** dependências seriais e layout global; sem ganho demonstrado.
- **Análise estática (AuxFlow) como otimização:** não cobre nossas classes/pacotes; é diagnóstico.

## 7. Recomendações priorizadas

| Ordem | Ação | Por quê | Ganho | Esforço / condição |
|---:|---|---|---|---|
| 0 | Não prometer redução de 3 para 2 na primeira importação de Tufte/UCD/UNIP; registrar o piso no produto | O piso é o estado correto hoje; qualquer promessa dependeria de pós-patch não validado | evita regressão silenciosa de geometria | imediato |
| 1 | Manter e medir o caminho incremental + caches de resultado/`.bbl` + captura oportunista; estender o worker quente por template se o fluxo de vários documentos justificar | Ganhos seguros em recompilação/reimportação; não mudam layout | até 100% em reimportação idêntica; Biber 1,1–1,5 s; worker quente medido no documento interno | B–M; memória/estado residual precisam de limite |
| 2 | Fazer o experimento de diff P2×P3 e, só se sobrar apenas lista, um POC de pós-patch das listas | É a única ideia in-house que pode eliminar a P3 sem trocar o motor; precisa ser refutada ou validada com dados | potencial de uma passagem (~2,0 s Tufte / ~0,85 s UNIP / ~10,3 s UCD) | M–A; gate de igualdade exata no DOM/medidas; Tufte/UCD têm `pageref` no corpo e o UNIP tem BibTeX |
| 3 | Opcional: publicar captura da P2 como prévia não editável enquanto a P3 roda | Reduz a espera percebida; WasmTex/TeXpresso fazem algo nesse espírito | UX, sem redução de passagens | B; deve ser rotulada como provisória |
| 4 | Acompanhar e, se houver sinal de produto, fazer spike com TeXpresso (navegador)/WasmTex | Eles atacam custo de estado/preâmbulo e latência; o campo está mudando nessa direção | potencial de corte de custo por passagem; não do número de passagens | M–A; depende de código-fonte auditável, Biber, `capture.lua` e suporte a classes |
| 5 | Se o produto decidir ter documentos nativos em HTML, prototipar resolução de refs no paginador/CSS | O motor de layout passa a ser nosso; iterações custam ms | refs/TOC corretos em HTML nativo | M–A; geometria deixa de ser TeX |
| 6 | Não pré-semear rótulos/citações nem adotar AuxFlow antes do item 2 | O ganho não se sustenta sem resolver também a dependência de página; o modelo cobre pouco do corpus | — | não fazer agora |
| 7 | Não investir em formato de preâmbulo LuaTeX, passagens paralelas ou rewrites; não adotar `monoref` | Evidência interna e externa aponta contra | — | descartado |

## 8. Limitações, riscos e o que não foi verificado

- **POCs de `monoref`** foram feitos com LuaHBTeX 1.24.0/TeX Live 2026 local, não dentro do BusyTeX; o pacote não está nesse TeX Live. Os testes de Tufte foram mínimos (não o projeto real); os resultados demonstram incompatibilidade estrutural, não uma medição completa do corpus.
- **TeXpresso no navegador** foi avaliado pela documentação e pelo site; os links para o código da versão do navegador deram 404 em 2026-12-19, então não houve auditoria de engine, snapshots ou licenças de arquivos. As afirmações sobre até 4 passagens e ausência de Biber são do manual do próprio projeto.
- **WasmTex** foi avaliado pela documentação; não foi executado com o corpus. A afirmação de que LuaLaTeX não usa snapshots de preâmbulo é da documentação do projeto.
- **Paged.js/Vivliostyle/WeasyPrint/Prince** foram avaliados por documentação e um POC mínimo com Paged.js; a fidelidade ABNT/Tufte em CSS não foi testada, e não é o objetivo desta pesquisa.
- **Não foi medido** o diff real P2×P3 do corpus; os tamanhos de `arvore.json` do documento interno mostram que o layout muda, mas não dizem se as diferenças são só listas ou também corpo. O experimento da seção 6.2 é justamente para responder isso.
- **Caches e snapshots** carregam o risco de estado residual/contaminação entre documentos; qualquer mudança nessa linha precisa de limite de memória, expiração e testes de contaminação, como já registrado no documento interno.
- **Segurança:** tanto o TeX quanto qualquer engine/snapshot executam código não confiável (macros/pacotes); novos formatos/caches e engines de terceiros ampliam a superfície e exigem auditoria de licenças e de proveniência.
- **Licenças:** `monoref` LPPL 1.3c; `tenkana` GPL-3.0-or-later; `WasmTex` MIT (motores/pacotes sob licenças próprias); TeXpresso: editor AGPLv3, motores sob licenças XeTeX/LuaTeX; `rtex` MIT; `AuxFlow` MIT; Tectonic MIT (bundle com licenças do TeX Live). Nada disso foi incorporado ao projeto; é prospecção.

## 9. Referências

### Internas
- [PASSAGENS-LATEX-RAPIDAS.md](./PASSAGENS-LATEX-RAPIDAS.md) — medições de P1/P2/P3, captura oportunista, formato de preâmbulo e recomendações.
- [COMPILADOR-REESCRITA-RUST-DATAFLOW.md](./COMPILADOR-REESCRITA-RUST-DATAFLOW.md) — decisões sobre motor, Typst/Tectonic e limites de reescrita.
- [PESQUISA-LATEX-PARA-HTML-CSS.md](./PESQUISA-LATEX-PARA-HTML-CSS.md) — conversores, editabilidade e HTML/CSS.
- [PESQUISA-LATEX-NO-NAVEGADOR.md](./PESQUISA-LATEX-NO-NAVEGADOR.md) — BusyTeX/SwiftLaTeX/TeXlyre e testes no navegador.
- [compilar.js](../../frontend/public/busytex/compilar.js), [busytex_pipeline.js](../../frontend/public/busytex/busytex_pipeline.js), [compilar-navegador.mts](../../frontend/src/latex/compilar-navegador.mts).

### Externas
- Monoref: [CTAN](https://ctan.org/pkg/monoref), [README](https://ctan.ceremade.dauphine.fr/macros/luatex/latex/monoref/README.md), [fonte Lua](https://ctan.ceremade.dauphine.fr/macros/luatex/latex/monoref/monoref.lua).
- LaTeX: [Cross references](https://latexref.xyz/Cross-references.html), [xr](https://latexref.xyz/xr-package.html), [include/includeonly](https://latexref.xyz/_005cinclude-_0026-_005cincludeonly.html).
- Teoria: [Chamberlin 1987](https://doi.org/10.1147/rd.311.0058); [Gaspar, TUGboat 35:1, 2014](https://tug.org/TUGboat/tb35-1/tb109gaspar.pdf); [TeX.SE 30674](https://tex.stackexchange.com/questions/30674).
- Ferramentas: [latexmk](https://manpages.debian.org/testing/latexmk/latexmk.1.en.html), [arara](https://ctan.org/pkg/arara), [rerunfilecheck](https://ctan.org/pkg/rerunfilecheck), [refcount](https://ctan.org/pkg/refcount), [zref](https://ctan.org/pkg/zref), [cleveref](https://ctan.org/pkg/cleveref), [biblatex](https://ctan.org/pkg/biblatex).
- Motores: [Tectonic](https://tectonic-typesetting.github.io/book/latest/getting-started/first-document.html) e [driver](https://github.com/tectonic-typesetting/tectonic/blob/0bc95c91ca3f951ff8900f5cbbadb16930899ca5/src/driver.rs); [Typst Context](https://typst.app/docs/reference/context/) e [comemo](https://github.com/typst/comemo); [SILE tableofcontents](https://github.com/sile-typesetter/sile/blob/master/packages/tableofcontents/init.lua); [TeXpresso](https://texpresso.app/), [manual](https://edit.texpresso.app/manual.html), [let-def/texpresso](https://github.com/let-def/texpresso); [WasmTex](https://github.com/corca-ai/wasmtex), [engine.md](https://github.com/corca-ai/wasmtex/blob/main/docs/engine.md), [compiler-api.md](https://github.com/corca-ai/wasmtex/blob/main/docs/compiler-api.md); [tenkana](https://ctan.org/pkg/tenkana); [rtex](https://github.com/HenryXiaoYang/realtime-tex); [palestra TUG 2026](https://tug.org/tug2026/av/d2-t15-lode-realtime/d2-t15-lode-realtime-slides.pdf).
- Navegador: [TeXlyre BusyTeX](https://github.com/TeXlyre/texlyre-busytex); [SwiftLaTeX](https://github.com/SwiftLaTeX/SwiftLaTeX); [BusyTeX](https://github.com/busytex/busytex).
- HTML: [LaTeX.js](https://latex.js.org/); [LaTeXML/PR #610](https://github.com/dginev/latexml-oxide/pull/610); [make4ht](https://github.com/michal-h21/make4ht); [Pandoc citations](https://pandoc.org/MANUAL.html#citations); [Paged.js cross references](https://pagedjs.org/en/documentation/-cross-references/); [Vivliostyle CSS](https://docs.vivliostyle.org/en/reference/supported-css-features/); [tabela de suporte HTML→PDF](https://dev.to/accreditly/can-i-use-it-in-a-pdf-css-support-across-html-to-pdf-engines-4n53); [WeasyPrint cross-references](https://doc.courtbouillon.org/weasyprint/stable/api_reference.html#cross-references), [Prince cross-references](https://www.princexml.com/doc/8.1/cross-references/).
- Análise estática: [AuxFlow](https://auxflow.upayan.dev/), [PyPI](https://pypi.org/project/auxflow/), [pacotes/classes](https://auxflow.upayan.dev/reference/package-support.html).
- Estado LuaTeX: [lista do LuaTeX, março/2025](https://tug.org/pipermail/luatex/2025-March/008066.html).

## Anexo A — Reprodução dos POCs

Os artefatos ficaram fora do repositório:
- `/tmp/pesquisa-monoref`: `monoref.dtx`, `.ins`, `.lua` e `.sty` gerados a partir do espelho CTAN; `02-article.tex`; `tufte/min.tex`; `slot/` e `search/` do teste de quebra de linha. Comandos: `tex monoref.ins`, `lualatex -interaction=nonstopmode`, `pdftotext -layout`. O teste de quebra de linha gerou artigos com N palavras; a primeira divergência foi em N=29 (linhas com 'labore' versus 'labore et').
- `/tmp/pesquisa-html`: `t2.html` (Chrome nativo), `p.html` + Paged.js 0.4.3 + `run.mjs` (Puppeteer-core, Chrome 157), PDFs e logs.
- `/tmp/pesquisa-texpresso`: slides do TUG 2026 usados na análise (não executamos o TeXpresso).

Os POCs não alteraram o repositório e não usaram as portas do Vite/backend/sinalizador.
