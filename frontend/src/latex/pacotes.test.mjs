import test from 'node:test';
import assert from 'node:assert/strict';
import { analisarProjetoLatex } from './projeto.mts';
import { criarZip } from './fixtures/corpus.mjs';
import { parseLatex } from './parser.mts';

test('classe e pacotes encadeados no ZIP prevalecem sobre cópias inativas', async () => {
  const projeto = await analisarProjetoLatex(criarZip({
    'livro/principal.tex': '\\documentclass{curso}\n\\begin{document}\n\\aviso{Revisão}\n\\end{document}',
    'livro/curso.cls': '\\LoadClass{article}\\RequirePackage{estilos/guia}',
    'livro/estilos/guia.sty': '\\RequirePackage{base}\\newcommand{\\aviso}[1]{\\realce{#1}}',
    'livro/estilos/base.sty': '\\RequirePackage{guia}\\newcommand{\\realce}[1]{\\textbf{#1}}\\endinput\\def\\realce#1{erro}',
    'livro/copia.sty': '\\renewcommand{\\realce}[1]{errado}',
  }));
  assert.equal(projeto.blocos[0].texto, '**Revisão**');
  assert.deepEqual(projeto.arquivosIgnorados, ['livro/copia.sty']);
  assert.equal(projeto.blocos[0].fonte.linha, 3);
});

test('macros de documentação preservam o comando, o argumento e o percentual literal', () => {
  const texto = "\\newcommand{\\barra}{\\symbol{'134}}\\newcommand{\\cmd}[1]{\\texttt{\\barra#1}}"
    + '\\begin{document}\\cmd{minha} e \\Verb|\\cmd{100%}|.\\end{document}';
  assert.equal(parseLatex(texto).blocos[0].texto, '\u0060\\minha\u0060 e \u0060\\cmd{100%}\u0060.');
});

test('macros com unidades, frações e fonte local viram marcação nativa', () => {
  const texto = '\\newcommand{\\dimensao}[1]{\\textsf{Medida}: \\unit[#1]{cm}}'
    + '\\begin{document}\\dimensao{2\\nicefrac{1}{2}}\\end{document}';
  assert.equal(parseLatex(texto).blocos[0].texto, '\\fonte{sans}{Medida}: 2$\\frac{1}{2}$ cm');
});
