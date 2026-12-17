# Importar um projeto LaTeX (.zip)

Em **Arquivo → Importar projeto LaTeX…**, escolha o ZIP do projeto (o Overleaf gera um em *Download → Source*).
A análise acontece inteira no navegador e nada do ZIP é executado. Só as imagens são enviadas ao armazenamento,
e apenas depois que você confirma a prévia. A importação sempre cria um projeto novo.

## O que é convertido

| No LaTeX | No editor |
|---|---|
| `\chapter`, `\section` … `\subparagraph` | capítulo, seção e subseções (sem `\chapter`, `\section` vira capítulo) |
| `\emph`, `\textit`, `\textbf`, `\texttt`, `\underline`, `\url`, `\href` | marcação do editor; em `\href`, o endereço fica entre parênteses |
| `itemize`, `enumerate`, `description`, com sublistas | lista |
| `quote`, `quotation`, `displayquote`, `citacao`, `verse` | citação em bloco, com a autoria escrita no fim |
| `\footnote`, `\marginpar`, `\todo` | nota de rodapé; nota lateral |
| `$…$`, `\(…\)`, `\[…\]`, `equation`, `align`, `gather`, `multline`… | matemática inline ou bloco de equação |
| `figure`, `wrapfigure`, `\includegraphics` | figura, com legenda, etiqueta, fonte e largura |
| `table`, `quadro`, `tabular`, `tabularx`, `longtable` | tabela ou quadro |
| `verbatim`, `lstlisting`, `minted` | bloco de código |
| `\label`, `\ref`, `\eqref`, `\autoref` | etiquetas e referências de título, figura, tabela e equação |
| `\cite`, `\parencite`, `\textcite`, `\citeonline`… e arquivos `.bib` | citações e blocos de referência; `@string` e `#` são resolvidos |
| `\newcommand`, `\def` simples, `\DeclareMathOperator` (inclusive em `.sty`/`.cls` do ZIP) | expandidos |
| `\input`, `\include`, `\subfile`, `\import`, `\subimport` | incorporados na posição em que aparecem |
| `abstract`, `minipage`, `multicols`, `center` | parágrafos comuns |

**Imagens:** PNG e JPEG entram byte a byte, sem perder transparência nem resolução. SVG vira PNG a 300 dpi.

## Limites conhecidos

- **PDF e EPS como imagem** não são convertidos: a figura entra sem arquivo. Converta para PNG e escolha a imagem no bloco.
- **TikZ, PGF e outros desenhos por código** nunca são compilados na importação. A legenda e a etiqueta entram numa figura
  vazia, e o código original vem logo abaixo. Para desenhar, abra o editor TikZ e cole o código.
- **Figura com várias imagens** vira uma figura por imagem, cada uma com número próprio; a numeração seguinte muda.
- **Células mescladas** (`\multicolumn`, `\multirow`) ficam na primeira célula; as outras entram vazias.
- **Teoremas, `thebibliography` e ambientes desconhecidos** ficam como código LaTeX, com aviso. No pacote exportado,
  esse código sai impresso como texto, não é executado.
- **Macros com condicionais** (`\if…`, `\ifstrequal`) ficam literais, com aviso.
- Seções com asterisco passam a ser numeradas. Versalete, cores, rotação e recorte de imagem se perdem.
- Classe, estilos e formato bibliográfico do original não são aplicados: vale o modelo escolhido no editor.
- **Tamanho:** ZIP de até 50 MB, 12 MB de imagens usadas, 4 MB de `.bib`, 5 MB de texto e 500 includes.

## Como revisar

1. Na prévia, abra **Avisos**, **Preservado como LaTeX** e **Não importado**. Cada item traz arquivo e linha.
2. Clique em **Baixar relatório completo** antes de continuar e guarde-o junto do ZIP original.
3. Depois de importar, procure blocos “Ambiente LaTeX: …” e figuras sem imagem: são os que pedem ação sua.
4. Confira `??` no texto: indica referência cuja etiqueta não existe no original.
5. Compare títulos, numeração de figuras e tabelas e a lista de referências com o PDF original.

## Para quem mantém o código

O fluxo é `zip.mts` → `projeto.mts` (`includes.mts`, `imagens.mts`) → `parser.mts` → `blocos.mts` e `bibliografia.mts` →
`relatorio.mts`, em `frontend/src/latex/`. Os testes são `latex.test.mjs` (parser) e `corpus.test.mjs`, que importa os
projetos de `fixtures/`, exporta o `.tex` e o compila. A compilação dos perfis acadêmicos é pulada quando faltam os
pacotes `abntex2` e `babel-portuges` no TeX da máquina.
