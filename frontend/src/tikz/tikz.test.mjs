import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTikz } from './preprocess.mts';
import { linhaDoBloco, blocosDaLinha } from '../blocks/prancha.mts';

test('TikZ com acentos portugueses vira TeX ASCII sem perder opções da figura', () => {
  const codigo = String.raw`\begin{tikzpicture}[scale=2]\node {Círculo, ação};\end{tikzpicture}`;
  const preparado = prepareTikz(codigo);
  assert.match(preparado, /\\begin\{tikzpicture\}\[scale=2\]/);
  assert.ok(preparado.includes(String.raw`C\'{\i}rculo, a\c{c}\~{a}o`));
  assert.match(preparado, /\\definecolor\{ctraco\}/);
});

test('mover a figura para a prancha e de volta preserva código TikZ e imagem compilada', () => {
  const tikz = String.raw`\begin{tikzpicture}\draw (0,0) circle (1);\end{tikzpicture}`;
  const linha = linhaDoBloco({ tipo: 'figura', dados: { imagem: 'imagens/tikz.png', tikz } });
  assert.equal(linha.figura.tikz, tikz);
  const [bloco] = blocosDaLinha(linha);
  assert.equal(bloco.dados.tikz, tikz);
  assert.equal(bloco.dados.imagem, 'imagens/tikz.png');
});
