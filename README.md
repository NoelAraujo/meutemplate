# web/ — editor de blocos que desenha o `artbook.cls`

Página web que monta o livro **na tela, com a mesma geometria e a mesma
tipografia do `artbook.cls`**: papel de 176×240mm, grade de duas colunas,
fólio de spread, notas de rodapé com badge mostarda e cartão de código em
degradê. O texto é escrito **na própria folha**: clique no parágrafo, no título,
na nota da margem e digite. A folha é desenhada (e paginada) pelo próprio
JavaScript.

Pasta **local**. O sync com o Overleaf ignora tudo aqui (`.overleaf/sync-ignore`
e `overleaf-workshop.ignore-patterns`). Nada daqui sobe.

## Como abrir

```sh
./web/abrir.sh              # sobe o servidor e abre o navegador
./web/abrir.sh 9000         # em outra porta
./web/abrir.sh --sem-abrir  # só sobe; imprime o endereço
```

O `abrir.sh` espera o servidor responder 200 **e** a rota das fontes responder
200 antes de abrir a página (abrir antes disso mostra a folha em Arial e parece
defeito de CSS). Se a porta já estiver servindo este editor, ele só abre a
página, sem subir um segundo servidor; se estiver ocupada por outro programa,
escolhe a próxima livre. `Ctrl+C` encerra o servidor (e `SIGHUP`, ao fechar o
terminal, também — o filho não fica órfão segurando a porta).

Equivalente na mão:

```sh
python3 web/serve.py            # porta 8765 por padrão
# abrir http://127.0.0.1:8765/
```

A área da folha **nunca fica vazia**: sem bloco nenhum o editor desenha uma
folha em branco (240mm, com a régua do fólio) e o aviso "a folha está em branco"
mora dentro dela. Assim o papel não pula de lugar quando o primeiro bloco entra,
e o aviso não faz parte do livro — a impressão o esconde.

Use **sempre** o `serve.py` (ou o `abrir.sh`, que chama ele). Ele faz duas
coisas que o `python3 -m http.server` não faz:

1. manda `Cache-Control: no-store` em todas as respostas (sem isso, uma edição
   em `.js` fica invisível até um hard-refresh);
2. serve também a pasta `../fonts/`, onde estão os `.otf` da TeX Gyre Heros que
   o `artbook.cls` carrega. Sem essa rota o `@font-face` falha e a folha sai em
   Arial — que era um dos defeitos da versão anterior.

## O contrato de fidelidade

Os números não foram escolhidos: saem do `.cls` (com a linha citada no código)
ou foram **medidos no `main.pdf`** renderizado a 300 dpi. As duas fontes estão
anotadas em `artbook.css` e `blocks/registry.js`.

| Item | Valor | Origem |
|---|---|---|
| Papel | 176×240mm, branco | `.cls` l.48-49; medido: o degradê `#FCF6EA→#EFE7DA` é do **cartão de código**, não do papel |
| Margens | 24mm topo, 20mm base e laterais | `.cls` l.50-55 |
| Mancha | 136×196mm | 176−2×20 por 240−24−20 |
| Coluna de notas | 38,76mm | `\gridratio` 0,3 sobre (136−6,8) |
| Gutter | 6,8mm | `\gridsep` 0,05\textwidth |
| Coluna de leitura | 90,44mm | conferido: a régua da seção começa em x=65,52mm no PDF |
| Fio | 0,3pt cinza `#9A9A9A` | `.cls` l.94 |
| Fólio | régua a 13,71mm do topo, 156mm de largura; número 13,65pt abaixo do fio | medido no PDF; largura = mancha 136 + `\foliobleed` 20; o vão é `\foliorulesep` 2pt + o `\parskip` que o `\par` da régua deixa (5pt) |
| Corpo | 10pt / 12,24pt, `\parskip` 5pt | `.cls` l.117-119 |
| Coluna estreita | 8pt / 8,74pt (0,92 de entrelinha) | `.cls` l.106-107 |
| Seção | número `\small` mostarda + título `\normalsize` + régua a 3,5pt da linha de base | medido |
| Capítulo | número mostarda + título em `\LARGE` (17,28pt), sem régua | `.cls` l.923-952 |
| Nota de rodapé | régua mostarda de 0,35 da coluna, badge circular de 8pt, indentação pendente | `.cls` l.258-282 |

A régua do fólio muda de lado conforme a paridade, como no `.cls` l.189-220:
em página par ela vai do fio esquerdo do papel até o fim do texto e o número
sai à direita; em ímpar, começa na margem e vai até o fio direito. O número só
aparece onde o `.cls` manda — página ímpar fica sem número, porque o par
seguinte mostra o intervalo ("1–2").

