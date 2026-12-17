# Estudo visual: TG ITA no editor × PDF compilado com a `ita.cls`

Comparação página a página do PDF de referência (`TG_relatório.pdf`, 85 páginas, compilado com `ita.cls`
opção `tg`) com o projeto `TG_relatorio` aberto no editor (109 páginas). Medidas do PDF: `mutool draw -F stext.json`
(tamanhos de fonte saem truncados: 11 = 12 pt, 9 = 10 pt, 24 = 24,88 pt). Medidas do editor: estilos computados no navegador.

Legenda da coluna "Onde": **CSS** = falta ou está errado em `css/tg-ita.css`/`academico.css`; **paginador** = regra de
composição, não de estilo; **dados** = o conteúdo do projeto/importação difere do `.tex`.

## 1. Corpo do texto

| Item | PDF (`ita.cls`) | Editor | Onde |
|---|---|---|---|
| Título de capítulo | 24,88 pt negrito, linha-base a 104 pt abaixo da margem (`\vspace*{50pt}` + `\Huge`) | 18 pt, colado no topo | CSS (`.capitulo` em tg-ita.css; a tese já tem `--ita-capitulo-topo`) |
| Título de seção (1.1) | 17,28 pt negrito, número e título separados por ~38 pt | 14 pt | CSS |
| Subseção (2.3.1) | 14,4 pt negrito | 14 pt (certo por acaso) | CSS (confirmar) |
| Subsubseção (2.4.4.1) | 12 pt negrito (padrão do `book`) | a conferir | CSS |
| Recuo de parágrafo | 17,9 pt (`\parindent` 1,5 em) | 35,4 pt (o dobro) | CSS |
| Espaço entre parágrafos | 6 pt (`\parskip{.5em}`, `ita.cls` l.780) | 10 pt no 1º, 5 pt nos seguintes | CSS |
| Entrelinha do corpo | 17,93 pt | 17,93 pt (corrigido hoje) | ok |
| Nota de rodapé | 10 pt, passo de 12 pt, filete curto | 10 pt, passo de 11,5 pt | CSS (pequeno) |
| Legenda de figura/tabela | 10 pt, passo de 12 pt, rótulo em caixa alta ("FIGURA 1.3 –") | 10 pt, passo de 13,8 pt, "Figura 1.3" | CSS (passo) + decisão (caixa alta; já listada como pendente) |
| Subfiguras | rótulo "(a)" **abaixo** da imagem, 10 pt | legenda por subfigura embaixo | conferir com o `.tex` |
| Cabeçalho corrente | "CAPÍTULO N. TÍTULO" + número, fio 0,5 pt | feito hoje | ok |
| Cabeçalho de Referências | "REFERÊNCIAS … número" nas folhas de continuação | só o número, no canto | paginador (cabeçalho corrente só existe para capítulos) |

## 2. Tabelas (maior causa de páginas a mais)

| Item | PDF | Editor |
|---|---|---|
| Passo entre linhas | 12 pt (10 pt, sem respiro) | 17,8 pt (13,8 pt de linha + 2 pt de padding em cima e embaixo) |
| Cabeçalho das colunas | numa linha ("G_SPEC G_HOPE …") | quebra em duas ("G_HOP / E"): colunas estreitas demais para `th` com `padding-right: 6pt` |
| Filetes | `booktabs`: topo, abaixo do cabeçalho, fim; grupos separados por filete parcial | filetes horizontais completos, sem os parciais (`\cmidrule`) |
| Legenda | acima, centralizada, 10 pt | acima, centralizada, 10 pt, com "(conclusão)"/"(continua)" |

Efeito medido: o capítulo 5 tem 25 páginas no PDF e 32 no editor; o capítulo 6, 4 contra 7.

## 3. Pré-textuais

