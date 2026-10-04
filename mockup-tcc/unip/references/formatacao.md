# Regras UNIP e divergências entre as fontes

Fontes confrontadas: o [Guia de normalização UNIP, revisado em junho de 2025](../../TemplateTCC_Unip_Noel/manual_de_normalizacao_abnt.pdf), o [modelo DOCX](../../TemplateTCC_Unip_Noel/template_trabalhos_academicos_unip.docx) e `configurações.tex` (extraído do pacote original). Classe identificada pela primeira diretiva do `main.tex`: `\documentclass[12pt, a4paper, twoside]{article}`. O pacote não tem classe `.cls` própria. Quando divergem, o guia é a regra escrita da UNIP; o DOCX serve como exemplo visual e pode refletir uma versão diferente.

| Elemento | Regra do template | Origem |
|---|---|---|
| Papel/classe | A4, 12 pt, article, twoside | declaração de classe |
| Fonte | Arial no template LaTeX; o guia aceita Arial ou Times New Roman | configuração 5–6; guia p. 9 |
| Passo normal | 14,5 × 1,5 = 21,75 TeX pt | configuração 8 e `size12.clo` |
| Margens | topo 30, base 20, interna 30, externa 20 mm | 44–46 |
| Mancha | 160×247 mm | derivada das margens e A4 |
| Cabeçalho | headheight 15 TeX pt; headsep padrão 25 TeX pt | 45 e `size12.clo` |
| Fólio | RO ímpar/LE par, sem régua; offset direito zero | 34–41 |
| plain | sem cabeçalho/rodapé | 126–132 |
| Texto | indentfirst, parindent 12,5 mm | 110–112 |
| Títulos primários | 12, negrito, maiúsculas, esquerda | guia p. 9; DOCX, página de Introdução |
| Títulos secundários | 12, negrito, esquerda; separação número/título de 1 em no LaTeX | configuração 81–89; DOCX |
| Títulos terciários/quaternários | 12, regular, esquerda no exemplo | DOCX, seções 2.2.1 e 2.2.1.1 |
| Título sem número | centralizado no LaTeX e no DOCX | configuração 91–94; guia p. 10 |
| Sumário/listas | títulos normais em negrito/centrados; entradas sem recuo | 49–66, 134–136 |
| Nomes | SUMÁRIO, LISTA DE FIGURAS, LISTA DE TABELAS, REFERÊNCIAS, RESUMO | 69–78 |
| Listas de figuras/tabelas | `Figura X.` / `Tabela X.`, reserva 5 em | 139–147 |
| Citação longa | recuo 40/0 mm, espaço simples; guia: fonte 10; DOCX: fonte 11 | configuração 97–106; guia p. 43; instrução no DOCX |
| Resumo | sem recuo; espaço posterior 1 em | 114–119 |
| Legendas e fontes de ilustrações | identificação (termo, número, travessão `–` e título) acima; fonte consultada abaixo, obrigatória mesmo para autoria própria; ambas em tamanho 10 e espaço simples. Para autoria própria, o DOCX exemplifica `Elaborado pelo autor (ano).`; o perfil preenche o ano atual e permite editá-lo | guia pp. 9 e 13; configuração 24–25; DOCX, seção 2 |
| Notas e paginação | fonte 10; notas alinhadas a partir da primeira letra, sem espaço entre linhas | guia pp. 9 e 48 |
| Títulos e parágrafos | texto em 1,5; parágrafo 12,5 mm; título primário inicia no anverso e o texto começa após espaço de 1,5 linha | guia pp. 9–12; DOCX, página de Introdução |
| Frente/verso e contagem | seções primárias em página ímpar; pré-textuais no anverso, salvo ficha no verso da folha de rosto; foliação visível desde a introdução | guia pp. 8, 11 e 20 |
| Equações | número opcional em algarismos arábicos alinhado à direita | guia p. 14; CSS base `.mat-num` |
| Floats | 8 TeX pt, elasticidade +2/−2 pt | 29–31 |
| Tabelas | booktabs e threeparttable disponíveis | 122–124 |
| Bibliografia | autor-data, destaque bf, URL sem `< >` | 2–3 e myurlstyle.sty |

Carregar `booktabs` não demonstra que toda tabela tenha somente fios horizontais; o guia remete tabelas ao padrão IBGE. O DOCX mostra a identificação abaixo em alguns exemplos, mas o renderer UNIP coloca a identificação acima e a linha `Fonte:` abaixo da ilustração, conforme a instrução escrita do guia. O guia diz que o número da página usa fonte 10 e fica a 2 cm das margens superior e externa; o CSS mede o topo pela linha de base do fólio. O documento `article` não tem capítulos e seu contador de figuras/tabelas não reinicia automaticamente por seção. Não copiar a numeração por capítulo do ITA.

### Divergência de citação longa

O guia UNIP 2025 especifica tamanho 10 para citações longas. A nota explicativa no DOCX manda usar tamanho 11; esse tamanho também corresponde ao `\\small` da configuração LaTeX (`size12.clo`: 10,95 TeX pt). O CSS mantém 10,9091 CSS pt (conversão de 10,95 TeX pt) e entrelinha simples de 13,5492 CSS pt até que a instituição indique qual documento prevalece. Não apresentar esse ponto como regra consensual.

O guia também estabelece espaço simples e tamanho 10 para notas de rodapé, paginação, legendas e fontes. O CSS usa esses valores para esses elementos. O exemplo DOCX não aplica o tamanho 10 de forma consistente a todas as legendas; aqui vale a regra escrita do guia.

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

## Conferência com os arquivos UNIP em 03/10/2026

O Guia PDF tem 57 páginas e foi extraído preservando o layout de texto. O DOCX foi convertido com LibreOffice para `/tmp/template_trabalhos_academicos_unip.pdf` (28 páginas A4); as páginas 19–21 mostram a introdução, títulos numerados, citação e legendas. O mockup atualizado foi impresso pelo Chromium para `/tmp/unip-css-preview.pdf` (3 páginas A4).

Na comparação visual, ambos mostram título primário em negrito e maiúsculas, títulos secundários em negrito, alinhamento de texto justificado, recuo inicial de 1,25 cm, página A4 e a mancha com margens espelhadas. O PDF do mockup usa Arial quando disponível e o fallback Liberation Sans neste ambiente; o DOCX convertido também depende das fontes instaladas. O CSS agora reduz fólio, legenda e fonte ao tamanho 10 pedido pelo guia, e mantém citações longas em 11 para seguir a instrução explícita do DOCX e o `\\small` da configuração LaTeX.

O DOCX diverge do guia ao posicionar a identificação abaixo da figura em alguns exemplos. No perfil UNIP, o renderer põe a identificação acima e a fonte consultada abaixo, conforme a instrução escrita; o DOCX também não demonstra de forma consistente o tamanho 10. A folha HTML sintética não prova a quebra de páginas, início de seções em anverso, sequência pré-textual nem a paginação final. Esses pontos dependem de comparação com um documento UNIP de referência completo.