### O que NÃO fica igual

Três diferenças são conhecidas, medidas e inevitáveis. Nenhuma é defeito de
implementação:

1. **Quebra de linha e hifenização.** O TeX otimiza o parágrafo inteiro e
   hifeniza em português; o navegador quebra linha por linha (guloso) e, neste
   Chromium, **não tem dicionário de hifenização para `pt-BR`** (`hyphens: auto`
   está no CSS, mas não hifeniza). O texto justificado do navegador fica com
   espaços um pouco mais largos e o número de páginas pode divergir do PDF.
   Conferido no PDF: o mesmo parágrafo ocupa 7 linhas no LaTeX e 8 no navegador.
2. **Métrica da fonte.** O `main.pdf` foi compilado com **pdfLaTeX**, que usa a
   TeX Gyre Heros em Type1 (TeX Live); o navegador usa os `.otf` de `fonts/`.
   No mesmo tamanho nominal, o `.otf` sai ~1,6% mais largo e ~1,9% mais alto em
   `\LARGE` (medido: "Aula 01" = 19,81mm no PDF e 20,13mm na tela). Efeito
   visível: um título de capítulo que caiba justo no PDF pode quebrar em duas
   linhas na tela. Os tamanhos do CSS continuam os do `.cls` — o `.otf` é a
   fonte que o próprio `.cls` prefere (carregada em XeLaTeX/LuaLaTeX).
3. **Quebra de linha em bloco estreito.** Numa legenda de 57,56mm o TeX
   encolhe os espaços para caber uma palavra a mais (`\emergencystretch` 2,5em
   e a cola de encolhimento do `\fontdimen4`); o CSS justificado só estica, e
   quebra uma palavra antes. Medido na prancha de referência: a mesma legenda
   cabe "…calcula, ponto" no PDF e "…calcula," na tela. A geometria (largura,
   recuo, entrelinha) é a mesma — só o ponto de quebra muda.
4. **Crédito vazio numa prancha.** O `.cls` não tem "sem crédito" na prancha:
   `\pranchacodLegenda` (l.690) e `\pranchacodCredito` (l.709) sempre imprimem
   `" -- "` antes do crédito. O editor esconde o travessão quando o crédito
   está vazio (é o que o usuário pediu), então o `.tex` gerado sai com um
   crédito vazio e o PDF mostra um travessão solto. Em `\sidecaption` (l.379)
   o `.cls` resolve isso omitindo a linha inteira quando o rótulo é vazio.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `index.html` | Bancada: barra, paleta, lista de blocos, folha, inspetor |
| `artbook.css` | **O livro**: fontes, papel, grade, fólio, tipos. Só papel |
| `ui.css` | **A bancada**: painéis, botões, zoom, medidor, estilos de impressão |
| `state.js` | Blocos, seleção, desfazer/refazer, `localStorage` |
| `inline.js` | Sintaxe inline do texto (negrito, itálico, código, `keyterm`, nota, equação) e os dois modos de espaço |
| `paginar.js` | Mede cada bloco e distribui em folhas de 240mm (o motor) |
| `editar.js` | Edição na folha: DOM ↔ marcação, cursor que sobrevive ao redesenho, normalização dos dois modos |
| `formatar.js` | Barra de formato na seleção (negrito, itálico, sublinhado, riscado…) |
| `matematica.js` | Equações: desenho estático, troca do `$...$` certo, painel do MathLive |
| `bibliografia.js` | Citação autor-data (NBR 10520), entrada ABNT (NBR 6023) e o `.bib` |
| `vendor/sortable/` | SortableJS 1.15.7 (MIT): arrastar para reordenar |
| `vendor/mathlive/` | MathLive 0.110.0 (MIT): só o `.mjs`, o CSS estático e as fontes |
| `blocks/registry.js` | Catálogo dos tipos de bloco: campos, vãos e comandos LaTeX |
| `exemplo.js` | A Aula 01 transcrita, para comparar com o `main.pdf` |
| `app.js` | Liga tudo à tela: render, eventos, zoom, `.tex`, impressão |
| `abrir.sh` | Sobe o servidor e abre o navegador, esperando tudo responder antes |
| `serve.py` | Servidor local anti-cache, com a rota `/fonts/` |
| `check.sh` | Verificações estáticas (sintaxe ESM, imports, HTML, CSS, rotas) |
| `comparar.py` | Comparação visual contra o `main.pdf` (lado a lado e sobreposição) |

