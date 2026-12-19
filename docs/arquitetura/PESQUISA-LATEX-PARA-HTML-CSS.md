# Pesquisa — LaTeX para HTML/CSS editável no navegador

**Data da pesquisa:** 2026-12-19  
**Escopo:** soluções open source (e produtos adjacentes) que parseiam ou convertem LaTeX em HTML/XML/AST e que ajudam a manter texto editável no navegador. A geração de PDF entra apenas como mecanismo de layout/geometria, não como saída desejada.  
**Método:** busca e leitura de documentação, repositórios, changelogs, licenças e metadados de pacotes na web. Versões, datas e licenças foram conferidas nas fontes citadas nesta data. Nenhuma ferramenta externa foi executada no corpus do projeto nesta rodada; os testes já feitos pelo time com engines e MathLive estão em `PESQUISA-LATEX-NO-NAVEGADOR.md`. Conteúdo externo foi tratado como dado, não como instrução.

**Contexto do projeto.** O `meutemplate` tem um parser semântico próprio (`frontend/src/latex/`, cerca de 4,8 mil linhas), monta HTML/CSS editável, pagina no navegador, usa BusyTeX (LuaTeX WASM) + `capture.lua` para obter geometria das páginas e exporta `.tex`. O repositório é AGPL-3.0-or-later. O parser cobre article/report/book, o modelo ITA, macros textuais, includes, bibliografia/citações, tabelas, figuras, equações e referências; o que não entende é preservado como LaTeX com aviso. Os perfis de documento (ABNT/TCC, ITA etc.) e o CSS vivem no editor, não em classes LaTeX convertidas; Tufte é uma classe-alvo da pesquisa e dos testes, não um perfil certificado do produto.

O critério de comparação usado aqui é o do produto: **o texto precisa continuar editável em estrutura (DOM/AST), haver caminho de volta para LaTeX ou para uma fonte canônica, e o layout relevante (página, classes, estilos) precisa ser reproduzido**. Leitura bonita em HTML, sozinha, não resolve o nosso caso.

---

## Resumo executivo

- **Não existe uma solução aberta que faça o conjunto do nosso produto.** Não encontramos biblioteca ou aplicação que, no navegador, parseie LaTeX, produza HTML/CSS **editável**, preserve a paginação do TeX e faça round-trip para LaTeX. O mercado se divide entre conversores de leitura (LaTeXML, TeX4ht, Lwarp, LaTeX.js, Pandoc, plasTeX), parsers/AST sem renderização (unified-latex, latex-utensils, badness), renderizadores/editor de matemática, engines que geram página (BusyTeX, SwiftLaTeX, Tectonic) e editores que editam fonte ou PDF, não HTML.
- **LaTeXML e seu sucessor Rust `latexml-oxide` são a melhor referência de fidelidade semântica.** LaTeXML é domínio público e maduro; `latexml-oxide` (CC0, beta pública, muito ativo em 2026) já move o ar5iv e os arXiv HTML Papers, converte 98% dos artigos do arXiv sem erro e produz HTML5+MathML. Nenhum dos dois preserva a paginação do TeX, faz round-trip de edição ou tem bindings nativos para Tufte/ABNT. O `latexml-oxide` é a novidade mais relevante para o nosso app desktop em Rust e para um backend opcional de alta fidelidade; o alvo WASM ainda está só planejado.
- **No navegador, LaTeX.js é pequeno mas limitado; Pandoc agora roda em WASM mas `pesa` e não conhece classes.** LaTeX.js (MIT, 0.13.2, ativo) é um conversor JS nativo, mas não carrega pacotes nativos, não cria AST intermediário e implementa pacotes em JavaScript (sem ABNT/Tufte). Pandoc (GPL-2.0-or-later, 3.15) compila para WASM desde a 3.9 e tem AST próprio, mas não carrega classes/pacotes e não dá layout; o binário npm tem ~60 MB descompactados. Serve como fallback experimental, não como núcleo.
- **Os parsers de LaTeX não resolvem a camada que nos interessa.** `latex-utensils` e `unified-latex` (MIT) produzem ASTs úteis, mas não renderizam HTML, não expandem macros/includes e não conhecem classes brasileiras. Trocar o nosso parser por eles substituiria apenas a camada lexical, mantendo toda a semântica que hoje mora no parser próprio. `badness` (Rust, CST lossless, LSP/formatter) é útil para o app desktop, não para converter conteúdo.
- **Matemática: MathLive continua sendo a escolha certa.** É o único componente aberto, já embarcado, com edição WYSIWYG de matemática no navegador. KaTeX, MathJax e Temml são renderizadores estáticos; Temml é um bom candidato para **exportar MathML** (acessibilidade/impressão), mas MathML não é, por si, uma superfície de edição.
- **A geometria de página continua dependendo de um motor TeX real.** BusyTeX, via callbacks do LuaTeX, permite nosso `capture.lua` (glifos, caixas, linhas, figuras e fórmulas por página). SyncTeX é o mecanismo portável (BusyTeX/TeXlyre, SwiftLaTeX, Tectonic), porém mais grosso. SwiftLaTeX está menos ativo, usa TeX Live antigo e não tem Lua; Tectonic (MIT, Rust) não tem Lua e nos faria perder o `capture.lua`. Não há motivo para trocar o BusyTeX agora.
- **Editores adjacentes recentes validam partes do nosso desenho, mas não o substituem.** Texpile (AGPL, desktop, editor visual + fonte `.tex` canônica + preview LuaLaTeX), PairTeX (MIT, HTML via make4ht com edição que vira feedback) e Manuscriptor (MIT, blocos HTML ancorados em bytes do `.tex`) mostram que o caminho 'texto editável + fonte LaTeX' faz sentido, mas cada um abre mão de algo que temos (browser, round-trip ou geometria TeX). O modo Rich Text do Overleaf é proprietário e não é reutilizável. O MeenyLaTeX (Elm, BSD-3, 15.2.0), usado pelo Scripta, é o componente aberto mais próximo de um ciclo HTML↔fonte com volta para LaTeX — porém para um subconjunto de LaTeX e sem layout/classes; vale pelas ideias de mapa parágrafo↔fonte e atualização incremental.
- **Recomendação:** **manter parser próprio + BusyTeX**, com **hibridismo seletivo**. Avaliar `latexml-oxide` como backend opcional de alta fidelidade (importação/leitura e app Rust, depois WASM); não adotar LaTeXML, TeX4ht, Lwarp ou Pandoc como parser principal; manter MathLive e estudar Temml para MathML; usar LaTeX.css/Tufte CSS só como referência visual; não migrar o layout para Paged.js/Vivliostyle agora. Licenças: o projeto AGPL-3.0-or-later convive com todas as opções citadas, com atenção a GPL-2.0 sem cláusula 'or later' (LaTeX2HTML), LPPL e às obrigações de arquivos de terceiros (notices) do `latexml-oxide`.

---

## 1. O que já temos e como comparar

| Peça do projeto | Onde | Papel |
|---|---|---|
| Parser semântico e blocos | `frontend/src/latex/parser.mts`, `projeto.mts`, `blocos.mts` e módulos irmãos | Converte LaTeX em blocos editáveis; expande includes, macros limitadas, bibliografia, citações, tabelas, figuras, equações e modelo ITA. |
| Paginação e perfis | `frontend/src/paginar.ts`, CSS em camadas e perfis de documento (ABNT/TCC, ITA etc.) | Monta HTML/CSS editável e aplica as regras de aparência ao documento. |
| Geometria | `frontend/public/busytex/capture.lua`, executado no BusyTeX | Lê as listas de nós do LuaTeX e grava, por página, glifos/linhas, figuras e réguas, sem depender de PDF. |
| Exportação | `frontend/src/exportar.ts` e módulos de exportação | Devolve `.tex` a partir do documento. |
| Licença | `LICENSE` | AGPL-3.0-or-later. |

Os critérios de avaliação das soluções externas são:

1. **Editabilidade real:** o conteúdo existe como texto/estrutura editável (DOM ou AST), não apenas como imagem, glifo ou página.
2. **Volta para LaTeX:** existe caminho de volta (ou a fonte continua canônica e a edição é escrita nela).
3. **Cobertura:** macros, includes, classes/pacotes (ABNT, Tufte, ITA), bibliografia e matemática.
4. **Runtime:** funciona no navegador? Precisa de servidor, Perl, Python ou TeX Live local?
5. **Layout:** preserva paginação/margens/estilo do TeX ou apenas gera HTML corrente?
6. **Maturidade e licença:** versão, atividade, manutenção, compatibilidade com o nosso AGPL.
7. **Peso e segurança:** tamanho no navegador, tempo de conversão e se executa código LaTeX (shell escape/macros).

---

## 2. Tabela comparativa

> **Leitura das datas.** 'Atividade' é o último push do repositório/versão, não uma medida de qualidade. Versões e licenças foram extraídas de GitHub, npm, PyPI, CTAN e sites oficiais na data da pesquisa. Tamanhos de pacote npm são os **descompactados**, não o bundle final minificado/gzip.

