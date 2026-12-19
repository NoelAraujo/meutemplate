import test from 'node:test';
import assert from 'node:assert/strict';
import { expandirMacros } from './macros.mts';
import { parseLatex } from './parser.mts';

test('xargs: múltiplos padrões, argumento vazio, vírgula protegida e mapa', () => {
  const origem = 'Veja \\f{A} e \\f[]{B}[fim].';
  const { texto, mapa } = expandirMacros(origem, '\\newcommandx{\\f}[3][1={a,b},3={c}]{#1/#2/#3}');
  assert.equal(texto, 'Veja a,b/A/c e /B/fim.');
  assert.equal(mapa[texto.indexOf('fim')], origem.lastIndexOf('\\f'));
  assert.equal(mapa.at(-1), origem.length - 1);
});

test('xparse: estrela, padrão, opcionais presentes e ausentes', () => {
  const pre = '\\NewDocumentCommand{\\itemx}{s O{X} +m o}{\\IfBooleanTF{#1}{*}{-}#2:#3\\IfValueTF{#4}{/#4}{!}}';
  assert.equal(expandirMacros('\\itemx{A} \\itemx*[Y]{B}[C]', pre).texto, '-X:A! *Y:B/C');
  assert.equal(expandirMacros('\\f \\f[]', '\\DeclareDocumentCommand\\f{o}{\\IfNoValueTF{#1}{ausente}{presente}}').texto, 'ausente presente');
});

test('provide respeita definição existente e gdef aceita parâmetros simples', () => {
  assert.equal(expandirMacros('\\f{X}', '\\gdef\\f #1{(#1)}\\providecommand{\\f}{erro}').texto, '(X)');
});

test('ifthenelse com isempty dentro de macro do preâmbulo', () => {
  const artigo = '\\newcommand{\\f}[2][]{\\ifthenelse{\\isempty{#1}}{#2}{#1: #2}}\\begin{document}\\f{A} e \\f[B]{C}\\end{document}';
  assert.equal(parseLatex(artigo).blocos[0].texto, 'A e B: C');
});

test('não altera assinaturas incompatíveis, chamadas incompletas e exemplos literais', () => {
  const pre = '\\NewDocumentCommand{\\f}{v}{erro}\\newcommand{\\g}[1]{(#1)}';
  const exemplo = '\\f|x| \\Verb|\\g{exemplo}| \\g';
  assert.equal(expandirMacros(exemplo, pre).texto, exemplo);
});