### Como a paginação funciona

O navegador não pagina: `column-count`, `overflow` e afins não cortam conteúdo
em folhas de altura fixa com fólio por página. Então a conta é feita em
JavaScript, em `paginar.js`:

1. um medidor invisível (`#medidor`) recebe o HTML de cada bloco **na largura
   exata da coluna** e devolve a altura;
2. os blocos são distribuídos em páginas respeitando o que o `.cls` manda:
   `\clearpage` antes de cada capítulo, `\needspace` dos títulos (10 linhas para
   a seção, 3 para a nota lateral, 4 para a citação/figura, 6 para o código),
   viúvas e órfãs de 2 linhas (`\widowpenalty`/`\clubpenalty` = 10000) e o vão
   entre blocos como `\addvspace` (o maior dos dois lados);
3. parágrafos, listas e código **se cortam** entre páginas: a fatia é remontada
   a partir da lista de palavras (ou de linhas, no código), então cada pedaço
   sai com o HTML fechado e a última linha justificada, como no TeX;
4. notas de rodapé vão para o pé da página em que o marcador caiu e comem
   espaço das linhas seguintes, exatamente como o `\footnoteplacement{p}`.

O zoom é um `transform: scale()`, não um `zoom`: assim a medida que o paginador
lê é a mesma que o navegador desenha.

## Tipos de bloco

| Bloco | Coluna | Comando no `.cls` |
|---|---|---|
| Cabeçalho de capítulo | página inteira, abre página | `\chapterhead{n}{t}` |
| Seção | texto principal | `\subheading{n}{t}` (numeração automática) |
| Parágrafo | texto principal | parágrafos com `\parskip` |
| Lista | texto principal | `itemize` / `enumerate` |
| Código | as duas | `codigo` (cartão com degradê, números de linha, com quebra de linha) |
| Equação | as duas | `\[ ... \]` no corpo; `\sideequation{...}` na coluna estreita; com etiqueta vira `equation` |
| Tabela | texto principal | `tabular` com `\hline`, título acima (NBR 14724) |
| Referência (ABNT) | fora do fluxo | vira `@misc` no `.bib` + a página `\referencias{...}` |
| Figura | as duas | `sidefigure` + `sidecaption` |
| Nota lateral | as duas | `sideblock[título]` |
| Citação destacada | as duas | `pullquote` + `quoteauthor` |
| Prancha (página inteira) | fora da grade | `\pranchacodigoAbre/Fecha` ou `\pranchafig` |

A numeração (1.1, Programa 3, Figura 2) é calculada a cada renderização, como o
LaTeX faz: mover ou apagar um bloco renumera o resto. O prefixo das seções vem
do campo "Prefixo" do capítulo — vazio usa o número do capítulo na ordem.

### Marcação inline

No texto dos blocos:

| Sintaxe | Vira |
|---|---|
| `**negrito**` | `\textbf{}` |
| `*itálico*` | `\emph{}` |
| `__sublinhado__` | `\uline{}` |
| `~~riscado~~` | `\sout{}` |
| `` `código` `` | `\texttt{}` |
| `==termo==` | `\keyterm{}` (negrito + sublinhado) |
| `~nota~` | `\footnote{}` (marcador mostarda + nota no pé da página) |

Ninguém precisa decorar isso: **selecione o texto na folha e use a barra** (ver
abaixo). A marcação continua valendo para quem prefere digitar. E o `.tex`
exportado leva o comando LaTeX correspondente, não os asteriscos.
| `$x=3$` | equação na linha (MathLive) |
| `$$x=3$$` | equação em linha própria, centralizada (`\[ ... \]`) |
| `\cite{chave}` | citação autor-data: `(SILVA, 2020)` |
| `\citeonline{chave}` | citação no texto: `Silva (2020)` |
| `\ref{fig:x}` | referência cruzada: `Figura 2`, `Tabela 1` |
| `\eqref{eq:x}` | referência a equação: `(3)` |

## Editar

O texto é editado **na folha**, não em campos laterais. Clique em qualquer
trecho e digite.

| Ação | Como |
|---|---|
| Editar | clique no texto (parágrafo, título, nota da margem, legenda, item de lista) e digite |
| Parágrafo novo | `Enter` no meio ou no fim do texto |
| Quebra leve | `Shift+Enter` (vira espaço na composição, como no TeX) |
| Sair do campo | `Esc`, ou `Enter` nos campos de uma linha (título, autor, crédito, legenda) |
| Editar a nota de rodapé | clique na nota **no pé da página**; o texto volta para o `~...~` certo do parágrafo |
| Editar o código | clique no cartão: o realce sai enquanto o cursor está dentro e volta ao sair |
| Desfazer | `Ctrl+Z` (um passo por sessão de edição) — `Ctrl+Shift+Z` refaz |