### 2.1 Conversores e frameworks LaTeX → HTML/XML

| Solução | Licença | Runtime | Versão/atividade | Saída | HTML/AST editável? | Cobertura e limites |
|---|---|---|---|---|---|---|
| **LaTeXML** | Domínio público / CC0 | Perl | 0.8.8 (2024-02); repositório ativo em 2026-09 | HTML5+MathML, XML, EPUB, JATS | Não; leitura | Bindings para classes/pacotes; matemática robusta. Sem binding nativo para tufte-book e abntex2 (OmniBus); sem paginação TeX. |
| **latexml-oxide** | CC0 | Rust | 0.8.x (beta); repositório ativo em 2026-12 | HTML5+MathML, XML, EPUB | Não; leitura | 98% dos artigos arXiv; lê `.sty`/`.cls` sem binding; bindings em Rhai. WASM ainda planejado; sem paginação TeX. |
| **LaTeX.js** | MIT | TypeScript/Peggy | 0.13.2; repositório ativo em 2026-12 | HTML5 + CSS | Não | Classes/pacotes pré-implementados em JS; não carrega pacotes nativos; sem AST intermediário; sem BibTeX completo; sem paginação TeX. |
| **Pandoc / pandoc-wasm** | GPL-2.0-or-later | Haskell; WASM desde 3.9 | 3.15 (2026-12); pandoc-wasm 1.2.0 | AST/JSON, HTML5 (MathML/KaTeX/MathJax) | Não; AST programável | Ampla em prosa/matemática; macros só via extensão/limites; classes/pacotes não são carregados; sem paginação TeX. |
| **plasTeX** | MIT | Python | 3.1; repositório ativo em 2026-01 | DOM Python → HTML via templates | Não; DOM programável | Extensível; classes/pacotes precisam ser implementados em Python; server-side; sem paginação TeX. |
| **TeX4ht / make4ht** | LPPL-1.3c / LPPL-1.3 | TeX + Lua | make4ht 0.4e (2026-02); ativo | HTML/XML/ODT/MathML | Não | Usa LaTeX real; classes/pacotes carregam; boa cobertura; HTML corrente, não página TeX; exige TeX Live e executa a fonte. |
| **Lwarp** | LPPL-1.3 | LaTeX + texlua | 0.922 (2026-06) | HTML5 (MathJax ou SVG) | Não | Muitos pacotes; exige TeX/Poppler/Perl; exportação semântica, sem paginação TeX. |
| **Tralics** | CeCILL | C++ | 2.15.4; sem releases recentes | XML | Não | Uso histórico do Inria; configuração própria; estagnado. |
| **LaTeX2HTML** | GPL-2.0 | Perl | ativo em 2026-10 | HTML | Não | Clássico; não usa TeX; cobertura datada; sem paginação TeX. `LICENSE` GPLv2; conferir 'or later'. |
| **HEVEA** | QPL-1.0-INRIA-2004 + LPPL + GPL-2.0+ (Fedora) | OCaml | 2.38; ritmo baixo | HTML5 | Não | Subconjunto amplo e rápido; clássico; sem paginação TeX. |
| **smarr/latex-to-html5** | MIT | TeX4ht + Python | repositório de 2023; experimental | HTML5 semântico | Não | Pós-processa a saída do TeX4ht; projeto 'highly experimental'; não é biblioteca. |
| **ar5iv / ar5ivist** | MIT | LaTeXML/latexml-oxide | ar5iv ativo em 2026-12; ar5ivist com latexml-oxide 0.8.0 | HTML5 estilo ar5iv | Não | Perfil/serviço de alta fidelidade para arXiv; não é conversor genérico nem editor. |

### 2.2 Parsers/AST e ferramentas de análise

| Solução | Licença | Runtime | Versão/atividade | O que oferece | Limite principal |
|---|---|---|---|---|---|
| **latex-utensils** | MIT | TypeScript | 7.0.0; repositório ativo em 2026-09 | AST com locais e comentários; parser de BibTeX; base de ferramentas de linting | Sem renderização; não expande macros nem resolve includes; não conhece classes. |
| **unified-latex** | MIT | TypeScript | 1.8.4; repositório ativo em 2026-11 | AST, manipulação, plugins unified, impressão de volta para LaTeX; conhecimento de alguns pacotes CTAN | Sem TeX completo e sem renderização HTML; adaptadores para os nossos blocos ainda seriam nossos. |
| **badness** | MIT | Rust | 0.22.x; repositório ativo em 2026-12 | CST lossless, LSP, formatador, linter | Muito novo (2026-06); sem renderização; foco em edição/ferramentas. |
| **pulldown-latex** | MIT | Rust | ativo em 2026-08 | Parser de matemática → MathML | Só matemática; não é parser de documento. |
| **texform** | Apache-2.0 | Rust (bindings JS/Python) | ativo em 2026-12 | AST de matemática, edição/normalização, base de 850+ comandos | Só matemática; projeto jovem. |

### 2.3 Engines, editores e produtos adjacentes

| Solução | Papel | Licença | Runtime | Versão/atividade | Texto editável? | Geometria/layout | Uso para nós |
|---|---|---|---|---|---|---|---|
| **BusyTeX (TeXlyre BusyTeX)** | Motor TeX WASM | AGPL-3.0-or-later | LuaTeX/XeTeX/pdfTeX em WASM | npm 1.4.1 (2026-10); TeX Live 2026; ~32 MB wasm + 90–400 MB de dados | Não (gera PDF) | Callbacks do LuaTeX; SyncTeX | Manter; é a base do `capture.lua`. |
| **SwiftLaTeX** | Motor TeX WASM + editor | AGPL-3.0 | C++/JS | repositório parado em 2024-06; TeX Live 2020 no TeXlyre | Não (PDF; WYSIWYG WIP) | PDF/SyncTeX; versão anterior anunciava SVG + SyncTeX | Não trocar: menos ativo, TeX mais antigo, sem Lua. |
| **Tectonic** | Motor TeX | MIT | Rust/XeTeX | 0.17.0 (2026-07) | Não (PDF) | SyncTeX; sem Lua | Alternativa de PDF no app Rust; perderia o `capture.lua`. |
| **TeXlyre** | Editor web | AGPL-3.0 | React/TS/Yjs + BusyTeX/SwiftLaTeX | repositório ativo em 2026-12 | Fonte; não HTML | PDF + SyncTeX (somente com BusyTeX) | Reaproveitar padrões de integração e Yjs; não é biblioteca de conversão. |
| **Texpile** | Editor desktop visual | AGPL-3.0 | TypeScript (desktop) | repositório ativo em 2026-12 | Texto formatado editável + LaTeX bruto como 'chips'; `.tex` é a verdade | Preview LuaLaTeX incremental | Referência arquitetural mais próxima; AGPL; não é web. |
| **PairTeX** | Camada de revisão HTML | MIT | Python/JS + make4ht | repositório ativo em 2026-10 | HTML de leitura; edições viram feedback | HTML semântico do TeX4ht; sem página TeX | Referência para revisão e âncoras de fonte; não substitui o parser. |
| **Manuscriptor** | Editor local de manuscrito | MIT | Python + Pandoc + TeX | repositório ativo em 2026-11 | Blocos HTML que sabem os bytes do `.tex`; edição grava `.tex` | HTML via Pandoc; sem geometria TeX | Referência para mapeamento bloco↔fonte. |
| **Overleaf Rich Text** | Produto comercial | Proprietário | Web | ativo | Rich text ↔ fonte LaTeX | Renderização própria | Só referência de mercado; sem código reutilizável. |
| **Modern-LaTeX-Editor** | Editor web rich text | AGPL-3.0 | JavaScript | repositório de 2026-06 | Rich text ↔ `.tex` | HTML/CSS; KaTeX; sem classes/pacotes | Prova de conceito; não cobre nosso escopo. |
| **Curvenote Editor** | Editor científico ProseMirror | MIT | TypeScript | repositório de 2025-03 | Modelo editável | Próprio | Possível base de editor, não de conversão. |
| **MeenyLaTeX (MiniLaTeX)** | Biblioteca de HTML + roundtrip | BSD-3-Clause | Elm | 15.2.0; ativo em 2026 | Parcial: HTML com `data-line` e atualização incremental; edição no host/fonte | Subconjunto; sem classes/pacotes/TeX layout | Referência de padrão para mapa parágrafo↔fonte e exportação LaTeX. |

### 2.4 Matemática, CSS e paginação HTML

