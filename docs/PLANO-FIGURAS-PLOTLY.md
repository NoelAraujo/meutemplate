# Plano — figuras Plotly a partir das equações (trazidas do nuwell-frontend)

> Status: **implementado e provado**. Commit `e943151` na branch
> `feat/figuras-plotly`, no working tree separado
> `/home/nuwell/Documents/tests/exemplo_default-web-figuras/web`.
>
> O trabalho nasceu sobre `c3b3dff` e foi **rebaseado** sobre `59c0171` (o
> `feat/lista-blocos-por-pagina` andou quatro commits durante a execução: fontes
> versionadas no repo, ciclo de vida da sala e o teste de dois navegadores no
> `check.sh`). O rebase foi sem conflito, e **toda a bateria foi rodada de novo**
> depois dele — inclusive o retrato, contra um `worktree` limpo de `59c0171`.
>
> O editor de trabalho (`web/`, na branch `feat/lista-blocos-por-pagina`) **não
> foi tocado**: só recebeu este plano em `docs/`.

## 1. Objetivo

Trazer para `web/` o motor de figuras do `nuwell-frontend`
(`/home/nuwell/Documents/nuwell/nuwell-frontend/src/lib/math/…`) — a classificação
de "esta equação é plotável?" e o desenho com Plotly — e ligá-lo ao editor de texto:

* o **painel direito** (`#inspetor`) e o **painel flutuante da equação**
  (`#mat-painel`) ganham o seletor de figura;
* a figura gerada **substitui a equação na folha** e a **equação original vira a
  legenda** da figura;
* a opção existe **só no bloco Equação** (equação em linha própria). `$…$` no meio
  do texto e `$$…$$` dentro de um parágrafo **não** ganham a opção;
* a figura é **interativa** (zoom, hover, girar 3D) e **vai para o `.tex`/.zip**
  como imagem — ver a nota de 2026-10-02 no fim desta seção: na primeira versão
  ela ficava só no editor, e o PDF saía com a equação.

## 2. Decisões fechadas

| Pergunta | Decisão |
|---|---|
| Onde fica a opção | No `#inspetor` **e** no `#mat-painel` |
| O que é inserido | Gráfico Plotly **interativo na folha** |
| Quais equações | **Só o bloco Equação** (linha própria) |
| Exportação | **Só interativo**: a figura não vai para o `.tex`/`.zip` |
| Onde a figura fica | **No lugar da equação**; a equação vai para a legenda |

## 3. Levantamento do nuwell (o que será copiado)

O fecho de dependências de `analysis.js` + `types/plot-types.js` + `plot-engine.js`
+ `equation-type-registry.js` são **46 arquivos / ~455 KB** de fonte
(`src/lib/math/parse/*`, `math-engine/*`, `math-engine/plots/*`,
`math-engine/solvers/*`, `math-modules/nerdamer-calculus-adapter.js`,
`monitoring/monitor.ts`, `browser/platform.ts`, `equationPipeline.ts`,
`mathInstance.ts`). Fora do fecho, apenas três pacotes npm: `mathjs`, `nerdamer` e
`plotly.js-dist-min`, todos já instalados em `nuwell-frontend/node_modules`.

### 3.1 Provas já feitas (antes de escrever este plano)

1. **Bundle** — `esbuild` bundla o fecho inteiro (motor + mathjs + nerdamer +
   Plotly) num único ESM autocontido: **9,7 MB** cru, **6,0 MB** minificado.
2. **Classificação (Node)** — o bundle é importável no Node e classifica sem DOM:
   `y = x^2 → explicit_2d`, `x^2+y^2=1 → explicit_2d`, `r = 2\cos\theta → polar`,
   `z = x^2-y^2 → surface_3d + contour_map`, `\frac{dy}{dx}=y-x → ode_1st`,
   `\int_0^1 x^2 dx → definite_integral`, `2x+3y\le 6 → linear_constraint`.
   Entradas não plotáveis devolvem `plotable:false` **com motivo** (matriz,
   `align`, `x = 3`, …). Import + classificação custam **0,17 s**.
3. **Desenho (Chromium headless)** — com o bundle, `renderCandidatePlot` desenha em
   SVG **todos** os tipos: 2D, polar, superfície 3D, mapa de contorno, EDO 1ª e 2ª
   ordem, integral definida e indefinida, campo vetorial 2D, semiplano e EDP de
   calor. Zero erro de página (só o 404 do favicon).

### 3.2 Detalhe importante descoberto na prova