Enquanto se digita, a folha **não** é redesenhada a cada tecla: o redesenho sai
450 ms depois da última tecla, com o cursor preservado (`editar.js` anota bloco,
campo, ocorrência e posição em caracteres antes de reconstruir as páginas, e
devolve o cursor ao nó novo). Assim o texto reflui para a página seguinte sem
o cursor pular.

A marcação inline aparece aplicada na hora: digitar `**forte**` vira negrito,
`==termo==` vira negrito sublinhado, `` `código` `` vira monoespaçado e `~nota~`
cria a nota de rodapé. Ao sair do campo, o HTML é convertido de volta para
marcação — é o que mantém o `.tex` exportado fiel ao que está na tela.

O inspetor da direita fica só com o que **não** é texto: coluna (nota lateral,
citação, figura e código aceitam as duas), linguagem e rótulo do código, URL da
imagem, tipo de lista e prefixo das seções do capítulo.

### A barra da esquerda

**A paleta é agrupada por categoria**, na ordem em que as coisas entram no
livro: Abertura (capítulo), Texto principal (seção, parágrafo, lista), Figuras,
tabelas e código, Apartes na margem (nota lateral, citação) e Referências.
Onze botões soltos não dizem onde cada bloco cai.

**As referências têm lista própria.** Elas não são blocos do fluxo: o paginador
as usa para montar a página de Referências no fim. Por isso moram na seção
"Referências", separadas dos parágrafos e figuras, com a marca *citada* /
*não citada* em cada linha e a caixinha do `\nocite{*}`.

**Arrastar para reordenar.** As duas listas aceitam arrasto (SortableJS 1.15.7,
vendorizado em `vendor/sortable/`, MIT). Cada lista é um grupo próprio: um
parágrafo não pode ser solto dentro das referências, nem o contrário. Os botões
da linha (`↑ ↓ ⎘ ✕`) não iniciam arrasto. O arrasto usa o modo *fallback* do
Sortable de propósito: o arrasto nativo do HTML5 desenha um fantasma que é uma
captura da tela e ignora as nossas classes de estilo.

**Clicar na lista chama o olho para o bloco.** A folha **rola até ele** ficar no
meio da área e o bloco pisca duas vezes (só cor e sombra — nada que mude a
altura, porque a paginação já foi medida). Vale também para mover e duplicar:
você vê onde o bloco foi parar.

Dois detalhes de implementação, porque os dois já morderam:

- **A rolagem é calculada à mão**, com retângulos, em vez de `scrollIntoView`:
  assim o alvo é só a área do papel (o `scrollIntoView` mexe em todo ancestral
  que rola) e o `transform: scale` do zoom entra sozinho, porque os retângulos
  já vêm na escala da tela.
- **Ela é reaplicada depois de cada desenho.** Um desenho pendente (o atraso de
  450 ms da digitação) troca os nós no meio da rolagem suave e a animação perde
  o alvo — o texto ficava fora de vista. Quem percebe é a mesma função que
  repinta a piscada: se o bloco saiu de vista, rola de novo.

Quem prefere menos movimento recebe um aviso parado, via `prefers-reduced-motion`.

### Formatar o texto: barra na seleção

Selecione um trecho na folha e aparece uma barrinha **em cima da linha,
centralizada no trecho** (a barra é `position: fixed`, então o zoom do papel não
a afeta):

| Botão | O que faz | Marcação | LaTeX |
|---|---|---|---|
| **N** | negrito | `**x**` | `\textbf{x}` |
| *I* | itálico | `*x*` | `\emph{x}` |
| <u>S</u> | sublinhado | `__x__` | `\uline{x}` |
| ~~R~~ | riscado | `~~x~~` | `\sout{x}` |
| `==` | termo-chave | `==x==` | `\keyterm{x}` |
| `</>` | código no meio do texto | `` `x` `` | `\texttt{x}` |

O botão do formato que já está aplicado no trecho fica **aceso** (mostarda) e o
clique desfaz — como no Word. `Ctrl+B`, `Ctrl+I` e `Ctrl+U` também funcionam,
porque são do próprio navegador dentro de um campo editável.

Três decisões que valem saber:

- **O liga/desliga é nosso, não do `execCommand`.** Ele é deprecado e, medido
  aqui, não desfazia: com o trecho em negrito, clicar em N de novo reaplicava em
  vez de tirar, e o `queryCommandState` respondia errado para seleção feita por
  código e para vários arrastos de mouse. Agora a decisão sai da árvore do DOM e
  a execução é nossa.
