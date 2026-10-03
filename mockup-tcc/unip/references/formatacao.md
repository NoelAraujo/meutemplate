# Origem das regras e diferenças do TG ITA

Fonte: `mockup-tcc/TemplateTCC_Unip_Noel/configurações.tex`, original extraído sem alteração. Classe identificada exclusivamente pela primeira diretiva do `main.tex`: `\documentclass[12pt, a4paper, twoside]{article}`. O ZIP tem 16 arquivos e nenhuma classe `.cls` própria.

| Elemento | Regra do template | Origem |
|---|---|---|
| Papel/classe | A4, 12 pt, article, twoside | declaração de classe |
| Fonte | Arial | configuração 5–6 |
| Passo normal | 14,5 × 1,5 = 21,75 TeX pt | configuração 8 e `size12.clo` |
| Margens | topo 30, base 20, interna 30, externa 20 mm | 44–46 |
| Mancha | 160×247 mm | derivada das margens e A4 |
| Cabeçalho | headheight 15 TeX pt; headsep padrão 25 TeX pt | 45 e `size12.clo` |
| Fólio | RO ímpar/LE par, sem régua; offset direito zero | 34–41 |
| plain | sem cabeçalho/rodapé | 126–132 |
| Texto | indentfirst, parindent 12,5 mm | 110–112 |
| Títulos numerados | normalsize, negrito, esquerda; intervalo 1 em | 81–89 |
| Seção sem número | normalsize, negrito, centrada | 91–94 |
| Sumário/listas | títulos normais em negrito/centrados; entradas sem recuo | 49–66, 134–136 |
| Nomes | SUMÁRIO, LISTA DE FIGURAS, LISTA DE TABELAS, REFERÊNCIAS, RESUMO | 69–78 |
| Listas de figuras/tabelas | `Figura X.` / `Tabela X.`, reserva 5 em | 139–147 |
| Citação longa | adjustwidth 40/0 mm, spacing 1, small | 97–106 |
| Resumo | sem recuo; espaço posterior 1 em | 114–119 |
| Legendas | labelsep=endash (`–`) | 24–25 |
| Floats | 8 TeX pt, elasticidade +2/−2 pt | 29–31 |
| Tabelas | booktabs e threeparttable disponíveis | 122–124 |
| Bibliografia | autor-data, destaque bf, URL sem `< >` | 2–3 e myurlstyle.sty |

Carregar `booktabs` não demonstra que toda tabela tenha somente fios horizontais. A posição das legendas, o tamanho das fontes em capa/rosto, os pontos de início da contagem e a caixa dos títulos numerados não são fixados neste arquivo. O documento `article` também não tem capítulos: seu contador de figuras/tabelas não é automaticamente reiniciado por seção. Não copiar a numeração por capítulo do ITA.

## Defaults relevantes da classe

`article.cls`/`size12.clo` da instalação TeX Live consultada:

- `normalsize`: 12 TeX pt, baseline 14,5 TeX pt.
- `small`: 10,95 TeX pt, baseline 13,6 TeX pt.
- `footnotesize`: 10 TeX pt, baseline 11 TeX pt.
- `parskip`: 0 pt com elasticidade positiva de 1 pt; CSS usa o valor natural zero.
- `headsep`: 25 TeX pt.
- `setspace` torna floats e notas simples; `linespread{1.5}` não é igual a `onehalfspacing` (que usa outro multiplicador).
- `titlesec` recebe formatos personalizados, mas a configuração não fornece `titlespacing`: não substituir seus defaults pelos vãos ITA. A integração deve medir/extrair esses espaços separadamente.

Conversões utilizadas: 12 → 11,9552 CSS pt; 21,75 → 21,6687 CSS pt; 10,95 → 10,9091 CSS pt; 13,6 → 13,5492 CSS pt; 14,5 → 14,4458 CSS pt; 8 → 7,9701 CSS pt.

## Ensaio independente em 03/10/2026

Gerado `/tmp/unip-audit/audit.tex` com duas páginas de texto sintético, sem usar o conteúdo do `main.tex`. Compilado com `xelatex -interaction=nonstopmode -halt-on-error audit.tex`, saída zero. A configuração original não foi alterada.

Substituições feitas somente na cópia temporária: Arial → Liberation Sans (Arial não instalada); Babel brazil → english e captionsbrazil → captionsenglish (idioma brasileiro ausente no TeX local). A primeira tentativa sem substituir o idioma falhou por essa dependência. Essas substituições permitem medir geometria/defaults, mas não validam hifenização em português ou métricas reais de Arial.

Telemetria TeX:

- Corpo: tamanho 12; baseline 21,75 pt; stretch 1,5.
- Citação: tamanho 10,95; baseline 13,6 pt; stretch 1.
- textwidth 455,24411 TeX pt ≈160 mm; textheight 702,78308 TeX pt ≈247 mm.
- headheight 15 pt; headsep 25 pt; indent 35,56593 pt ≈12,5 mm.

Extração PyMuPDF do PDF:

- Papel ≈210×297 mm.
- Texto ímpar na margem x=30 mm; primeira linha x=42,5 mm.
- Texto par na margem x=20 mm; primeira linha x=32,5 mm.
- Fólio ímpar termina em x≈190 mm; fólio par começa em x=20 mm; baseline de ambos y≈19,685 mm.
- Passo de duas linhas normais ≈7,644 mm; citação ≈4,779 mm.
- Títulos de seção e subseção medidos em 11,9552 PDF pt.
- Legenda: `Figura 1 – Legenda de teste`, fonte normal e corpo ≈11,9552 PDF pt.

O CSS reproduz os comprimentos naturais. Elasticidade TeX, justificação global e quebra de linha não são reproduzidas integralmente pelo navegador. O arquivo CSS também não pode sozinho mudar semântica dos blocos, sequência de páginas ou contadores.

## Conferência do navegador

O corpus independente `../index.html` foi aberto em Chromium headless e inspecionado visualmente. Geometria DOM medida: papel 209,996×296,999 mm; mancha 159,999 mm; esquerda ímpar 29,997 mm e par 19,997 mm. Títulos e corpo têm o mesmo tamanho; citação regular com recuo 40 mm; parágrafo com recuo 12,5 mm; fólio par à esquerda e ímpar à direita; `plain` sem fólio. Não houve erro de página ou recurso HTTP ausente nem transbordamento do corpus.

Impressão: três páginas A4, com conteúdo em todas as páginas e sem a bancada. A largura PDF reportada pelo Chromium foi 209,889 mm (arredondamento de emissão), enquanto a geometria DOM é A4. O fólio ficou com baseline y≈19,844 mm com o fallback local: diferença ≈0,159 mm em relação ao ensaio XeLaTeX. Não compensar essa diferença com uma constante de fonte como se Arial tivesse sido medida.

Trocar o atributo para TG ITA restaura a base acadêmica; trocar para Artbook e remover a composição de uma coluna restaura papel 176 mm. As sobrescritas UNIP são específicas ao seu perfil. Os recursos gerados nessa conferência ficaram em `/tmp/unip-preview.png`, `/tmp/unip-preview.pdf` e `/tmp/unip-visual-audit.json`; o HTML e o CSS são os artefatos permanentes.
