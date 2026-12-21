import test from 'node:test';
import assert from 'node:assert/strict';
import { encontrarArquivosOrfaos } from './latex-orfaos.mts';

test('encontrarArquivosOrfaos detecta imagens e .tex não referenciados ignorando comentários', () => {
  const arquivos = [
    {
      caminho: 'tese.tex',
      texto: [
        '\\documentclass{ita}',
        '\\graphicspath{{Figuras/}}',
        '\\begin{document}',
        '\\input{Cap1/cap1}',
        '% \\input{Cap1/rascunho}',
        '% \\includegraphics{antiga.png}',
        '\\end{document}',
      ].join('\n'),
    },
    {
      caminho: 'Cap1/cap1.tex',
      texto: '\\chapter{Intro}\\includegraphics[width=0.8\\textwidth]{grafico}',
    },
    { caminho: 'Cap1/rascunho.tex', texto: '\\includegraphics{so_no_rascunho.png}' },
    { caminho: 'Figuras/grafico.pdf', asset: 'a1' },
    { caminho: 'Figuras/antiga.png', asset: 'a2' },
    { caminho: 'Figuras/so_no_rascunho.png', asset: 'a3' },
    { caminho: 'ita.cls', texto: '\\includegraphics{Figuras/logo_ita}' },
    { caminho: 'Figuras/logo_ita.png', asset: 'a4' },
    { caminho: 'Referencias/referencias.bib', texto: '@article{a, title={A}}' },
  ];

  const r = encontrarArquivosOrfaos(arquivos, 'tese.tex');
  assert.deepEqual(r.tex, ['Cap1/rascunho.tex']);
  assert.deepEqual(r.imagens, ['Figuras/antiga.png', 'Figuras/so_no_rascunho.png']);
  assert.equal(r.emUso, 4); // tese.tex, Cap1/cap1.tex, Figuras/grafico.pdf, Figuras/logo_ita.png
});

test('encontrarArquivosOrfaos resolve subimport e macros de diretório de forma conservadora', () => {
  const arquivos = [
    {
      caminho: 'main.tex',
      texto: '\\subimport{sec/}{intro}\n\\includegraphics{\\figdir/diagrama.svg}',
    },
    { caminho: 'sec/intro.tex', texto: 'Olá' },
    { caminho: 'imgs/diagrama.svg', asset: 'a1' },
    { caminho: 'imgs/lixo.jpg', asset: 'a2' },
  ];

  const r = encontrarArquivosOrfaos(arquivos, 'main.tex');
  assert.deepEqual(r.tex, []);
  assert.deepEqual(r.imagens, ['imgs/lixo.jpg']);
  assert.equal(r.emUso, 3);
});