- **Tirar o formato tira só do trecho selecionado.** O navegador recorta com
  `extractContents` (partindo os nós de texto no meio, do jeito certo), o
  recorte perde a tag e volta para o mesmo lugar — o que ficou fora continua
  formatado.
- **O botão não rouba a seleção.** O `mousedown` da barra é cancelado: sem isso
  o clique colapsaria a seleção antes do comando chegar.

As tags usadas (`<b>`, `<em>`, `<u>`, `<s>`) são as mesmas que o `editar.js`
converte de volta para a marcação e que o navegador produz nos atalhos.

### Crédito da legenda: mudar, tirar, citar

Figura, tabela e código têm o campo **Crédito** (o `\sidecaptioncredit` do
`.cls`) — no inspetor **e** clicando nele na folha. Ele é texto marcado:

| O que você escreve | Sai na folha | Sai no `.tex` |
|---|---|---|
| `Autoria Própria` (padrão) | Autoria Própria | `\sidecaptioncredit` / crédito literal |
| **vazio** | nada — o travessão some junto | rótulo sozinho, sem `--` |
| `Adaptado de \citeonline{backus1978}` | Adaptado de Backus (1978) | idem, com a citação |

Três decisões que valem saber:

- **Vazio é diferente de ausente.** Vazio significa *sem crédito* — é assim que
  se remove. Ausente (documento salvo antes de o campo existir) vale o padrão do
  `.cls`, "Autoria Própria". Sem essa distinção, apagar o crédito o trazia de
  volta sozinho.
- **Sem crédito, o travessão não fica órfão.** O `.cls` escreve sempre
  "rótulo -- crédito"; no `.tex` de um bloco sem crédito a linha do rótulo é
  escrita à mão, sem o `--`.
- **A citação no crédito é a que o `.cls` documenta**: "Adaptado de
  `\citeonline{chave}`". Na figura o `.tex` sai com
  `\renewcommand{\sidecaptioncredit}{...}` (dentro do grupo da figura, então
  não vaza para a próxima); no código, o "Programa N" usa o contador `codigo` do
  `.cls`, o mesmo do `codepage`.

Figura sem imagem não gera `\includegraphics{}` (que o LaTeX recusa): sai só a
legenda, e o documento continua compilando.

### Código: linha longa

O cartão de código **quebra as linhas longas por padrão**, e isso é fidelidade,
não gosto: as duas listagens do `.cls` pedem `breaklines=true`
(`artbookcode` l.485 e `pranchacode` l.682). Antes desta opção o cartão
*engolia* o resto da linha (o `overflow: hidden` do cartão), o que era pior do
que não quebrar.

O campo **Quebrar linhas longas**, no inspetor, tem duas posições:

| Opção | Na folha | Na impressão |
|---|---|---|
| **sim** (padrão) | quebra nos espaços; token comprido demais quebra em qualquer ponto | igual |
| **não** | a linha rola na horizontal dentro do cartão | quebra de todo jeito |

A impressão quebra sempre porque é o que o PDF faz. Para o PDF *não* quebrar
seria preciso uma opção nova no `artbook.cls` — o `\begin{codigo}` não aceita
isso hoje, porque as opções do `listings` são fixadas pelo `tcolorbox` na
abertura da caixa.

### Prancha: uma página inteira de figura + código

A prancha é a página do `.cls` que não pertence a coluna nenhuma: fundo em
degradê radial, figura à esquerda, listagem à direita e **sem fólio**
(`\thispagestyle{empty}`, l.679). No editor ela entra na paleta em "Pranchas
(página inteira)" e sai da grade: fecha a página corrente e abre a própria.

