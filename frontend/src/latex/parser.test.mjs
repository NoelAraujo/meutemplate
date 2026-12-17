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
