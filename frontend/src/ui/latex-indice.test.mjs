import test from 'node:test';
import assert from 'node:assert/strict';
import { indexar } from './latex-indice.mts';

test('indexar reconhece \\label gerado por macro \\newcommand e resolve destino da chamada', () => {
  const fontes = new Map([
    [
      'tese.tex',
      [
        '\\newcommand{\\perfisres}[3]{%',
        '  \\begin{figure}',
        '    \\caption{#3}',
        '    \\label{fig:res_#1_#2}',
        '  \\end{figure}',
        '}',
      ].join('\n'),
    ],
    [
      'Cap5/cap5.tex',
      [
        'Veja a Figura~\\ref{fig:res_exp1_gap_constr} e a Figura~\\ref{fig:nao_existe}.',
        '',
        '\\perfisres{exp1}{gap_constr}{Experimento 1}',
      ].join('\n'),
    ],
  ]);

  const idx = indexar(fontes);
  assert.equal(idx.problemas.length, 1);
  assert.equal(idx.problemas[0].texto, 'Etiqueta inexistente fig:nao_existe');

  const posRef = (fontes.get('Cap5/cap5.tex') ?? '').indexOf('fig:res_exp1_gap_constr');
  const dest = idx.resolver('Cap5/cap5.tex', posRef);
  assert.ok(dest);
  assert.equal(dest.arquivo, 'Cap5/cap5.tex');
  assert.equal(dest.linha, 3);
});