| Medida | Valor | Origem |
|---|---|---|
| Fundo | `\shade[inner=pcin, outer=pcout] circle (raio)`, `pcin` `#59506E` → `pcout` `#1C1A22` | `.cls` l.658-664 e l.668-669 |
| Transbordo do fundo | 3mm além do papel | `\pranchableed` l.121 |
| Raio | 0,62 da **altura** do papel (campo do inspetor) | `\pranchacodradius` l.122 |
| Coluna da figura | 46% da mancha (62,56mm), centralizada | `\pranchafigratio` l.123 |
| Coluna do código | 50% da mancha (68mm) | `\pranchacoderatio` l.124 |
| Vão entre as duas | 5,44mm (`\hfill`) | medido |
| Título | número em âmbar `\small` (9pt) + `\hspace{6pt}` + título `\normalsize` (10pt) negrito | `\pranchacodTitulo` l.686 |
| Título → desenhos | 10pt | `\pranchafigsep` l.125 |
| Legenda | `\footnotesize` (8pt/9,69pt), rótulo negrito-itálico-sublinhado e texto recuado 0,5cm | `\pranchacodLegenda` l.689-695 |
| Código | `\scriptsize` (7pt/8,16pt), números `\tiny` a 6pt do texto, recuo de 13pt | `\lstdefinestyle{pranchacode}` l.676-684 |
| Crédito | `\footnotesize` centrado, 8pt abaixo da listagem | `\pranchacodCredito` e `\pranchacodecaptionsep` l.126 |
| Centramento | conteúdo centrado na mancha (122mm); a coluna da figura sobe 0,59mm e a do código desce 0,26mm | medido no PDF |

Os dois últimos milímetros do centramento não são chute: o flexbox centra a
**caixa** e o olho vê a **tinta**. Medido no PDF do `.cls`, o centro da tinta da
coluna da figura fica em 120,06mm e o da coluna do código em 122,18mm — o
deslocamento é constante e não depende do conteúdo.

A prancha **não consome página da coluna de notas**: quem está na margem
atravessa a prancha e continua na página seguinte, como o `paracol` do `.cls`
faz. A folha da prancha entra na fila das duas colunas e o par de fólios se
ajusta: se a página anterior for ímpar e a prancha não tiver fólio, o par sai
nela ("5–6" numa página com `\folio` vazio).

Comparação medida contra o PDF do `.cls` (`pr.tex` com a mesma prancha):
diferença média de tinta 1,13/255 e 0,94% dos pixels acima de 30 — o que sobra é
a quebra de linha da legenda e o serrilhado das bordas.

### Citar e referenciar

A citação é escrita no texto **como no LaTeX** — o comando fica na marcação e o
`.tex` exportado leva ele literal, então quem resolve de verdade é o
`abntex2cite`:

| No texto | Na folha | No `.tex` |
|---|---|---|
| `\cite{silva2020}` | (SILVA, 2020) | igual |
| `\citeonline{silva2020}` | Silva (2020) | igual |
| `\cite{a,b}` | (SILVA, 2020; SOUZA, 2019) | igual |
| `\cite{naoexiste}` | (naoexiste?) | igual — chave errada fica visível, como o `?` do BibTeX |

A entrada mora no bloco **Referência (ABNT)** (paleta), com os campos que a
NBR 6023 pede: chave, autores, título, ano e o resto (local, editora, páginas).
Ela não é desenhada no meio do texto: vira a página **Referências** no fim do
livro, com as entradas em ordem alfabética de sobrenome e o ano desambiguado
(`2020a`, `2020b`) quando o mesmo autor tem duas obras no mesmo ano.

**Só entram na lista as obras citadas** — é o comportamento do BibTeX e do
`abntex2cite`, e é dinâmico: tirar o `\cite` do texto tira a entrada da
página. Para listar todas as declaradas existe a caixinha **listar todas** na
barra da esquerda, que é o `\nocite{*}` do LaTeX (e sai no `.tex` como tal).
A mesma caixinha diz quantas estão citadas, e cada linha da lista de blocos
marca a referência como *citada* ou *não citada* — é a resposta para "por que
não apareceu a página de Referências?".

### Referência cruzada (`\ref`)

Figura, tabela e equação têm o campo **Etiqueta** no inspetor (o `\label{}`):

| Bloco | Etiqueta | No texto | Na folha | No `.tex` |
|---|---|---|---|---|
| Figura | `fig:curva` | `\ref{fig:curva}` | Figura 2 | `Figura~\ref{fig:curva}` |
| Tabela | `tab:dados` | `\ref{tab:dados}` | Tabela 1 | `Tabela~\ref{tab:dados}` |
| Equação | `eq:energia` | `\eqref{eq:energia}` | (3) | `\eqref{eq:energia}` |

A numeração é dinâmica nos dois lados: mover um bloco renumera a folha e o PDF.
O inspetor lista as etiquetas existentes para copiar. Etiqueta que não existe
vira `??`, como no LaTeX.

Duas decisões que valem saber:

- **Equação só é numerada se for para ser citada** (etiqueta preenchida ou
  "Numerada = sim"). Sem número ela sai como `\[ ... \]`; com número, como
  `\begin{equation}\label{...}`, que é quem numera no PDF.
