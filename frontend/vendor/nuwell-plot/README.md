# vendor/nuwell-plot — o motor de figuras, trazido do nuwell-frontend

Este diretório é o **motor que transforma uma equação numa figura**: responde
"esta equação é plotável, e em que tipos?" e desenha o gráfico com Plotly. Ele
não foi escrito aqui — veio do app do nuwell, onde o mesmo motor alimenta os
overlays de matemática das apresentações.

O que o editor consome é **um arquivo só**: `motor.mjs`, um bundle ESM
autocontido (≈6 MB, minificado) com o motor + `mathjs` + `nerdamer` + Plotly.
Ele é carregado por `import()` dinâmico na primeira figura
(`src/math/figuras.js`), então quem não usa figura não paga os 6 MB.

```
vendor/nuwell-plot/
├── origem/       53 fontes copiadas VERBATIM do nuwell-frontend
│                 (46 do motor Plotly + 7 do motor de CANVAS do campo vetorial)
├── origem.sha256 o registro de integridade dessas 53 fontes
├── adaptador/    entrada.mjs — o único arquivo escrito à mão
├── construir.sh  regenera o motor.mjs (npm num tmp, esbuild)
├── motor.mjs     ARTEFATO — não editar à mão
└── README.md     este arquivo
```

## Procedência

| | |
|---|---|
| Origem | `/home/nuwell/Documents/nuwell/nuwell-frontend/src/lib/…` |
| Commit de origem | `3d3642d` (worktree do editor: `c3b3dff` sobre o qual a cópia foi feita) |
| Arquivos copiados | 53, 543 326 bytes (`origem/`) — 46 do motor Plotly + 7 do motor de canvas |
| Fecho (Plotly) | `math-engine/{analysis,plot-engine,equation-type-registry}.js`, `math-engine/{types/plot-types,plots/*,solvers/*}.js`, `parse/*.ts`, `math-modules/nerdamer-calculus-adapter.js`, `monitoring/monitor.ts`, `browser/platform.ts`, `equationPipeline.ts`, `mathInstance.ts` |
| Fecho (canvas) | `vector-field/{vector-field-engine,field-expressions,vector-field-from-candidate}.js`, `ode-field/{palette,ode-math,streamlines}.js`, `shared/heatmap-palettes.ts` |
| Dependências fixadas | `plotly.js-dist-min@3.6.0`, `mathjs@15.2.0`, `nerdamer@1.1.13`, `esbuild@0.27.7` |
| Tamanho do artefato | 6 080 656 bytes (com o motor de canvas e o `pngDoQuadro` dentro) |

A integridade da cópia está registrada em **`origem.sha256`** — uma linha por
arquivo de `origem/`, as 53 (inclusive as 7 do motor de canvas), no formato do
`sha256sum`:

```sh
cd vendor/nuwell-plot && sha256sum -c origem.sha256
```

O `construir.sh` confere o registro antes de gerar o `motor.mjs` e recusa a
árvore que divergiu — as fontes são cópias VERBATIM, e as adaptações moram todas
no adaptador.

As fontes foram copiadas **sem uma vírgula de diferença** de propósito: assim dá
para reaplicar um patch do nuwell com `diff` e ver exatamente o que mudou. As
adaptações moram todas em `adaptador/entrada.mjs`:

1. o Plotly é carregado sob demanda pelo próprio runtime do motor
   (`ensurePlotly`), e **não** por um `import` estático — o corpo do
   `plotly.js` referencia `self`, o que quebra o carregamento no Node, e sem
   carregar no Node não haveria teste de classificação fora do navegador;
2. o registry registra **só os tipos de figura** (os 16 de `plot-types.js`); as
   famílias de álgebra/matriz (determinante, Gauss, simplex, Newton-Raphson,
   limite, somatório) ficam de fora, e com elas some meia dúzia de módulos que o
   editor não usa;
