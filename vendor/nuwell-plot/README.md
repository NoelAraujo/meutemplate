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
├── origem/       46 fontes copiadas VERBATIM do nuwell-frontend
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
| Arquivos copiados | 46, ≈536 KB (`origem/`) |
| Fecho | `math-engine/{analysis,plot-engine,equation-type-registry}.js`, `math-engine/{types/plot-types,plots/*,solvers/*}.js`, `parse/*.ts`, `math-modules/nerdamer-calculus-adapter.js`, `monitoring/monitor.ts`, `browser/platform.ts`, `equationPipeline.ts`, `mathInstance.ts` |
| Dependências fixadas | `plotly.js-dist-min@3.6.0`, `mathjs@15.2.0`, `nerdamer@1.1.13`, `esbuild@0.27.7` |
| Tamanho do artefato | 6 048 795 bytes |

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
   mesmo assim saem sem título desenhado.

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

A política do padrão do `enforce1to1` veio de
`src/lib/math/overlays/plot/candidateAspect.ts`. É ela que explica por que uma
integral nasce SEM escala 1:1 e uma superfície nasce com — e é o teste
`figuras-opcoes.test.mjs` que prende as duas pontas (a chave oferecida é lida
pelo motor; o padrão segue o candidato).

## Licenças

`plotly.js-dist-min` (MIT), `mathjs` (Apache-2.0) e `nerdamer` (MIT) entram
dentro de `motor.mjs`. Os textos das licenças ficam nos respectivos pacotes npm;
o motor é gerado, não redistribuído como código-fonte separado.