| Item | PDF | Editor | Onde |
|---|---|---|---|
| Capa: "INSTITUTO…" | 17 pt | ~20 pt (maior que a caixa) | CSS |
| Capa: título do trabalho | 17 pt, sem hifenização | 17 pt com hifenização ("RE-PRESENTATION") | CSS (`hyphens: none` nos títulos) |
| Capa: "Curso de Engenharia…" | 24,88 pt | menor | CSS |
| Folha de rosto | linha "CDU 681.3" (9 pt) à direita; "Orientadora" e nome em 14 pt; "SÃO JOSÉ DOS CAMPOS/INSTITUTO…" em versaletes (17/11 pt) | sem CDU; 12 pt; caixa alta simples | CSS + dados (CDU) |
| Folha de aprovação | tudo em 10 pt; assinatura do coordenador; data "11 de Junho de 2026." | sem coordenador; tamanhos diferentes | CSS + dados |
| Resumo/Abstract | título 24,88 pt a 104 pt da margem, **sem número de página** na abertura, texto a 18 pt de passo | título 18 pt no alto, **mostra "v"**, passo de 20,7 pt | CSS (`.pagina-pretextual`: título, fólio na abertura, `line-height`) |
| Ordem | Abstract (p.6) antes do Resumo (p.7) | Resumo antes de Abstract | dados/importação (ordem do `.tex`) |
| Lista de Figuras | "FIGURA 1.1 –" em caixa alta, texto pendurado a 79 pt, pontilhado largo (". . . ."), 12 pt a 18 pt de passo | "Figura 1.1 –" sem pendurado, pontilhado curto, 12 pt a 20,7 pt; título com "(opcional)" | CSS + dados (placeholder "(opcional)" vazando no título) |
| Sumário | capítulos em versaletes com número em 14 pt; seções em negrito recuadas 14 pt; pontilhado largo; passo ~24 pt | capítulos em caixa alta simples; pontilhado curto; passo 18 pt | CSS |
| Ficha catalográfica | texto a 9 pt, caixa mais estreita, recuos pendurados | caixa e fonte maiores | CSS |
| Folha de registro (DD) | texto a 10 pt, caixa de 605 px, resumo ocupa a altura toda | resumo a 8 pt, caixa mais estreita; "(ver instruções no capítulo 7)" em vermelho vaza; "deixe em branco" nos campos vazios | CSS + dados (placeholders) |

## 4. Referências

| Item | PDF | Editor |
|---|---|---|
| Espaçamento | simples (14,4 pt), 12 pt entre entradas | 17,93 pt |
| Recuo | nenhum | 35,4 pt (herda `.par`) |
| Autores | "FEO, T. A.; RESENDE, M. G. C." | "FEO, Thomas A.; RESENDE, Mauricio G. C." (estilo diferente) |
| Texto | acentos e "&" corretos | `MART{\'I}NEZ`, `{HIN2Vec}`, `\&` crus (BibTeX não decodificado) |

## 5. Composição (não é CSS)

- A folha de abertura do capítulo 1 deixa metade em branco: a figura seguinte não cabe e o editor não puxa texto
  posterior para preencher, como o LaTeX faz com flutuantes. Soma páginas ao documento.
- "Nº DE PÁGINAS" e "f." na ficha usam a contagem do editor (108/109), não a do PDF.

## 6. Ordem sugerida de correção

1. Tabelas (passo 12 pt, sem quebra do cabeçalho, filetes `booktabs`): maior efeito na paginação.
2. Títulos (24,88/17,28/14,4 pt), recuo de 17,9 pt e `\parskip` de 6 pt.
3. Pré-textuais: título 24,88 pt, sem fólio na abertura, passo 18 pt, lista de figuras e sumário no formato da classe.
4. Referências: espaçamento simples, sem recuo, cabeçalho corrente.
5. Capa/folha de rosto/aprovação/registro: tamanhos, versaletes, sem hifenização.
6. Itens de dados e de composição (placeholders, ordem Abstract/Resumo, BibTeX, flutuantes).