`analyzeMathInput()` (o `plotable` do nuwell) **não** é a lista de figuras: a EDP de
calor sai `plotable:false` e mesmo assim tem candidato `pde_heat` (o `HeatPDEType`
tem um caminho estrutural próprio). Portanto a UI **não** usa `plotable` como
critério de "tem figura": usa a **lista do registry** (`classify`). O `plotable` e o
`rejection.reason` só servem para a mensagem de "esta equação não gera figura".

## 4. Arquitetura na pasta `web`

Nada de bundler no app (a regra da casa, ver `vendor/cola/construir.sh`): o motor
entra como **artefato de `vendor/`**, gerado uma vez por um `construir.sh` e
carregado por `import()` dinâmico — só quando o usuário pede a primeira figura.

```
web/
  vendor/nuwell-plot/
    origem/                     46 fontes copiadas VERBATIM do nuwell-frontend
      lib/math/…                (mesma árvore relativa de src/)
      lib/browser/platform.ts
      lib/monitoring/monitor.ts
      lib/math/mathInstance.ts
    adaptador/
      entrada.mjs               registry enxuto (só tipos de figura) + API pública
    construir.sh                regenera motor.mjs (npm em tmp, esbuild)
    motor.mjs                   ARTEFATO (6 MB, minificado) — não editar à mão
    README.md                   procedência, versões, como regerar
  src/math/
    figuras.js                  API do app: opcoesDaEquacao(), candidatoPara(), desenharFigura()
    figuras.test.mjs            teste Node do campo, do quadro, da assinatura, do cache e do corpus
  src/ui/
    figura-plot.mjs             satélite: desenha (ou MOVE) os gráficos em #paginas a cada redesenho
    figura-controles.mjs        o controle "Figura (Plotly)" — o MESMO nos dois painéis
    figura-controles.test.mjs   teste Node do HTML dos estados e da decisão da ação
    motor.html                  sonda do motor no navegador (não é rota do editor)
  src/blocks/registry.js        o bloco Equação desenha a figura no lugar da equação
  src/matematica.js             os controles do #mat-painel
  css/artbook.css               .equacao-figura, .equacao-plot, tokens do motor no :root
  css/ui.css                    .figura-campo, .mat-figura
  index.html                    a linha de figura dentro do #mat-painel
```

> Nota de execução: o plano chamava o controle de `inspetor-figura.mjs` e previa
> um `figura-plot.test.mjs`. Na implementação o controle serve **os dois**
> painéis, então virou `figura-controles.mjs`; e as partes puras do satélite
> (assinatura e cache) já têm teste em `figuras.test.mjs`, onde o módulo puro
> mora — um segundo arquivo de teste só duplicaria a tabela.

Por que **fonte copiada + artefato**: o pedido é "copiar os arquivos e adaptar". As
fontes ficam versionadas (dá para conferir o que veio do nuwell e reaplicar um
patch), e o artefato evita um bundler dentro do app — exatamente o precedente de
`vendor/cola/` (fonte em `node_modules` + `construir.sh` + `cola.mjs` commitado).

As três adaptações ficam em `adaptador/` (não se mexe nas fontes copiadas):

1. `runtime.plotly.mjs` substitui `slidesMathRuntimeLoaders.ts` — em vez de
   `import('plotly.js-dist-min')`, registra o Plotly do próprio bundle via
   `registerPlotlyRuntime`.
2. `entrada.mjs` monta um `EquationTypeRegistry` **só com os tipos de figura**
   (os 16 de `types/plot-types.js`) — as famílias de álgebra/matriz
   (determinante, Gauss, simplex, Newton-Raphson, limite, somatório) ficam de fora,
   e com elas some meia dúzia de dependências que o editor não usa.
3. `montarTema()` traduz os tokens `--ui-*` e `data-tema="escuro"` do editor para o
   formato que `plot-engine-core.js` espera (`data-theme`, `--color-surface`…), em
   vez de o motor ler o CSS do nuwell.

## 5. Modelo de dados

O bloco Equação ganha **um campo** em `dados`:

```js
b.dados.figura = {
  tipo: 'explicit_2d',   // id do tipo escolhido em classify()
  altura: 60,            // mm — a altura do quadro no fluxo (entra na paginação)
}
```

Ausente/`null` = bloco de equação normal, como hoje. Nada mais muda: `latex`,
`numerada` e `etiqueta` continuam onde estão, e a equação continua sendo a fonte da
verdade do `.tex`.

Desenho na folha (quando `figura` existe) — a equação **sai** do lugar dela e vira
legenda:

```html
<figure class="equacao-figura" data-id="…" data-nome="Equação">
  <div class="equacao-plot" data-plot-id="…" data-plot-tipo="explicit_2d"
       data-plot-tex="y = x^2" style="--plot-altura:60mm"></div>
  <figcaption class="legenda">
    <!-- exatamente o htmlMatematica() de hoje: a equação original na legenda -->
    <div class="mat-bloco" data-tex="y = x^2" data-id="…" data-campo="latex">…</div>
  </figcaption>
</figure>
```

Duas consequências boas desse desenho:

* a fatia continua **atômica** (`fatiar: null`), então o paginador nunca parte a
  figura entre páginas — como já acontece com a equação;
* o `data-tex` da legenda reaproveita o `editorMat` que já existe: **clicar na
  legenda abre o editor da equação** (índice `null`, campo `latex`), e o
  `reancorar()`/`abrirBloco()` do painel continuam funcionando sem alteração.

## 6. Fluxo

### 6.1 Gerar

1. Usuário seleciona um bloco Equação (ou clica na equação/legenda na folha).
2. O painel chama `opcoesDaEquacao(latex)` (import dinâmico de `motor.mjs` na
   primeira vez; mostra "carregando motor…" enquanto isso).
3. Sem opções → o painel mostra o **motivo** (texto puro; o `rejection.reason` do
   motor traz `<b>`, que é escapado na saída do inspetor).
4. Com opções → `<select>` com o rótulo de cada tipo (`📈 Gráfico 2D`,
   `Mapa de Contorno`, …) + **Gerar figura**.
5. Grava `dados.figura` com `st.checkpoint()` + `st.updateDados()` e redesenha.

### 6.2 Desenhar (o problema central)

A folha é reconstruída inteira a cada redesenho (`elPaginas.innerHTML = ''`), então
um gráfico Plotly **não pode** morar nela como as equações moram — ele seria
destruído. A solução é o padrão que a casa já usa no `navegador-paginas.mjs`:
um **satélite** que se re-aperta sozinho.

`src/ui/figura-plot.mjs`:

* observa `#paginas` com `MutationObserver` (o `navegador-paginas.mjs` é o
  precedente) e, a cada troca de nós, percorre `[data-plot-id]`;
* para cada quadro, monta a **assinatura** `id|tipo|tex|altura|tema`;
* se a assinatura está no cache e o nó desenhado ainda existe → **move o nó vivo**
  de volta para o quadro novo (preserva zoom/hover e evita redesenhar);
* senão → reclassifica (`opcoesDaEquacao`) para recuperar o `candidate` e chama
  `renderCandidatePlot(quadro, candidate)`;
* faz `Plotly.purge()` nos nós que saíram do documento (sem isso o redesenho
  vaza memória a cada tecla digitada no parágrafo);
* desenha em `requestAnimationFrame` e em série, para não travar a digitação.

**Medida e paginação**: o quadro tem altura **fixa em CSS** (`--plot-altura`,
padrão 60 mm), o que é o que torna a altura determinística no `#medidor` — o
medidor tem a largura da coluna e é medido fora do zoom, e um quadro de altura fixa
mede igual nos dois lugares. Um gráfico cuja altura dependesse do conteúdo
(circular) quebraria a paginação.

### 6.2.1 A legenda na convenção do livro (correção pedida depois)

A primeira versão da legenda era só a equação centralizada embaixo do quadro —
nada de "Figura N", nada de crédito. Ficou visivelmente diferente de uma figura
comum, e foi o primeiro retorno do usuário. Agora:

* o bloco **entra na contagem de figuras do documento** (`paginar.js`,
  `numeradores.equacao`): a mesma dos blocos Figura e das células de prancha, o
  que faz o "Figura N" bater com o resto do livro;
* a legenda usa o `legendaHTML` (o mesmo da figura e da tabela): rótulo +
  travessão + **crédito editável na folha** + texto recuado 0,5cm;
* o TEXTO da legenda é o desenho da equação, e por isso **não** é editável ali
  (quem edita é o painel do MathLive): `legendaHTML(..., { textoEditavel: false })`;
* a fórmula começa no **mesmo recuo** do texto da legenda de uma figura comum
  (`\captionlegendindent`). Ela, por natureza, é `text-align: center` e tem
  margem de display — o CSS de `.equacao-figura .legenda .texto` desfaz os dois,
  senão ela saía centralizada dentro do recuo, 0,25cm à direita do gráfico.

Fica uma assimetria assumida: a etiqueta do bloco passa a ser registrada como
**figura** (o `\ref` no texto concorda com a folha), mas o `.tex` continua
saindo com a equação — enquanto a figura não for exportada, é o preço.