| Solução | Papel | Licença | Versão/atividade | Editável? | Uso para nós |
|---|---|---|---|---|---|
| **MathLive** | Editor WYSIWYG de matemática | MIT | 0.111.4 (2026-12) | Sim (matemática) | Manter; já está embutido no projeto. |
| **KaTeX** | Renderizador estático | MIT | 0.19.1 (2026-12) | Não | Prévia/impressão; não é editor. |
| **MathJax** | Renderizador estático completo | Apache-2.0 | 4.1.3 (2026-07) | Não | Alternativa completa; mais pesado. |
| **Temml** | TeX → MathML | MIT | 0.14.1 (2026-12) | Não | Candidato a exportação MathML/acessibilidade. |
| **MathML** | Formato semântico de matemática | W3C | — | Não é UI | Intercâmbio/saída; edição pela MathLive. |
| **LaTeX.css** | CSS que 'parece LaTeX' | MIT | 1.14.0; repositório ativo em 2026-05 | Não | Só referência visual; conflita com nossas camadas/perfis. |
| **Tufte CSS** | CSS no estilo Tufte | MIT | ativo em 2026-06 | Não | Referência para um eventual perfil Tufte e marginais. |
| **Paged.js** | Paginação de HTML/CSS | MIT | ativo em 2026-12 | Não | Alternativa/complemento experimental; não entende LaTeX. |
| **Vivliostyle** | Composição CSS de páginas | AGPL-3.0 | ativo em 2026-12 | Não | Idem; não usar como fonte de layout ABNT/Tufte. |

### 2.5 Cobertura transversal (macros, includes, classes, bibliografia, matemática)

- **Quem executa TeX de verdade** (TeX4ht, Lwarp e os engines BusyTeX/SwiftLaTeX/Tectonic) ganha macros, includes, `.bib` (via BibTeX/Biber) e classes do TeX Live 'de graça', porque quem processa é o próprio TeX; o preço é executar a fonte e não ter modelo editável.
- **Quem reimplementa** (LaTeXML/`latexml-oxide`, plasTeX, LaTeX.js, Pandoc e o nosso parser) precisa de bindings/regras para pacotes e classes. LaTeXML/`latexml-oxide` vão mais longe (bindings + leitura de `.sty`/`.cls`); LaTeX.js implementa um subconjunto em JavaScript; Pandoc mapeia para a AST dele sem classes; o nosso parser tem regras semânticas próprias (includes, BibTeX/BibLaTeX, citações, tabelas, figuras, equações, ITA), mas um subconjunto menor de macros/classes.
- **ABNT/Tufte/ITA:** nenhum conversor fora do TeX tem suporte nativo comprovado; classes que dependem do layout do TeX (margens, capa, pré-textuais, marginais) não se traduzem automaticamente para HTML. Nessa dimensão, nossos perfis (ABNT/TCC etc.) e o modelo ITA são vantagem competitiva para as classes que já suportamos; Tufte é alvo a testar.
- **Bibliografia:** nos que rodam TeX, é responsabilidade do BibTeX/Biber original; em LaTeXML/`latexml-oxide`, depende de bindings e dos arquivos de bibliografia; em Pandoc, depende de citeproc/CSL; o nosso parser lê e ajusta citações e bibliografia do projeto, mas não é um CSL/estilo ABNT completo em todos os casos.
- **Matemática:** os motores TeX fazem a composição real (é o que usamos para geometria); os conversores HTML entregam MathML/KaTeX/MathJax (leitura); o editor precisa da MathLive (edição). São papéis distintos; nenhum componente faz os três sozinho.

### 2.6 Peso e desempenho (referência rápida)

- **Navegador (tamanho npm descompactado):** latex.js 14,9 MB; pandoc-wasm 59,66 MB; latex-utensils 0,89 MB; núcleo unified-latex 0,13 MB; MathLive 5,51 MB; KaTeX 3,86 MB; MathJax 19,05 MB; Temml 2,09 MB; LaTeX.css 8,35 MB. São tamanhos de pacote, não do bundle final; servem para ordem de grandeza.
- **BusyTeX:** ~32 MB de wasm + 90–400 MB de dados. No projeto, a primeira compilação ficou em 6–22 s e as seguintes abaixo de 1 s com o bundle básico (~128 MB), conforme [`PESQUISA-LATEX-NO-NAVEGADOR.md`](./PESQUISA-LATEX-NO-NAVEGADOR.md).
- **Server-side:** TeX4ht/Lwarp exigem TeX Live + Poppler/Perl; `latexml-oxide` é binário Rust nativo (o `ar5ivist` relata ~2 min por artigo arXiv em Docker); LaTeXML é Perl e lento para escala; plasTeX é Python.
- **Cuidado:** nenhum desses números foi remedido no nosso corpus nesta pesquisa. Qualquer adoção deve incluir benchmark de tempo, memória e tamanho no nosso ambiente.

---

## 3. Análise por solução

### 3.1 LaTeXML — a referência aberta de conversão semântica