3. o tema vem de fora (`settings.theme`), com a paleta do **papel** do livro;
4. `devolverMargensVazias` — desenhada a figura, devolve ao desenho as faixas que
   o Plotly reserva para o que NÃO existe: o **rodapé de 80px** da legenda (via
   `automargin`; medido: o desenho passa de 98 para 172px dos 227 do quadro) e a
   faixa de **100px do título**, que no nuwell é o título do overlay ("Click to
   enter Plot title") e aqui não existe — a equação é a legenda da figura
   (medido: numa figura de 70mm o desenho só começava a 100px do topo, e a ODE
   de 1ª ordem ocupava 89px dos 265 do quadro). A pergunta é feita ao DESENHO
   (existe `.legend`? o `.g-gtitle` tem texto?), e não à configuração, porque
   mapa de contorno e EDP não têm legenda nenhuma e sofrem do mesmo rodapé
   vazio, e porque há tipos que passam `title` no layout (campo vetorial, EDP) e
   mesmo assim saem sem título desenhado. Na **coluna estreita** — a de notas,
   38,76mm — as margens LATERAIS fixas do Plotly (80px de cada lado) comiam a
   área inteira: medido, sobravam **2px** de desenho e a figura da lateral saía
   como um risco vertical. Abaixo de `LARGURA_DE_COLUNA_ESTREITA` (240px, o corte
   entre as duas colunas do livro) as laterais passam a ser dimensionadas pelos
   rótulos (`automargin` no eixo Y, que cresce a margem esquerda de 4 para ~24px)
   mais uma reserva à direita (`MARGEM_DIREITA_ESTREITA`, 18px): o `automargin`
   NÃO cobre o último rótulo do X, e sem a reserva o Plotly o DESCARTA (medido: o
   "10" saía `display: none` e a régua terminava no "5"). A coluna de texto não
   muda — lá os 80px deixam os 182px já conferidos nas provas;
5. `pngDoQuadro(quadro, {largura, altura, escala})` — a **imagem** do gráfico
   desenhado, em `data:` URL. É o que o editor exporta para o `.tex` levar a
   figura no lugar da equação: `Plotly.toImage` no tamanho do quadro (px de CSS)
   com `escala = 300/96`, que dá 300 dpi no papel. O quadro sai como está — se o
   autor deu zoom, é o zoom que vai para o PNG.

A única coisa que o editor precisou acrescentar às fontes é o teste que elas não
traziam: o `check-imports.py` aprendeu a resolver `.ts` **dentro desta árvore**
(o build resolve por esbuild; fora dela, `.ts` continua sendo import inválido).

## Como regerar

```sh
./web/vendor/nuwell-plot/construir.sh
```

O script instala as versões fixadas num diretório temporário (nada de
`node_modules/` dentro de `web/`), copia `origem/` + `adaptador/`, bundla com
esbuild e **verifica** o resultado: o artefato tem de estar autocontido (nenhum
`import` nu sobrando) e tem de carregar e classificar no Node (`y = x^2` →
`explicit_2d`; `x = 3` → nenhuma figura, com motivo).

Subir qualquer uma das versões fixadas invalida as provas abaixo. Se subir,
refaça-as.

## Provas

| Prova | Como | O que garante |
|---|---|---|
| Bundle autocontido | `construir.sh` (dentro do próprio script) | Não sobrou `import` nu; carrega no Node |
| Classificação | `node src/math/figuras.test.mjs` | O corpus de 14 equações dá os tipos esperados, e as recusas vêm com motivo |
| Desenho | `./web/testes/check-figura.py --conferir-motor` | Os 12 tipos desenham SVG no Chromium, sem erro de console, e o desenho ocupa o quadro: o topo começa a menos de 24px e a área passa de 55% da altura (as faixas vazias do título e da legenda voltaram) |
| Folha | `./web/testes/check-figura.py --conferir-folha` | O gráfico toma o lugar da equação e a equação vira a legenda |
| Fluxo | `./web/testes/check-figura.py --conferir-fluxo` | Painel direito e painel flutuante geram, trocam a altura, removem; o F5 traz de volta |
| Configurações | `./web/testes/check-figura.py --conferir-opcoes` | A integral nasce sem 1:1, ligar o 1:1 vira `scaleanchor`, desligar a legenda tira a legenda, a janela chega ao Plotly, o F5 traz tudo |
| Figura no `.tex` | `./web/testes/check-figura.py --conferir-png` | A exportação gera o `pngDoQuadro` em 300 dpi, sobe para `imagens/` e o `.tex` cita o PNG como figura — e exportar de novo não regera |
| Campo vetorial (canvas) | `./web/testes/check-campo.py` | O painel mostra o esquema da VIEW (título e os 15 campos/controles), o canvas monta com as DUAS camadas e tinta, a animação corre, as opções chegam ao motor, a barra de Espaço continua sendo da folha, a coluna de notas não corta rótulo de eixo e a exportação tira o PNG do campo (com o caminho do Plotly sem regressão) |

Medições registradas (Chromium headless, `--use-gl=swiftshader`):

* classificação no Node: **0,17 s** para importar o bundle e classificar;
* corpus do motor: **14 equações, 12 figuras desenhadas**, zero erro de página
  (só o 404 do favicon, que `testes/motor.html` evita com `<link rel="icon"
  href="data:,">`);
* faixas vazias devolvidas, num quadro de 342×265 (a coluna do livro a 125%):
  ODE de 1ª ordem de **89 para 164px** de desenho (o topo ia de 100 para 12px),
  integral indefinida de 147 para 164, explícita de 165 para 173, campo vetorial
  de 172 para 230. O quadro NÃO muda de altura — a paginação não sente;
* tipos que só o Plotly resolve: a **EDP de calor é `plotable: false`** no
  `analyzeMathInput` e mesmo assim tem candidato (`pde_heat` — caminho
  estrutural próprio). Por isso a UI decide pela **lista do registry**, nunca
  pelo booleano `plotable`.

## O motor de CANVAS — campo vetorial 2D

O campo vetorial 2D é a exceção desta árvore: no nuwell ele **não é Plotly**. É um
motor de canvas com enxame de partículas animado por `requestAnimationFrame`
(`VectorFieldEngine`), com o núcleo numérico da EDO (RK4/Tsit5) e as linhas de
corrente de Jobard–Lefer. Por isso as fontes dele foram copiadas para cá junto
com as do Plotly:

```
origem/lib/math/vector-field/
  vector-field-engine.js            o motor (canvas, partículas, streamlines)
  field-expressions.js              compila (P, Q) em funções numéricas
  vector-field-from-candidate.js    candidato -> spec, com erro em texto
origem/lib/math/ode-field/
  palette.js                        cor contínua a partir do catálogo de paletas
  ode-math.js                       ODESystem (RK4/Tsit5) — o integrador do enxame
  streamlines.js                    linhas de corrente de espaçamento uniforme
origem/lib/math/shared/
  heatmap-palettes.ts               o catálogo de paletas (o mesmo do heatmap)
```

O fecho fecha dentro desta árvore: as duas dependências de fora
(`mathInstance.ts` e `monitoring/monitor`) já estavam aqui pelo motor Plotly.

### Como está ligado

1. **Adaptador** (`adaptador/entrada.mjs`) — exporta `criarCampoVetorial`,
   `campoVetorialDoCandidato` e `MIN_DOMAIN`/`MAX_DOMAIN`, e o `criarCampoVetorial`
   já **desfaz a interação** que o motor registra no construtor (ver abaixo). O
   `construir.sh` confere no fim que o bundle traz o campo vetorial e que a parte
   pura dele (`candidato -> spec`) roda sem DOM.
2. **Satélite** (`src/ui/figura-plot.mjs`) — `vector_field_2d` é desenhado pelo
   motor de canvas, e não pelo Plotly: o quadro, a assinatura, o cache de nós
   vivos e a purga continuam os mesmos; o que muda é o desenho e o descarte
   (`engine.destroy()` no lugar do `Plotly.purge`).
3. **Montagem** (`src/math/figuras-campo.mjs`) — a superfície, as duas camadas, a
   legenda e a tradução da configuração para as propriedades do motor. É comum ao
   satélite e à exportação, senão a figura da folha e a do PNG divergiriam.
4. **Exportação** — `figuras.js` despacha por tipo em `desenharFigura` e
   `imagemDoQuadro`: o PNG do campo é a composição das duas camadas (mais a
   legenda repintada), e não um `Plotly.toImage`.

As opções do esquema da view (`VECTOR_FIELD_SCHEMA` do nuwell, em
`src/math/figuras-opcoes.mjs`) agora valem TODAS: `showFieldLines`, `fieldDensity`,
`useStreamlines`, `showGrid`, `palette`, `particleCount`, `particleSpeed`,
`trailLength`, `domain`, `showLegend`, `powerSaveMode` e os quatro `domain*`.

Duas decisões da fiação, para não se perderem:

* **a folha não rouba roda nem a barra de Espaço da página.** O motor registra
  `wheel` (com `preventDefault`), `pointerdown` de pan e um `keydown` de Espaço no
  documento; no editor de texto isso travaria a rolagem e — pior — impediria
  digitar espaço num parágrafo (o `keydown` só ignora `INPUT/SELECT/TEXTAREA`, e o
  texto da folha é `contenteditable`). O `criarCampoVetorial` do adaptador desfaz
  essa interação (`teardownInteraction()`), e o enquadramento fica com os campos
  `domain*`/`domain` do painel, que são persistidos no documento;
* **a animação para quando a figura sai de vista** (`IntersectionObserver`) e o
  `powerSaveMode` (30 FPS) nasce ligado: são figuras que rodam `rAF` dentro da
  página que o autor está digitando.

## O que veio do nuwell e NÃO está nesta árvore

A **tabela de configurações da figura** (grade, legenda, proporção 1:1, paleta,
janela e recorte da malha) não é motor: no nuwell ela mora na UI, em
`src/components/overlays/shared/figureConfig/figureConfigSchemas.ts`, junto com o
modal React e as chaves de i18n. Ela foi espelhada — e não copiada — em
`web/src/math/figuras-opcoes.mjs`, com duas traduções:

* o `showTitle` ficou de fora (é campo exclusivo do overlay no nuwell, e aqui a
  equação é a legenda — o motor também não lê `settings.showTitle`);
* os ids de tipo seguem o registry do editor (`ode_1st`/`ode_2nd` no lugar de
  `ode_1st_order`/`ode_2nd_order`).

Além do recorte POR TIPO (`getPlotSchemaForType`), o nuwell tem esquemas por
**view**, que não passam por ele: o do campo vetorial 2D
(`VECTOR_FIELD_SCHEMA`/`getVectorFieldSchema`) já está espelhado em
`figuras-opcoes.mjs` (ver a seção do motor de canvas). Os outros três —
`ODE_FIELD_SCHEMA`/`getOdeFieldSchema` (o campo de direções da EDO),
`FEASIBLE_SCHEMA` (região factível / restrição linear) e `HEATMAP_SCHEMA` — ainda
**não** foram trazidos, e dependem dos renderizadores deles
(`lib/math/overlays/{ode-field,vector-field,feasible-region,heatmap}`), que
também não estão aqui.

A política do padrão do `enforce1to1` veio de
`src/lib/math/overlays/plot/candidateAspect.ts`. É ela que explica por que uma
integral nasce SEM escala 1:1 e uma superfície nasce com — e é o teste
`figuras-opcoes.test.mjs` que prende as duas pontas (a chave oferecida é lida
pelo motor; o padrão segue o candidato).

## Licenças

`plotly.js-dist-min` (MIT), `mathjs` (Apache-2.0) e `nerdamer` (MIT) entram
dentro de `motor.mjs`. Os textos das licenças ficam nos respectivos pacotes npm;
o motor é gerado, não redistribuído como código-fonte separado.