- **Código não tem etiqueta.** O `codigo` do `.cls` é um trecho sem contador
  (quem conta é o `codepage`), então um `\ref` para ele daria `??` no PDF — não
  oferecemos o que não funcionaria.

### Bibliografia no PDF

O botão `.tex` baixa o capítulo **e** o botão `.bib` baixa o `referencias.bib`
gerado das entradas. Os dois andam juntos: no fim do `.tex` sai
`\referencias{referencias}`, que é o comando do `.cls`. Compilar é o de sempre:

```sh
pdflatex capitulo && bibtex capitulo && pdflatex capitulo && pdflatex capitulo
```

Conferido aqui: o `.bib` gerado é BibTeX válido (o `bibtex` resolve as chaves e
gera os `\bibitem`). O estilo ABNT (`abntex2-alf.bst`) não está instalado neste
TeX Live local — no Overleaf, que é onde o `main.pdf` foi compilado, ele está.

### Modo literal: o texto onde você digitou

A composição normal é a do LaTeX: espaços colapsam e uma linha em branco separa
parágrafos. Isso é o certo para prosa, e errado para poema, letra de música,
diagrama em espaços ou qualquer coisa com indentação.

O botão **texto literal** da barra troca o modo do documento inteiro:

| | Desligado (padrão) | Ligado |
|---|---|---|
| Espaços múltiplos | viram um espaço | ficam como digitados |
| Quebra de linha | vira espaço | fica como digitada |
| Linha em branco | separa parágrafos | é uma linha vazia dentro do mesmo bloco |
| `Enter` em parágrafo | começa outro parágrafo | quebra a linha |
| Composição | justificado dos dois lados | linha terminada com `Enter` sai à esquerda |
| No bloco | vários `<p>` | **um** parágrafo, `white-space: pre-wrap` |

O modo é do documento (não de cada bloco) e sobrevive ao F5. Alternar não perde
texto: o que está guardado fica guardado — ligar o modo literal depois de o
LaTeX já ter colapsado espaços não os traz de volta, porque eles já não existiam
na marcação.

A indentação da primeira linha é preservada; numa quebra de página o espaço do
começo da sobra não volta (no alto da página não haveria o que indentar), que é
o mesmo que o TeX faz com a cola do topo.

No `.tex` exportado o LaTeX continua colapsando espaços — para levar o
alinhamento literal para o PDF seria preciso `verbatim`, que ainda não tem bloco.

### Equações

Duas formas, como no LaTeX:

| No texto | Vira |
|---|---|
| `$x=3$` | equação no meio da linha |
| `$$x=3$$` | equação em linha própria, centralizada |

O botão **Equação** da paleta cria um bloco só para ela — é o jeito recomendado
para uma equação destacada, porque aí ela é um bloco como qualquer outro (move,
duplica, vai para a coluna estreita). Nessa coluna o `.tex` sai como
`\sideequation{...}`, que é o comando do `.cls` que encolhe a fórmula para
caber nos 38,76mm.