[LaTeXML](https://github.com/brucemiller/LaTeXML) é um programa Perl que traduz TeX/LaTeX para XML próprio e, a partir dele, para HTML5+MathML, XML, EPUB e JATS. Ele não compila PDF: o modelo é uma árvore de documento semântica, com *bindings* para classes e pacotes. É domínio público/CC0 ([notices](https://math.nist.gov/~BMiller/LaTeXML/notices.html)) e a versão estável é a 0.8.8, de fevereiro de 2024, com desenvolvimento ativo no repositório em 2026.

**Cobertura.** É a implementação aberta mais madura para documentos científicos: excelente em matemática, seções, tabelas, referências e muitos pacotes via bindings. A cobertura de classes é feita por binding, não automaticamente: a lista de usuários registra que `tufte-book` não tem suporte nativo ([thread](https://lists.informatik.uni-erlangen.de/mailman3/hyperkitty/list/latexml@lists.informatik.uni-erlangen.de/message/TXAUCUICF3BWOCIMQHSMZ4YHMTO4J2WY/)) e um log real do ar5iv mostra `abntex2` sem binding, caindo em OmniBus ([exemplo](https://ar5iv.labs.arxiv.org/log/1806.08830)). Ou seja: mesmo a melhor opção aberta não entrega ABNT/Tufte de fábrica.

**Edição e layout.** O HTML/XML é de leitura: não há editor, não há round-trip para LaTeX e não há preservação de paginação TeX. O layout final é responsabilidade de CSS do lado do navegador, não das caixas do TeX. Para o nosso caso, o LaTeXML serve como **referência de cobertura e de AST semântico**, não como parser do editor.

**Desempenho e uso.** Por ser Perl, é lento para grandes volumes; foi justamente essa a motivação declarada do `latexml-oxide`. Em um backend, um processo `latexml`/`latexmlc` poderia gerar um HTML de alta fidelidade em modo leitura; no navegador, não há build pronto. A licença permissiva e a maturidade o tornam o candidato padrão para um serviço de publicação, não para o nosso caminho editável.

### 3.2 latexml-oxide — o fato novo mais importante

[latexml-oxide](https://github.com/dginev/latexml-oxide) é uma reimplementação em Rust do LaTeXML, em beta pública, licenciada em CC0. O README afirma que ela move o ar5iv e os arXiv HTML Papers e converte 98% dos artigos do arXiv sem erro. O projeto é muito ativo (repositório atualizado em 2026-12), tem [changelog](https://github.com/dginev/latexml-oxide/blob/main/CHANGELOG.md) com versões 0.8.x e um artigo associado (arXiv:2605.16562).

**O que ele agrega.** Mantém o modelo de bindings do LaTeXML, mas lê `.sty`/`.cls` sem binding, tem bindings em Rhai para pacotes e produz HTML5+MathML, XML e EPUB. A cobertura de 98% do arXiv é qualitativamente superior à do nosso parser para documentos acadêmicos gerais. Ele é escrito exatamente na linguagem do futuro app desktop em Rust e tem um plano formal de WASM (`wasm32-wasip1` + `browser_wasi_shim`, em Web Worker) marcado como **planejado**, não implementado ([plano](https://github.com/dginev/latexml-oxide/blob/main/docs/release/WASM_COMPATIBILITY_PLAN.md)).

**Limites para nós.** Continua sendo conversão de leitura: sem edição, sem round-trip e sem paginação TeX. As classes são resolvidas por leitura de `.cls`/bindings, o que melhora muito, mas não garante fidelidade a classes brasileiras ou a Tufte sem teste e possivelmente sem bindings próprios. O projeto oferece um editor web de demonstração em `latexml.rs/editor`, mas a documentação não o apresenta como editor de AST nem como caminho de round-trip. A distribuição dos binários embute material de terceiros com licenças próprias (formatos do TeX Live LPPL, libxml2 MIT, libmarpa, libkpathsea LGPL, `ar5iv.css` MIT); quem distribuir precisa carregar os avisos.

**Segurança.** O `ar5ivist` recomenda desabilitar shell escape (`LATEXML_DISABLE_SHELL_ESCAPE=1`), o `latexml-oxide` tem `--paranoid-input` e orienta rodar sem rede para fontes não confiáveis; bindings Rhai podem alterar a conversão. Ainda assim, é um caminho muito mais controlado que executar TeX arbitrário.

**Reaproveitamento.** É o melhor candidato a **backend opcional de alta fidelidade** para importar documentos que o nosso parser não cobre, gerar uma visualização de leitura, ou servir de base para o app desktop em Rust. Se e quando o WASM amadurecer, pode virar um caminho *client-side* de importação. Hoje, no navegador, exigiria servidor ou binário nativo.

### 3.3 LaTeX.js — JS nativo, escopo pequeno

[LaTeX.js](https://github.com/michael-brade/latex.js) (MIT, 0.13.2, ativo em 2026-12) é um conversor TypeScript/PEG (peggy) que roda 100% no navegador e também como CLI (Node 22+). Produz HTML5 + CSS, com a promessa de que o HTML 'é exatamente o que o LaTeX emitiria'. A [página de limitações](https://latex.js.org/limitations.html) é explícita: pacotes LaTeX nativos não são carregados (macros precisam ser implementadas em JavaScript), não há AST intermediário, condicionais TeX e muitos recursos não existem, e há diferenças de caixas/linhas. A [página de uso](https://latex.js.org/usage.html) mostra que a saída é um DOM que pode ser manipulado em JavaScript, mas não existe um caminho de volta para LaTeX.

**Para nós.** É a opção mais leve (14,9 MB descompactado no npm, sem TeX Live) e poderia gerar uma prévia para documentos simples. Porém não carrega classes/pacotes (logo, sem ABNT/Tufte), não expande includes/macros reais, não tem BibTeX e não preserva layout TeX. Substituir nosso parser por ele seria um retrocesso em parte do que já cobrimos (includes, citações, perfis, exportação). Pode servir como *fallback* de prévia simples ou fonte de ideias de CSS, não como núcleo.

### 3.4 Pandoc / pandoc-wasm — amplo, mas não é um editor

[Pandoc](https://github.com/jgm/pandoc) (GPL-2.0-or-later) é um conversor universal com AST próprio (documentado; serializável em JSON). A versão 3.15 é de dezembro de 2026; desde a 3.9 (fevereiro de 2026) o Pandoc pode ser compilado para WASM e existe o app oficial em `pandoc.org/app`. O wrapper [pandoc-wasm](https://github.com/pandoc/pandoc-wasm) (npm 1.2.0, dez/2026) roda em navegador e Node; o pacote npm tem ~59,7 MB descompactados. A leitura de LaTeX cobre muito da prosa, listas, tabelas, figuras, matemática e citações; a escrita HTML suporta MathML, KaTeX ou MathJax.

**Limites.** Pandoc não carrega classes ou pacotes: o documento é mapeado para a AST do Pandoc, que não tem a noção de página, margem ou estilo de classe. A extensão `latex_macros` expande macros para matemática/LaTeX bruto, não transforma o leitor em um TeX completo ([manual](https://pandoc.org/MANUAL.html#latex-macros)). O round-trip LaTeX é lossy e não preserva macros/classes. Não há layout TeX nem HTML editável com semântica de edição. Para nós, é útil como conversor de/para outros formatos ou *fallback* de importação; não como parser principal. Se adotado, a GPL-2.0-or-later é compatível com o nosso AGPL via GPLv3, mas exige o cumprimento das obrigações de fonte/avisos ao distribuir o WASM.

### 3.5 plasTeX — framework extensível, server-side

[plasTeX](https://github.com/plastex/plastex) (MIT, 3.1, ativo em 2026-01) processa LaTeX em Python e cria um DOM próprio; os *outputs* (HTML, etc.) são gerados por templates Jinja. É um framework, não um conversor de linha de comando: classes e pacotes são implementados em Python e a extensibilidade é o ponto forte. Não é um parser de TeX completo nem tem renderização/paginação TeX; não é uma biblioteca de navegador (exigiria Pyodide ou servidor). Para nós, a semântica em Python seria um segundo modelo de documento; baixo reaproveitamento direto frente ao nosso parser. Poderia servir para publicação HTML server-side em um projeto que já fosse Python.

### 3.6 TeX4ht / make4ht — cobertura via TeX real

[TeX4ht](https://ctan.org/pkg/tex4ht) / [make4ht](https://ctan.org/pkg/make4ht) (LPPL-1.3c / LPPL-1.3; make4ht 0.4e, 2026-02) não tentam reimplementar o parser: usam o próprio LaTeX, com muitas modificações de macros, e processam o DVI auxiliar resultante. Isso dá cobertura excelente de pacotes/classes (porque o TeX real carrega o `.cls`) e saídas HTML, XML, MathML, ODT e DocBook. Mas o HTML gerado é corrente, semântico, não a página do TeX; e não há edição. Exige TeX Live e executa a fonte (atenção a fonte não confiável/shell escape). O [PairTeX](#313-editores-e-produtos-adjacentes) usa make4ht como renderer padrão. Poderia ser um exportador server-side de alta cobertura, mas não se encaixa no nosso caminho editável e a integração no navegador exigiria toda a stack de TeX (não há build WASM pronto).

### 3.7 Lwarp — HTML5 a partir do próprio LaTeX

[Lwarp](https://ctan.org/pkg/lwarp) (LPPL-1.3, 0.922 em 2026-06) é um pacote LaTeX que usa o LaTeX para processar o documento e gerar tags HTML; a matemática sai em MathJax ou SVG, e centenas de pacotes são suportados. Requer LaTeX/LuaLaTeX/XeLaTeX, Poppler e Perl; tem script `texlua` para automatizar compilação, índice e imagens. É uma das melhores alternativas abertas para **publicar** um documento LaTeX em HTML5, mas não é um parser reutilizável, não gera AST editável e não preserva a paginação TeX. A adoção no navegador teria o mesmo obstáculo de TeX Live completo. Vale como referência de cobertura de pacotes e de mapeamento semântico, não como motor do editor.

### 3.8 Clássicos, perfis e ar5iv

- **[Tralics](http://www-sop.inria.fr/marelle/tralics/)** (CeCILL, C++, 2.15.4): tradutor LaTeX→XML usado pelo Inria desde 2002; ainda empacotado, mas sem evolução relevante. Sem HTML direto, sem edição, sem layout; não recomendo para novos desenvolvimentos.
- **[LaTeX2HTML](https://github.com/latex2html/latex2html)** (GPL-2.0, Perl): clássico ainda mantido (repositório ativo em 2026-10), saída HTML, sem engine TeX. O `LICENSE` é a GPLv2 (não confirmei cláusula 'or later'); se for only, pede cuidado em reutilização de código; como ferramenta separada, não resolve edição/layout.
- **[HEVEA](http://hevea.inria.fr/)** (OCaml; QPL-1.0-INRIA-2004 com exceção, LPPL-1.3a e GPL-2.0-or-later, segundo o [pacote Fedora](https://packages.fedoraproject.org/pkgs/hevea/hevea/)); versão 2.38, saída HTML5, subconjunto amplo de LaTeX, ritmo baixo. Mesmo perfil: leitura, sem edição/layout.
- **[smarr/latex-to-html5](https://github.com/smarr/latex-to-html5)** (MIT): configuração para TeX4ht + `tidy` + pós-processamento em Python que prioriza elementos semânticos e CSS; o próprio README diz 'highly experimental'. Confirma a estratégia de usar TeX4ht e descartar a página TeX em favor de HTML semântico; não é biblioteca para nós.
- **[ar5iv](https://github.com/dginev/ar5iv)** e **[ar5ivist](https://github.com/dginev/ar5ivist)** (MIT): o primeiro é o serviço que converte artigos arXiv para HTML5; o segundo é um comando pronto que usa `latexml-oxide` e o perfil ar5iv. O README do `ar5ivist` fala em ~2 minutos por artigo arXiv em média (Docker) e em imagem Docker customizável. São referências de pipeline de alta fidelidade e de perfil de CSS, não bibliotecas de edição. O `ar5iv.css` (MIT) é um possível insumo visual para um modo 'leitura acadêmica', mas o DOM é o do LaTeXML, não o nosso.

### 3.9 Parsers e ASTs (sem renderização)

**[latex-utensils](https://github.com/tamuratak/latex-utensils)** (MIT, 7.0.0, ativo em 2026-09; 0,89 MB descompactado): parser TypeScript com AST, localização, comentários e parser de BibTeX; deriva de LaTeX.js e do `latex-parser` do siefkenj. É usado em ferramentas de linting e serve bem para 'onde está cada macro'. Não renderiza HTML, não expande macros/includes e não resolve classes. **Reuso possível:** camada de análise/diagnóstico e mapa de posições; não substitui `parser.mts` + módulos semânticos.

**[unified-latex](https://github.com/siefkenj/unified-latex)** (MIT, 1.8.4, repositório ativo em 2026-11; núcleo com 0,13 MB descompactado): monorepo de pacotes para parsear, manipular e **imprimir de volta** ASTs de LaTeX, com plugins do ecossistema unified e conhecimento de alguns pacotes CTAN. É a opção JS mais completa se o objetivo fosse ter um AST fiel de LaTeX de ida e volta. Ainda assim, não é um TeX completo, não renderiza HTML e não conhece classes/pacotes arbitrários. **Reuso possível:** inspiração para preservar trechos crus e para *pretty-print* de LaTeX; integração real exigiria adaptar o nosso modelo de blocos, com ganho incerto visto que já temos parser semântico.

**[badness](https://github.com/jolars/badness)** (MIT, Rust, ativo em 2026-12; projeto criado em 2026-06): LSP, formatador e linter de LaTeX com CST lossless e tolerante a erros, arquitetura no estilo rust-analyzer. Não renderiza HTML. **Reuso possível:** se o app desktop em Rust precisar de diagnósticos, formatação ou destaque sintático, é um componente alinhado; para o editor web atual não muda nada.

**[pulldown-latex](https://github.com/carloskiki/pulldown-latex)** (MIT, Rust, ativo em 2026-08) converte matemática LaTeX para MathML; **[texform](https://github.com/texform-dev/texform)** (Apache-2.0, Rust com bindings JS/Python, 2026-12) parseia, edita e normaliza matemática com base de 850+ comandos. Ambos são **só matemática**, mas interessantes para o app Rust ou para um editor de equações mais rico que a MathLive. Para o documento como um todo, não substituem nada.

**Conclusão desta família:** existe AST em quantidade, mas nenhum desses projetos entrega a semântica de documento que o nosso parser já entrega (includes, macros, bibliografia, perfis, blocos) nem o HTML editável. Migrar agora trocaria uma parte pequena do trabalho e manteria a maior. O uso saudável é como **ferramentas auxiliares** (diagnóstico, mapa de posições, formatação), não como fundação.

### 3.10 Matemática: MathLive, KaTeX, MathJax, Temml e MathML

- **MathLive** (MIT, 0.111.4, 5,51 MB descompactado) é um web component de edição WYSIWYG, com entrada/saída em LaTeX, teclado virtual e edição de expressões. É o que o projeto já usa; é o único da lista feito para **editar**. Manter.
- **KaTeX** (MIT, 0.19.1, 3,86 MB) é renderizador estático rápido, bom para prévia/impressão e para macros de matemática; não tem campo de edição e não faz quebra de linha como TeX. Útil como alternativa de render em partes não editáveis, não como editor.
- **MathJax** (Apache-2.0, 4.1.3, 19,05 MB) é o mais completo em entradas (TeX, MathML, AsciiMath) e saídas (CHTML/SVG), com recursos de acessibilidade; mais pesado, também estático, sem edição WYSIWYG.
- **Temml** (MIT, 0.14.1, 2,09 MB) converte TeX→MathML, é pequeno e rápido. É um bom candidato para **exportar MathML** semântico no HTML final, para acessibilidade ou para facilitar leitura por ferramentas externas. Não substitui a edição da MathLive.
- **MathML** é o formato web semântico de matemática, com suporte nativo dos navegadores atuais; a edição direta em MathML não é madura. O caminho pragmático é: LaTeX no modelo editável, MathLive na edição e MathML como saída/ponte.

**Recomendação de matemática:** manter MathLive e avaliar Temml/MathML como **exportação**. Não faz sentido trocar a MathLive por KaTeX/MathJax só para renderizar: perderíamos a única forma de edição de matemática que já funciona, sem ganho proporcional.

### 3.11 CSS, aparência LaTeX e paginação HTML

**[LaTeX.css](https://github.com/vincentdoerig/latex-css)** (MIT, 1.14.0, 8,35 MB descompactado) é uma biblioteca de CSS quase sem classes que deixa qualquer HTML parecer um documento LaTeX: tipografia, margens, theorems, notas de margem, rótulos em vários idiomas. Não parseia LaTeX, não gera CSS a partir da fonte e não conhece ABNT/Tufte. O import global entraria em conflito com nossa arquitetura de camadas/perfis; o valor está em inspirar tokens e detalhes (títulos, listas, theorem, sidenotes), não em ser uma dependência.

**[Tufte CSS](https://github.com/edwardtufte/tufte-css)** (MIT, ativo em 2026-06) é a referência de estilo Tufte (marginais, tipografia). Pode ser estudada para um eventual perfil Tufte, mas também não conhece o modelo de documento nem a paginação TeX.

O CSS do LaTeXML e o `ar5iv.css` (MIT) são atrelados ao DOM produzido por aquelas ferramentas; não são *drop-in* no nosso HTML, mas podem inspirar regras de títulos, tabelas e tipografia acadêmica. O valor de um conversor não está no CSS dele: está no modelo que ele preserva.

**[Paged.js](https://github.com/pagedjs/pagedjs)** (MIT) e **[Vivliostyle](https://github.com/vivliostyle/vivliostyle.js)** (AGPL-3.0) implementam paginação HTML/CSS (CSS Paged Media) no navegador: página, margens, quebras, cabeçalhos. Poderiam, em teoria, substituir parte do nosso paginador e fornecer caixas de página sem TeX. Porém não entendem LaTeX, classes, ABNT/Tufte ou a quebra de linha do TeX; adotá-los significaria mover a **verdade do layout** do TeX para o CSS, com risco de fidelidade e de compatibilidade com o que já foi medido no `capture.lua`. Valem como experimento separado (por exemplo, para saídas web/desktop que não precisem de fidelidade Tex) e não como substituto do fluxo atual.

### 3.12 Engines TeX no navegador e de onde vem a geometria

**BusyTeX (TeXlyre BusyTeX)** (AGPL-3.0-or-later, npm 1.4.1 em 2026-10; TeX Live 2026; ~32 MB de wasm + 90–400 MB de dados) é a base atual do projeto. Suporta LuaTeX, XeLaTeX e pdfLaTeX, BibTeX/Biber, multiarquivos, SyncTeX e *shell escape* controlado por handlers JavaScript. No nosso caso, o valioso são os **callbacks do LuaTeX**: o `capture.lua` percorre listas de nós e registra glifos, linhas, figuras, réguas e fórmulas por página. É isso que permite ter geometria sem depender de PDF. O levantamento anterior do projeto já tinha medido primeira compilação de 6–22 s e as seguintes abaixo de 1 s, com o bundle básico de ~128 MB ([`PESQUISA-LATEX-NO-NAVEGADOR.md`](./PESQUISA-LATEX-NO-NAVEGADOR.md)); os números de assets variam conforme os pacotes carregados.

**SwiftLaTeX** (AGPL-3.0, C++/JS; último push em 2024-06; TeX Live 2020 no TeXlyre): usa XeTeX/pdfTeX reimplementados em WASM; a documentação antiga afirma que o motor pode gerar SVG com informação SyncTeX para edição WYSIWYG sobre o resultado, mas o README atual classifica o WYSIWYG como WIP e o repositório está bem menos ativo que o BusyTeX. Não tem Lua, então não temos o mesmo nível de acesso a nós/caixas. Não é um substituto vantajoso para o nosso `capture.lua`.

**Tectonic** (MIT, Rust; 0.17.0 em 2026-07; base XeTeX): motor moderno, autocontido, com SyncTeX e bom encaixe no app desktop em Rust. Não tem LuaTeX e não oferece os callbacks que o `capture.lua` usa; trocar BusyTeX por Tectonic custaria a geometria fina que já temos. Pode ser uma alternativa para **PDF** em outro fluxo, não para o editor atual. Há empacotamentos WASM de terceiros (por exemplo `glyphtex-engine` e `platex`), mas fora do nosso caminho.

**Como os motores expõem layout sem PDF?** Há quatro mecanismos principais:

1. **Callbacks do LuaTeX** (nosso caso): acesso a listas de nós, medidas de caixas, glifos e posições; é o mais rico e o mais específico do LuaTeX. `capture.lua` explora isso e gera um JSON de páginas.
2. **SyncTeX**: arquivo padronizado de correspondência fonte↔página/caixa, suportado por BusyTeX, Tectonic e SwiftLaTeX. É portável e bom para navegação/diagnóstico, mas mais grosso que os nós; não substitui a geometria que usamos para paginar.
3. **SVG/DVI/XDV**: alguns motores emitem conteúdo vetorial com posições; o SVG do SwiftLaTeX carrega SyncTeX, por exemplo. Serve para renderizar/visualizar, não para produzir HTML editável com semântica.
4. **Extração posterior do PDF** (texto/imagens): possível, porém frágil e late; é o que tentamos evitar ao usar `capture.lua`.

**Segurança.** Qualquer motor TeX executa a fonte (macros, `shell escape`, acesso a arquivos). O nosso parser não executa TeX; isso é uma vantagem para importar documentos de terceiros. Se o BusyTeX continuar rodando fontes externas para medir layout, mantenha o shell escape desabilitado/restrito e trate o WASM como processo isolado. O `latexml-oxide` tem modo paranoid/offline; os converters que usam TeX (TeX4ht, Lwarp, Pandoc com LaTeX, motores) herdam essa superfície.

### 3.13 Editores e produtos adjacentes

- **Overleaf Rich Text** (proprietário): oferece modo visual que edita a fonte LaTeX, sincronizado com o modo código ([documentação](https://docs.overleaf.com/getting-started/how-do-i-use-overleaf)). Não é HTML editável, não é aberto e não há código para reutilizar. É a referência de mercado para 'editar LaTeX sem escrever LaTeX'.
- **TeXlyre** (AGPL-3.0, TS/React/Yjs; ativo em 2026-12): editor local-first com colaboração, compilação por SwiftLaTeX e BusyTeX, SyncTeX (só com BusyTeX) e PDF viewer ([README](https://github.com/TeXlyre/texlyre)). Edita a fonte e mostra o PDF; não convertemos o HTML. Serve para estudar integração de BusyTeX, SyncTeX e Yjs; o nosso projeto já tem CRDT próprio e não precisa importar o modelo todo.
- **Texpile** (AGPL-3.0; desktop; ativo em 2026-12, ~514 estrelas): é o produto aberto mais próximo em **espírito**. O [editor visual](https://texpile.com/docs/latex/visual-editor) edita o documento como texto formatado, escreve o LaTeX e deixa intacto o que não foi tocado; comandos não tratados ficam como 'chips' de LaTeX bruto; entradas suportam macros customizadas, equações multilinha, tabelas mescladas, Beamer, e o arquivo continua sendo `.tex`. O [preview ao vivo](https://texpile.com/docs/latex/live-preview) mantém um LuaLaTeX incremental (inspirado no TeXpresso, com snapshots). É desktop, não browser, e é AGPL; como referência arquitetural, confirma que 'editor visual + fonte LaTeX canônica + preview por LuaLaTeX' é um caminho viável e competitivo. O nosso diferencial seria o runtime web e o layout de página em HTML/CSS.
- **PairTeX** (MIT, Python/JS; ativo em 2026-10): renderiza o projeto LaTeX para um HTML de leitura usando **make4ht** (com adapters), permite editar em lugar no HTML e grava as ações como arquivos de feedback; a fonte LaTeX continua canônica e intocada ([README](https://github.com/yuema137/PairTeX)). É uma boa referência de fluxo de revisão e de âncoras de fonte; a projeção HTML é descartável, ao contrário do nosso editor, e o HTML não é um documento canônico. O uso de TeX4ht mostra que existe demanda por cobertura ampla mesmo abrindo mão de edição estrutural.
- **Manuscriptor** (MIT, Python; 2026-07, ativo em 2026-11): editor local de manuscrito que usa Pandoc/pdftotext/TeX; converte o LaTeX em uma página onde cada bloco conhece os bytes do `.tex` de origem, permitindo clicar, ler a fonte real e editar com escrita de volta no `.tex` ([README](https://github.com/bbdaniels/manuscriptor), [DOI](https://doi.org/10.5281/zenodo.21896242)). É próximo do nosso objetivo de edição, mas é um produto local (não biblioteca), usa Pandoc (sem layout TeX) e reconhece suas limitações (blocos não ancoráveis, documentos que não compilam).
- **Modern-LaTeX-Editor / Texure** (AGPL-3.0, JS; ativo em 2026-06): editor web com modo rich text bidirecional ligado ao código LaTeX, toolbar, KaTeX, PDF via compilador online/WASM opcional ([repositório](https://github.com/InMDev/Modern-LaTeX-Editor)). É um experimento recente e menor; ilustra a demanda por edição visual no browser, mas não cobre classes/pacotes como o nosso editor.
- **Curvenote Editor** (MIT, ProseMirror/React; último push em 2025-03): editor científico interativo, não um conversor de LaTeX. Se um dia houver migração massiva da camada de edição para ProseMirror/TipTap, o ecossistema de nós matemáticos (por exemplo `prosemirror-equation`) é uma alternativa, mas hoje seria um recomeço, não uma evolução.

**Leitura comum.** Texpile, PairTeX e Manuscriptor escolhem cada um uma combinação diferente: (desktop + .tex canônico + preview TeX), (HTML a partir de TeX + feedback), (HTML a partir de Pandoc + bytes da fonte). Nenhum entrega, ao mesmo tempo, browser, DOM/CSS editável, geometria TeX e round-trip completo. É exatamente a interseção em que o `meutemplate` está.

### 3.14 MeenyLaTeX / MiniLaTeX — HTML interativo com mapa para o fonte e volta para LaTeX

[MeenyLaTeX](https://github.com/jxxcarlson/meenylatex) (Elm, BSD-3-Clause, 15.2.0, ativo em 2026) parseia e renderiza um subconjunto de LaTeX chamado MiniLaTeX para HTML e exporta de volta para LaTeX (e Markdown). É o compilador usado pelo editor [Scripta](https://x-scripta.app). A API é desenhada para edição interativa: `parse` uma vez, `update` incremental a cada mudança e `renderData`; cada parágrafo renderizado carrega `data-line`/`data-lines` com a faixa de linhas do fonte, parágrafos clicáveis emitem `LaTeXMsg` e há `tableOfContents` e exportação `toLaTeX`/`toLaTeXBody`. A matemática fica em elementos `math-text` definidos pela aplicação hospedeira (o exemplo usa KaTeX).

**Limites.** O escopo é um subconjunto de LaTeX/MiniLaTeX, não um TeX: não há suporte documentado a classes/pacotes arbitrários nem a layout/paginação TeX. Depende do runtime Elm, que não usamos. Não é solução para ABNT/Tufte/ITA.

**Reuso possível.** É o melhor modelo aberto que encontramos para o **mapa parágrafo↔linha do fonte** e para o ciclo *parse incremental → render → evento de clique → edição*, justamente o tipo de coisa que o nosso editor precisa para ligar blocos HTML à origem. Vale estudar o desenho e os nomes de API, não portar o código. **Não confundir** com [MyLaTeX](https://pypi.org/project/mylatex/) (PyPI, MIT), que é um editor local de LaTeX com preview em PDF, não um parser/gerador de HTML editável.

---

## 4. Nossa arquitetura frente ao mercado

| Dimensão | Hoje (`meutemplate`) | Mercado | Implicação |
|---|---|---|---|
| HTML/CSS editável no navegador | Sim: blocos, editor no papel e paginação | Nenhum conversor aberto entrega HTML editável com layout TeX; MeenyLaTeX tem HTML com mapa para o fonte e volta para LaTeX num subconjunto; Texpile é desktop; PairTeX/Manuscriptor são parciais | Manter; é o nosso diferencial. |
| Volta para LaTeX / fonte canônica | Sim: modelo de blocos e exportação | Conversores são de mão única; MeenyLaTeX exporta LaTeX num subconjunto; Texpile/PairTeX/Manuscriptor preservam `.tex`, mas não HTML editável | Manter; todo componente adotado deve respeitar o round-trip. |
| Cobertura de LaTeX arbitrário | Limitada ao subconjunto suportado; o resto é preservado com aviso | `latexml-oxide`, TeX4ht, Lwarp e Pandoc cobrem mais | Usar `latexml-oxide` como caminho de alta fidelidade quando o parser falhar. |
| Classes ABNT/Tufte/ITA (alvo) | Perfis próprios e modelo ITA para as classes suportadas | Nenhum conversor tem suporte nativo confirmado | Vantagem relativa; testar `latexml-oxide` nessas classes. |
| Paginação e geometria | BusyTeX + `capture.lua` (callbacks do LuaTeX) | SyncTeX em outros motores; TeX4ht/Lwarp não preservam página | Manter; SyncTeX apenas como complemento. |
| Matemática editável | MathLive | Nenhum concorrente aberto entrega documento editável com editor de matemática | Manter; MathML como saída. |
| Experiência de edição | Editor próprio em evolução | Texpile (desktop) é a melhor referência visual | Estudar, não migrar. |
| Licença | AGPL-3.0-or-later | Maioria compatível; exceções em GPL-2.0-only e licenças atípicas | Cuidado com LPPL/QPL e com obrigações de terceiros; manter notices. |
| Peso e desempenho | Nosso JS + BusyTeX (~32 MB wasm + dados) | Pandoc WASM ~60 MB; LaTeX.js ~15 MB; MathJax ~19 MB; `latexml-oxide` nativo | Não carregar mais um motor pesado no navegador sem ganho claro. |
| Segurança | Parser não executa TeX; engine precisa de isolamento | TeX4ht/Lwarp executam a fonte; `latexml-oxide` tem modo paranoid/offline | Manter a separação e nunca habilitar shell escape arbitrário. |

**Pontos fortes do desenho atual.** É o único que coloca na mesma frase edição, round-trip, geometria TeX e classes institucionais; a geometria por callbacks do LuaTeX é mais rica que SyncTeX para paginar; todo o caminho principal funciona offline/no navegador; o parser não executa TeX.

**Pontos fracos e riscos.** O parser cobre um subconjunto e exige manutenção contínua; classes/macro sistemas complexos podem escapar; o layout no navegador não reproduz todos os detalhes do TeX; o produto ainda depende de um engine WASM pesado e de seus assets. Os projetos externos têm corpora e bindings muito maiores (especialmente `latexml-oxide`/arXiv) e podem nos superar exatamente na importação de documentos 'difíceis'.

---

## 5. Licenças e compatibilidade

Resumo para o nosso caso de **AGPL-3.0-or-later** (não é parecer jurídico; conferir cada `LICENSE` e `THIRD-PARTY-NOTICES` ao adotar):

| Licença | Exemplos no levantamento | O que significa para nós |
|---|---|---|
| Domínio público / CC0 | LaTeXML, latexml-oxide | Permissivo; podemos adaptar/copiar mantendo avisos de terceiros. O binário do `latexml-oxide` inclui material com licenças próprias. |
| MIT | LaTeX.js, latex-utensils, unified-latex, plasTeX, Tectonic, LaTeX.css, Tufte CSS, KaTeX, Temml, MathLive, Paged.js, PairTeX, Manuscriptor, ar5iv/ar5ivist, smarr/latex-to-html5, badness, pulldown-latex, Curvenote, MyLaTeX | Compatível; manter copyright/notices. |
| BSD-3-Clause | MeenyLaTeX | Compatível; manter copyright/aviso. |
| Apache-2.0 | MathJax, texform | Compatível; manter avisos e termos de patente. |
| LPPL-1.3/1.3c | TeX4ht/make4ht, Lwarp, parte do HEVEA | Uso como ferramenta separada; ao modificar/redistribuir arquivos LPPL, respeitar as condições (nome/versão/arquivos). Não é viral para o nosso código. |
| GPL-2.0-or-later | Pandoc, pandoc-wasm | Compatível com AGPL via GPLv3; distribuir o WASM exige cumprir obrigações de fonte/avisos e tratar o conjunto adequadamente. |
| GPL-2.0 (LaTeX2HTML; conferir 'or later') | LaTeX2HTML | O `LICENSE` é a GPLv2; se for only, é incompatível com AGPLv3 se combinado. Usar apenas como ferramenta separada e não copiar código. |
| AGPL-3.0(-or-later) | BusyTeX, SwiftLaTeX, TeXlyre, Texpile, Modern-LaTeX-Editor, Vivliostyle | Compatível com o nosso AGPL; código copiado continua AGPL e limita relicenciamento proprietário. Já convivemos com isso por causa do BusyTeX. |
| CeCILL | Tralics | Licença de software livre francesa, compatível com GPL/AGPL; projeto estagnado. |
| QPL-1.0-INRIA-2004 etc. | HEVEA | Licença atípica (com exceção) combinada com LPPL/GPL no pacote Fedora; verificar antes de reutilizar. |
| Proprietário | Overleaf Rich Text | Só referência de mercado; nenhum código reutilizável. |

Também é preciso olhar os **assets** e **fontes** redistribuídos com TeX Live/BusyTeX e os formatos de pacote; o arquivo de licença do projeto cobre o código, não necessariamente os dados. Se adotarmos `latexml-oxide` ou Pandoc como binário, incluir um arquivo de avisos de terceiros.

---

## 6. Recomendações concretas

**Recomendação final: continuar com o parser próprio e o BusyTeX, com hibridismo seletivo — não trocar o núcleo por uma biblioteca pronta.** O parser próprio, os blocos editáveis, o layout HTML/CSS e a geometria do LuaTeX formam a única combinação que sustenta o produto. As bibliotecas externas são complementos de cobertura, diagnóstico e exportação.

### 6.1 Núcleo: manter

1. **Parser semântico + blocos + HTML/CSS + paginação + exportação `.tex`.** É o que ninguém mais entrega junto. Continuar investindo em testes de regressão com um corpus de documentos reais (ITA, ABNT, Tufte, artigos com cite/bib, TikZ e tabelas).
2. **BusyTeX + `capture.lua`.** Manter como fonte de geometria. Não migrar para SwiftLaTeX (menos ativo, sem Lua, TeX Live antigo) nem para Tectonic (sem Lua, perderia os callbacks) agora.
3. **MathLive.** Manter como editor de matemática; não substituir por KaTeX/MathJax/Temml.
4. **Perfis de documento (ABNT/TCC, ITA etc.) e CSS em camadas.** Manter a arquitetura de CSS atual; LaTeX.css/Tufte CSS são referência, não dependência global.

### 6.2 Candidatos a hibridismo

| Prioridade | Ação | Esforço estimado | Critério de aceite |
|---|---|---|---|
| P1 | Prova de conceito do `latexml-oxide` como backend **read-only** de alta fidelidade (CLI/Docker na máquina de dev, depois app Rust). Rodar sobre 20–30 documentos nossos (ITA, ABNT, Tufte, artigos, TikZ, bibliografia). | 1–2 dias | Conversão majoritária sem erro e tempo aceitável; HTML5/MathML aproveitável para leitura; decisão de manter como opcional. |
| P1 | Avaliar `unified-latex` e `latex-utensils` sobre o corpus: cobertura de AST, localização e detecção de macro. | 1 dia | Ganho claro em diagnóstico/mapa de fonte sem perder features; se não, não adotar. |
| P2 | Avaliar Temml para gerar MathML na exportação/leitura (sem trocar a MathLive). | 0,5–1 dia | Equações representativas convertem bem e o MathML melhora acessibilidade/impressão. |
| P2 | Avaliar SyncTeX do BusyTeX como complemento de navegação/diagnóstico; comparar com `capture.lua`. | 1 dia | Adiciona localização de fonte confiável sem substituir a geometria atual. |
| P3 | Acompanhar o WASM do `latexml-oxide`, o BusyTeX/SyncTeX do TeXlyre, a evolução do Texpile e as bibliotecas Rust de matemática (`texform`, `pulldown-latex`). | contínuo | Reavaliar quando houver build WASM utilizável ou mudança de rumo do produto. |

**Prova de conceito do `latexml-oxide` (como fazer).** Usar o binário/Docker oficial, com shell escape desabilitado e, para fontes não confiáveis, sem rede; medir tempo, erros e estrutura da saída. O objetivo inicial **não** é substituir o parser nem o HTML editável: é oferecer um caminho de leitura/importação para documentos que o nosso parser não entende, e preparar o app Rust. Se a cobertura em ABNT/Tufte/ITA for boa, o passo seguinte (mapear o HTML/XML para os nossos blocos) é um projeto à parte, com custo alto e risco de duplicar modelos — só vale se houver demanda real.

### 6.3 O que não adotar como núcleo

- **LaTeXML, Pandoc, LaTeX.js, TeX4ht, Lwarp e plasTeX como parser principal.** São de leitura/exportação, não editáveis com round-trip; abraçar um deles significaria construir um adaptador para os nossos blocos e provavelmente perder funções que já temos.
- **SwiftLaTeX ou Tectonic no lugar do BusyTeX.** SwiftLaTeX está menos ativo e não tem Lua; Tectonic é ótimo para PDF em Rust, mas não expõe os callbacks que o `capture.lua` usa. Só reavaliar se o objetivo deixar de ser paginar em HTML com geometria TeX.
- **Trocar o editor por ProseMirror/Curvenote agora.** Seria reescrever a camada de edição e o modelo de documento sem resolver o problema de LaTeX; útil apenas se o produto mudasse de eixo (por exemplo, virar editor de documentos genéricos).
- **Carregar LaTeX.css globalmente ou migrar a paginação para Paged.js/Vivliostyle.** Isso conflita com camadas/perfis e desloca a verdade do layout do TeX para o CSS, com risco para ABNT/Tufte e para o que já foi medido. Podem ser experimentos isolados para saídas web/desktop sem fidelidade TeX, não o caminho principal.
- **Código GPL-2.0 sem 'or later' ou de licença incerta** (LaTeX2HTML; HEVEA QPL com condição atípica) sem análise jurídica; e não copiar AGPL de terceiros para áreas onde isso impeça a estratégia de relicenciamento do lado aberto/privado.

### 6.4 Por que não 'adotar uma biblioteca pronta'

As bibliotecas existentes resolvem uma de duas coisas: **parsear sintaxe** (latex-utensils, unified-latex, badness) ou **converter para leitura** (LaTeXML, latexml-oxide, Pandoc, LaTeX.js, TeX4ht, Lwarp, plasTeX). O nosso problema é um terceiro: **editar a estrutura preservando o layout e a volta para LaTeX**. Nenhuma dessas bibliotecas tem esse modelo. Adotá-las como núcleo trocaria uma parte pequena do nosso código (o parsing superficial) por uma dependência grande, e ainda exigiria adaptar o modelo de blocos e o layout — o oposto de simplificar. O uso correto é como **periferia**: alta fidelidade de importação (`latexml-oxide`), diagnósticos (badness/AST), exportação MathML (Temml) e referência de CSS.

**Gatilhos para reavaliar:**

- O `latexml-oxide` ganhar WASM utilizável em Web Worker com tamanho/tempo aceitáveis e boa cobertura de ABNT/Tufte/ITA.
- O parser próprio passar a ser gargalo comprovado em documentos reais (falhas frequentes em macros/classes que os conversores cobrem), com demanda de usuários.
- O produto mudar de eixo: de 'edição de documento paginado em HTML' para 'edição de fonte LaTeX com visualização' (aí Texpile/ProseMirror e ASTs fazem mais sentido) ou para 'publicação HTML de leitura' (aí `latexml-oxide`/LaTeXML/Pandoc passam a ser candidatos fortes).
- Algum motor WASM passar a expor layout estruturado/HTML editável diretamente, ou o BusyTeX ganhar integração nativa do SyncTeX que substitua parte do `capture.lua`.

---

## 7. Lacunas e oportunidades

- **Ninguém liga todos os pontos.** A lacuna que o projeto ocupa — LaTeX de entrada, HTML/CSS editável, paginação de página, perfis brasileiros e exportação `.tex` — continua aberta no mercado. Isso é vantagem competitiva e também responsabilidade de manutenção.
- **ABNT/Tufte nos conversores.** Nem LaTeXML (bindings ausentes para `tufte-book`/`abntex2`), nem LaTeX.js/Pandoc cobrem ABNT/Tufte de forma nativa; se o `latexml-oxide` for adotado, testar e, se necessário, escrever bindings (Rhai) para essas classes seria um diferencial raro.
- **Zona de alta fidelidade.** `latexml-oxide` (CC0, Rust, beta, 98% arXiv) é uma oportunidade de estar do lado cedo de uma tecnologia que pode virar WASM. Um experimento hoje evita decidir no escuro amanhã.
- **MathML como saída.** Temml é pequeno e direto; MathML semântico melhora acessibilidade e pode ser útil para cópia/colagem, impressão e interoperabilidade, sem trocar a MathLive.
- **Mapeamento fonte↔bloco.** PairTeX e Manuscriptor resolvem isso de forma ad hoc; o nosso modelo de blocos já nasce endereçável. Adicionar metadados de arquivo/linha (usando `latex-utensils`/locais) pode melhorar a importação e os avisos sem mudar o modelo.
- **Editores científicos.** Texpile mostra que a experiência 'visual + fonte' é valorizada, mas é desktop/AGPL e não tem nosso runtime web; Curvenote/ProseMirror mostra que existe camada de edição, mas não tem importador LaTeX semântico. MeenyLaTeX mostra um mecanismo limpo de parágrafo↔fonte e edição incremental, mas em Elm e para um subconjunto. Uma integração futura do nosso editor com um ecossistema desses seria um projeto de produto, não uma troca de biblioteca.

---

## 8. Referências

**Conversores, frameworks e perfis**

- [LaTeXML — repositório](https://github.com/brucemiller/LaTeXML) · [licença e notices](https://math.nist.gov/~BMiller/LaTeXML/notices.html) · [release 0.8.8](https://github.com/brucemiller/LaTeXML/releases/tag/v0.8.8)
- [LaTeXML — thread sobre tufte-book](https://lists.informatik.uni-erlangen.de/mailman3/hyperkitty/list/latexml@lists.informatik.uni-erlangen.de/message/TXAUCUICF3BWOCIMQHSMZ4YHMTO4J2WY/) · [log do ar5iv com abntex2 sem binding](https://ar5iv.labs.arxiv.org/log/1806.08830)
- [latexml-oxide — repositório](https://github.com/dginev/latexml-oxide) · [changelog](https://github.com/dginev/latexml-oxide/blob/main/CHANGELOG.md) · [plano WASM](https://github.com/dginev/latexml-oxide/blob/main/docs/release/WASM_COMPATIBILITY_PLAN.md)
- [ar5iv — repositório](https://github.com/dginev/ar5iv) · [ar5ivist — repositório](https://github.com/dginev/ar5ivist)
- [LaTeX.js — repositório](https://github.com/michael-brade/latex.js) · [limitações](https://latex.js.org/limitations.html) · [uso](https://latex.js.org/usage.html)
- [Pandoc — repositório](https://github.com/jgm/pandoc) · [release 3.9 (WASM)](https://github.com/jgm/pandoc/releases/tag/3.9) · [pandoc-wasm](https://github.com/pandoc/pandoc-wasm) · [manual, latex_macros](https://pandoc.org/MANUAL.html#latex-macros)
- [plasTeX — repositório](https://github.com/plastex/plastex) · [PyPI](https://pypi.org/project/plasTeX/)
- [TeX4ht — CTAN](https://ctan.org/pkg/tex4ht) · [make4ht — CTAN](https://ctan.org/pkg/make4ht) · [make4ht — repositório](https://github.com/michal-h21/make4ht)
- [Lwarp — CTAN](https://ctan.org/pkg/lwarp) · [Lwarp — repositório](https://github.com/bdtc/lwarp)
- [Tralics — site oficial](http://www-sop.inria.fr/marelle/tralics/) · [Tralics — licença CeCILL (Debian)](https://sources.debian.org/src/tralics/2.14.4-2.1/COPYING/)
- [LaTeX2HTML — repositório](https://github.com/latex2html/latex2html)
- [HEVEA — site oficial](http://hevea.inria.fr/) · [HEVEA — pacote Fedora com licenças](https://packages.fedoraproject.org/pkgs/hevea/hevea/)
- [smarr/latex-to-html5](https://github.com/smarr/latex-to-html5)

**Parsers, ASTs e ferramentas**

- [latex-utensils](https://github.com/tamuratak/latex-utensils) · [unified-latex](https://github.com/siefkenj/unified-latex) · [documentação do unified-latex](https://siefkenj.github.io/unified-latex)
- [badness](https://github.com/jolars/badness) · [pulldown-latex](https://github.com/carloskiki/pulldown-latex) · [texform](https://github.com/texform-dev/texform)

**Matemática**

- [MathLive](https://github.com/arnog/mathlive) · [MathLive — site](https://mathlive.io)
- [KaTeX](https://github.com/KaTeX/KaTeX) · [KaTeX — site](https://katex.org)
- [MathJax](https://github.com/mathjax/MathJax) · [MathJax — site](https://www.mathjax.org)
- [Temml](https://github.com/ronkok/Temml) · [Temml — site](https://temml.org)
- [MathML — MDN](https://developer.mozilla.org/en-US/docs/Web/MathML)

**CSS e paginação HTML**

- [LaTeX.css](https://github.com/vincentdoerig/latex-css)
- [Tufte CSS](https://github.com/edwardtufte/tufte-css)
- [Paged.js](https://github.com/pagedjs/pagedjs) · [Vivliostyle](https://github.com/vivliostyle/vivliostyle.js)

**Motores TeX e editores**

- [TeXlyre BusyTeX](https://github.com/TeXlyre/texlyre-busytex) · [TeXlyre](https://github.com/TeXlyre/texlyre)
- [SwiftLaTeX](https://github.com/SwiftLaTeX/SwiftLaTeX) · [README derivado com SVG+SyncTeX](https://github.com/jvke/SwiftLaTeX)
- [Tectonic](https://github.com/tectonic-typesetting/tectonic) · [licença MIT](https://github.com/tectonic-typesetting/tectonic/blob/master/LICENSE) · [documentação (SyncTeX)](https://tectonic-typesetting.github.io/book/latest/print.html)
- [glyphtex-engine](https://www.jsdelivr.com/package/npm/glyphtex-engine) · [platex](https://github.com/nandan-varma/platex)
- [Overleaf — visual/rich text](https://docs.overleaf.com/getting-started/how-do-i-use-overleaf) · [Texpile — repositório](https://github.com/texpile/texpile) · [Texpile — editor visual](https://texpile.com/docs/latex/visual-editor) · [Texpile — preview ao vivo](https://texpile.com/docs/latex/live-preview)
- [PairTeX](https://github.com/yuema137/PairTeX) · [Manuscriptor](https://github.com/bbdaniels/manuscriptor) · [DOI do Manuscriptor](https://doi.org/10.5281/zenodo.21896242)
- [Modern-LaTeX-Editor](https://github.com/InMDev/Modern-LaTeX-Editor) · [Curvenote Editor](https://github.com/curvenote/editor)
- [MeenyLaTeX](https://github.com/jxxcarlson/meenylatex) · [Scripta](https://x-scripta.app) · [MyLaTeX (PyPI)](https://pypi.org/project/mylatex/)

**Tamanhos npm consultados (registry.npmjs.org, 2026-12-19)**

- [latex.js](https://www.npmjs.com/package/latex.js) · [pandoc-wasm](https://www.npmjs.com/package/pandoc-wasm) · [latex-utensils](https://www.npmjs.com/package/latex-utensils) · [@unified-latex/unified-latex](https://www.npmjs.com/package/@unified-latex/unified-latex)
- [mathlive](https://www.npmjs.com/package/mathlive) · [katex](https://www.npmjs.com/package/katex) · [mathjax](https://www.npmjs.com/package/mathjax) · [temml](https://www.npmjs.com/package/temml) · [latex.css](https://www.npmjs.com/package/latex.css)

**Referência interna**

- [`PESQUISA-LATEX-NO-NAVEGADOR.md`](./PESQUISA-LATEX-NO-NAVEGADOR.md) — testes anteriores do projeto com MathLive, TikZJax, pseudocódigo (pseudocode.js + KaTeX) e BusyTeX.


