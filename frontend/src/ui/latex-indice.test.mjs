import test from 'node:test';
import assert from 'node:assert/strict';
import { indexar } from './latex-indice.mts';

test('resolve etiquetas e chaves em outros arquivos, inclusive citações múltiplas', () => {
  const tex = String.raw`\ref{intro} e \cite[p. 2]{a, b}`;
  const fontes = new Map([
    ['main.tex', tex],
    ['cap.tex', '\n\\label{intro}'],
    ['refs.bib', '@book{a,}\n@article{b,}'],
  ]);
  const indice = indexar(fontes);
  assert.deepEqual(indice.problemas, []);
  assert.deepEqual(indice.resolver('main.tex', 2), { arquivo: 'cap.tex', pos: 1, linha: 2 });
  assert.equal(indice.resolver('main.tex', tex.indexOf('cite')).linha, 1);
  assert.equal(indice.resolver('main.tex', tex.indexOf('b')).linha, 2);
});

test('avisos apontam para o código e desaparecem após a correção', () => {
  const tex = String.raw`% \ref{ignorada}
\begin{figure}
\cite{livro} \ref{fig}
\begin{verbatim}\cite{exemplo}\end{verbatim}`;
  const fontes = new Map([['main.tex', tex]]);
  assert.deepEqual(indexar(fontes).problemas.map(p => p.linha), [2, 3, 3]);
  fontes.set('main.tex', tex + '\n\\label{fig}\\end{figure}');
  fontes.set('refs.bib', '@book{livro,}');
  assert.deepEqual(indexar(fontes).problemas, []);
});

test('contorno mantém níveis, títulos formatados e posição após comentário', () => {
  const tex = String.raw`% 😀
\chapter*{Título}
\section[Curto]{Um \emph{teste}}`;
  const { contorno } = indexar(new Map([['main.tex', tex]]));
  assert.deepEqual(contorno.map(i => i.nivel), [0, 1]);
  assert.equal(contorno[1].texto, 'Um \\emph{teste}');
  assert.equal(contorno[1].pos, tex.indexOf('\\section'));
});

test('contorno lê os títulos do modelo TG ITA', () => {
  const tex = '\\chapterhead{1}{Nome}\\subheading{1.1}{Seção}\\mtoSubtitulo{3}{1.1.1}{Detalhe}';
  const { contorno } = indexar(new Map([['cap.tex', tex]]));
  assert.deepEqual(contorno.map(i => [i.nivel, i.texto]), [[0, 'Nome'], [1, 'Seção'], [2, 'Detalhe']]);
});