**Editar:** clique na equação na folha. Abre o editor do [MathLive](https://mathlive.io)
num painel flutuante, com barra de símbolos, teclado virtual e LaTeX de ida e
volta. `Esc` ou **concluir** grava e volta para a folha.

Três detalhes que valem saber:

- **`limpar` antes de trocar tudo.** Selecionar tudo (`Ctrl+A`) e digitar um
  comando (`\beta`) faz o MathLive engolir a barra invertida. O botão `limpar`
  esvazia o campo e devolve o cursor, sem esse problema.
- **Comando no fim é comitado ao concluir.** `\beta` e `\int` só existem
  depois de "completados" (espaço, `_`, `{`); o painel chama o `complete` antes
  de ler o valor, senão a última coisa digitada se perderia.
- **O MathLive normaliza o LaTeX.** `\frac{1}{3}` volta como `\frac13` e os
  espaços supérfluos somem. É LaTeX equivalente — o `.tex` exportado compila
  igual (conferido com `pdflatex`).

O desenho na folha é **estático** (`convertLatexToMarkup`), não um componente
vivo: a página continua sendo HTML medível pelo paginador, e o editor só existe
enquanto o painel está aberto. As fontes são as KaTeX que vêm no pacote, e a
equação acompanha o corpo do texto — numa nota lateral de 8pt ela sai menor,
como no TeX. O MathLive é vendorizado (1,2MB com as fontes) para o editor não
depender de CDN.

### Imprimir (PDF) com as cores

O papel leva `print-color-adjust: exact` em tudo (`.papel, .papel *`): é o que
manda o navegador **não economizar tinta** na hora de imprimir. Sem isso, o modo
econômico derruba o degradê do cartão de código e os fios — o sintoma é o
cartão sair branco no PDF, sem as palavras-chave em mostarda.

Conferido nos dois modos: com `print-color-adjust: exact`, o degradê sai igual
com a opção "Gráficos de segundo plano" ligada **ou** desligada (medi: 47.821
pixels do degradê nos dois casos). Se algum navegador ou versão ainda ignorar,
aí sim vale marcar no diálogo:

- Chrome/Chromium: **Gráficos de segundo plano** (*Background graphics*)
- Firefox: **Imprimir cores e imagens de fundo** (*Print backgrounds*)

A prancha escura é o caso extremo: o fundo é um `radial-gradient` de página
inteira. Ele imprime igual nos dois modos (conferido no PDF: o degradê sai
inteiro com a opção ligada ou desligada).

### Como validar

```sh
./web/check.sh          # estático + servidor (exit != 0 se algo falhar)
```

Roda cinco verificações: sintaxe de cada `.js` como ESM (o `node --check`
sozinho é cego para módulos), imports resolvendo para arquivos existentes,
`<script src>`/`<link href>` do HTML existindo, `url()` do CSS (os `.otf`)
existindo, e um smoke test de servidor comparando o `sha256` do disco com o do
que foi servido. Se algo reprovar, o relatório diz o quê.

```sh
python3 web/serve.py 8801 &
python3 web/comparar.py --porta 8801 --paginas 1,2,3
```

O `comparar.py` renderiza as páginas do `main.pdf` a 300 dpi, tira retrato de
cada `.papel` na **mesma** resolução e escreve em `web/comparacao/`:

- `lado-a-lado-NN.png` — editor à esquerda, PDF à direita;
- `sobreposicao-NN.png` — editor em ciano, PDF em magenta, coincidência em
  preto. Serve para ver o alinhamento de régua, margem e coluna;
- a diferença média de tinta, para acompanhar a evolução.

Comparar só faz sentido enquanto o conteúdo for o mesmo: use o botão
**exemplo** (carrega a Aula 01) antes de rodar.

## Atalhos e botões

| Ação | Como |
|---|---|
| Criar bloco | botão na paleta (o bloco novo nasce selecionado) |
| Editar o texto | clique na folha e digite (ver "Editar", acima) |
| Selecionar | clique na lista (o bloco pisca e a folha rola até ele) ou no bloco na folha |
| Reordenar | arraste a linha na lista (ou use `↑ ↓`) |
| Mover / duplicar / excluir | botões na lista (`↑ ↓ ⎘ ✕`), que aparecem com o ponteiro em cima da linha |
| Trocar de coluna | seletor no inspetor (nota lateral, citação, figura, código) |
| Desfazer / refazer | `Ctrl+Z` / `Ctrl+Shift+Z` (ou `Ctrl+Y`) |
| Texto literal (espaços/quebras como digitados) | botão `texto literal` na barra |
| Zoom | `−`, `+`, `encaixar` |
| Exportar o texto do livro | botão `.tex` (baixa o capítulo com `gridstart`/`gridmid`/`gridend`) |
| Gerar PDF | botão `PDF` (ou `Ctrl+P`): cada folha sai como uma página de 176×240mm, sem margem, **com** o degradê do cartão de código |
| Salvar | automático em `localStorage` |

O `.tex` exportado compila com o `artbook.cls`: conferido com `pdflatex` no
próprio projeto (o único aviso é o `T1/cmtt/b/n` do `listings`, que já existe no
documento original).

## Próximos passos

1. **Prancha de várias linhas** (`prancha`/`pranchalinha`/`pranchacelula`, ver
   `PRANCHAS.md`): o editor faz a prancha de duas colunas fixas
   (`\pranchacodigoAbre`) e a página de figura (`\pranchafig`); a grade de 12
   colunas do `.cls` ainda não tem bloco.
2. **Hifenização em português** no paginador, se o número de páginas precisar
   bater com o PDF. Sem dicionário no navegador, isso pede um hifenizador em
   JavaScript (padrões de TeX) — só vale se a igualdade de paginação importar.
3. **Sem crédito na prancha dentro do `.cls`**: para o PDF também poder tirar o
   "Autoria Própria" sem deixar o travessão solto, o `\pranchacodLegenda`,
   `\pranchacodCredito` e `\sidecaption` precisam de um teste de crédito vazio
   (o `\sidecaption` já tem, para o rótulo, na l.382).
4. **Importar `.tex`**: o inverso do botão `.tex`, para abrir uma aula já
   escrita sem redigitar.
