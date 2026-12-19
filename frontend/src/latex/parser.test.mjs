import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

test('\\paragraph* vira a abertura em negrito do parágrafo; com \\label continua título', async () => {
  const { parseLatex } = await import('./parser.mts');
  const { blocos } = parseLatex('\\begin{document}\\section{A}\n\\paragraph*{NPI e tempo.} Texto aqui.\n\n\\paragraph*{Outro\\label{p:o}.} Mais.\n\\end{document}');
  assert.deepEqual(blocos.map((b) => b.tipo), ['titulo', 'paragrafo', 'titulo', 'paragrafo']);
  assert.equal(blocos[1].texto, '**NPI e tempo.** Texto aqui.');
  assert.equal(blocos[2].emLinha, undefined);
});

test('o % no fim das linhas de uma macro não parte a frase', async () => {
  const { parseLatex } = await import('./parser.mts');
  const tex = String.raw`\documentclass{book}
\newcommand{\cmd}[2][]{%
  \texttt{#2}%
  \ifthenelse{\isempty{#1}}%
    {% sem pacote
      \index{#2}% nome
    }%
    {% com pacote
      \index{#2 (#1)}% nome
    }%
}
\newcommand{\dois}{um

dois}
\begin{document}
Use o \cmd{nota} agora e vários \cmd{item}s.

\dois
\end{document}`;
  assert.deepEqual(parseLatex(tex).blocos.map((b) => b.texto), ['Use o `nota` agora e vários `item`s.', 'um', 'dois']);
});

test('\\part abre como parte, e \\partial continua matemática', async () => {
  const { parseLatex } = await import('./parser.mts');
  const { blocos } = parseLatex(String.raw`\documentclass{book}\begin{document}\part{Primeira}
\chapter{Um}
Texto com $\partial x$.
\end{document}`);
  assert.deepEqual(blocos.map((b) => [b.tipo, b.titulo ?? b.texto, b.parte]),
    [['titulo', 'Primeira', 'Part'], ['titulo', 'Um', undefined], ['paragrafo', 'Texto com $\\partial x$.', undefined]]);
  const emPortugues = parseLatex(String.raw`\documentclass{book}\usepackage[brazil]{babel}\begin{document}\part*{Primeira}\end{document}`);
  assert.deepEqual(emPortugues.blocos.map((b) => [b.parte, b.semNumero]), [['Parte', true]]);
});