### 6.3 Remover / trocar

* **Remover figura**: apaga `dados.figura` e a equação volta ao lugar dela. Botão no
  inspetor e no painel flutuante.
* **Trocar tipo**: só troca `figura.tipo` e redesenha (o cache cai pela assinatura).
* **Editar o LaTeX com figura configurada**: nada é apagado. O satélite
  reclassifica; se o tipo guardado não existe mais para o novo LaTeX, cai no
  primeiro tipo detectado; se nenhum, o quadro mostra o motivo e o inspetor avisa.
* A lixeira do painel flutuante mantém a semântica de hoje (apaga a equação/o
  bloco) — a figura só sai pelo botão "Remover figura".

## 7. Adaptações no código do nuwell

Nas fontes copiadas, **nada**. Só no `adaptador/` e no `web/`:

1. `entrada.mjs` — registry só com os tipos de figura (os 16 de `plot-types.js`)
   + `opcoesDaEquacao()` e `desenharFigura()`; o Plotly entra pelo `ensurePlotly()`
   do runtime, e não por um `import` estático.
2. Tema — sempre o do **papel**, e não o da bancada: a figura mora na folha, e
   `artbook.css` mantém `.papel { background: #fff }` nos dois temas. Os tokens
   que o motor procura (`--color-*`, `--chart-*`, `--viz-*`) foram traduzidos no
   `:root` do `artbook.css` para a paleta do livro (tinta `#2B2B2B`, nota
   `#5A5A5A`, régua `#9A9A9A`, mostarda `#C68A1E`).
3. Fonte do gráfico — o motor usa o `font.size`/`zoom` das apresentações; aqui o
   `zoom` fica em `1` e o tamanho base é o padrão do motor, que é o que coube na
   coluna de 90,44mm nos testes.

## 8. Exportação — o que fica de fora (e por que)

> **Atualizado em 2026-10-02.** Como estava: o `toTeX` do bloco Equação não
> mudava, e o `.tex`/`.zip` saía com a equação (com `\label{}`/`equation` quando
> numerada) — a figura era só do editor, e o PDF do Overleaf mostrava a equação,
> não o gráfico. O autor pediu o contrário: **na exportação o gráfico vira um PNG
> de 300 dpi** (subido para `imagens/`, como qualquer imagem), e o bloco sai como
> `sidefigure` com a equação na legenda e `\refstepcounter{figure}` — a mesma
> convenção da folha, o que também acaba com a assimetria de numeração (a tela
> dizia "Figura N" e o PDF "Equação M"). Quem faz isso é
> `src/ui/figura-export.mjs`, chamado pelos botões `.tex` e `.zip` (que ficaram
> assíncronos); o desenho é capturado do quadro vivo da folha (com o zoom que o
> autor deixou) e a assinatura do bloco evita regerar o que não mudou. Sem PNG
> (motor fora do ar, equação deixou de ser plotável), o bloco volta a sair como
> equação. A prova é `check-figura.py --conferir-png`, que exporta de verdade e
> confere o PNG no `.tex` e no disco.

## 9. Testes independentes, por parte

Cada peça tem prova própria, e nenhuma delas depende de a seguinte estar pronta.

| # | Parte | Prova | Como |
|---|---|---|---|
| 1 | Fontes copiadas | Fecho de imports fecha | `testes/check-imports.py` (`.ts` só vale dentro da árvore vendorizada, onde quem resolve é o esbuild) |
| 2 | `motor.mjs` | Bundle autocontido, carrega e classifica | o próprio `construir.sh`: falha se sobrar `import` nu, e importa + classifica no Node |
| 3 | Classificação | Corpus de 14 equações → tipos esperados | `src/math/figuras.test.mjs` (Node, roda no `check.sh`) |
| 4 | Rejeição | Não plotável devolve motivo em texto, sem lançar | mesmo teste: matriz, `align`, `x = 3`, entrada vazia |
| 5 | Quadro e assinatura | HTML do quadro, escape do LaTeX, assinatura, altura | mesmo teste (`src/math/figuras.js` é puro) |
| 6 | Cache de quadros vivos | LRU, teto, descarte avisando quem purga | mesmo teste, com nós falsos |
| 7 | HTML do controle e ação | Todos os estados do painel + leitura do evento | `src/ui/figura-controles.test.mjs` (Node) |
| 8 | Desenho real | Os 12 tipos desenham SVG, sem erro de console | `testes/check-figura.py --conferir-motor` (servidor + Chromium, em `testes/motor.html`) |
| 9 | Folha | Gráfico no lugar da equação, equação na legenda, altura fixa, `$$…$$` de parágrafo sem figura | `check-figura.py --conferir-folha` |
| 10 | Fluxo no editor | Gerar pelos dois painéis → altura → F5 → remover | `check-figura.py --conferir-fluxo` |
| 11 | Não-regressão | Nada mais na tela mudou | `retrato-app.py --comparar` contra retrato tirado do editor antes da mudança — **idêntico**; e diff pontual do inspetor da Equação (só o campo novo entrou) |
| 12 | Sintaxe/rotas | Todo `.js` **e `.mjs`** parseia ESM; o motor responde 200 com MIME e sha256 | `./web/testes/check.sh` (motor e módulos novos na lista `ROUTES`) |

## 10. Passos de implementação

1. **Working tree** — `git worktree add ../exemplo_default-web-figuras/web -b feat/figuras-plotly`
   e, ao lado dele, `fonts/`, `imagens/` e `artbook.cls` **reais** (o `serve.py`
   serve `../fonts` e o export lê `../artbook.cls`; link simbólico de diretório
   não passa na checagem de contenção do servidor). Base limpa: `c3b3dff`.
2. **Vendor** — copiar os 46 fontes, escrever `adaptador/`, `construir.sh`,
   `README.md`; gerar `motor.mjs`; provar (testes 1–2).
3. **API do app** — `src/math/figuras.js` + `figuras.test.mjs`; provar (3–6).
4. **Desenho na folha** — `registry.js` (fatia do bloco Equação), `figura-plot.mjs`,
   CSS; provar (8–9).
5. **Painéis** — `figura-controles.mjs` no `#inspetor` e no `#mat-painel`
   (`index.html` + `matematica.js`); provar (7, 10).
6. **Fechamento** — `check.sh` com o motor na lista de rotas e `.mjs` na sintaxe,
   `README.md` do editor, retrato antes/depois; provar (11–12).
7. **Integração** — o editor de trabalho (`web/`) só recebe isto depois de tudo
   verde aqui; o worktree nasceu para isso.

## 10.1 O que a execução encontrou pelo caminho

Três coisas que o plano não previa e que ficaram registradas:

1. **`self is not defined`.** O primeiro bundle importava o Plotly
   estaticamente, e o corpo do `plotly.js` referencia `self` ao carregar — o
   motor deixava de carregar no Node, e com isso o teste de classificação (e a
   verificação do próprio `construir.sh`) morriam. A correção foi deixar o
   Plotly entrar pelo `ensurePlotly()` do runtime (o chunk dinâmico é inlinado
   pelo esbuild, então continua sendo um artefato só).
2. **`check-imports.py` reprovava a árvore vendorizada**, porque `../parse/patterns`
   resolve para `patterns.ts`. A resolução de `.ts` foi permitida **só** dentro
   de `vendor/nuwell-plot/origem/`: fora dali, um `.ts` continua sendo import
   inválido para o navegador.
3. **O `retrato-app.py` estava quebrado no commit de base**, e não por causa
   desta mudança: o `+` do guia de inserção tem 25px e cobre o MEIO de um bloco
   mais baixo que isso (uma **Seção** tem 25px), então o `pg.click` no centro era
   interceptado e a execução morria em timeout. Foi corrigido no worktree com o
   mesmo `pointerdown`+`click` sintético que o `check-figura.py` usa. **O
   editor de trabalho continua com o defeito** (é pré-existente e mexe em
   `ui/inserter-inline.js`, fora do escopo desta entrega): vale abrir um item
   para decidir se o `+` deve sair da frente de um bloco curto.

## 11. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| 6 MB de motor travando o boot | `import()` dinâmico, só na primeira figura; `#status` avisa "carregando motor…" |
| Redesenho a cada tecla destruindo o gráfico | satélite + cache que **move o nó vivo**; `Plotly.purge` nos órfãos |
| Gráfico mudando a altura e quebrando a paginação | altura fixa em mm no quadro (medida igual no `#medidor`) |
| `check.sh` só olhar a pasta `web/` | o worktree fica em `…/exemplo_default-web-figuras/web/`, então o nome `web` continua valendo |
| Vazamento de memória com muitos redesenhos | cache com teto (ex.: 12 gráficos) e purga dos que saem |
| Tipos 3D exigindo WebGL | Chromium headless já desenhou superfície/EDP com `--enable-unsafe-swiftshader`; o `check-figura.py` usa a mesma flag |
