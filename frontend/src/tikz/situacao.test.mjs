// Situação da geração automática das subfiguras TikZ (módulo puro) e o campo
// `imagem` de uma célula TikZ escrita só com o código.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  definirSituacaoTikz, esquecerSituacoesTikz, situacaoTikz, textoSemImagemTikz,
} from './situacao.mts';
import * as st from '../state.ts';

test('a situação vale só para o código que a produziu', () => {
  assert.equal(definirSituacaoTikz('b', 'l', 'A', { fase: 'erro', mensagem: 'x' }), true);
  assert.equal(definirSituacaoTikz('b', 'l', 'A', { fase: 'erro', mensagem: 'x' }), false);
  assert.deepEqual(situacaoTikz('b', 'l', 'A'), { fase: 'erro', mensagem: 'x' });
  assert.equal(situacaoTikz('b', 'l', 'B'), null);
  assert.match(textoSemImagemTikz('b', 'l', 'B'), /gerando/);
  definirSituacaoTikz('b', 'l', 'A', null);
});

test('o texto da célula diz o que está acontecendo', () => {
  assert.match(textoSemImagemTikz('b', 'l', '  '), /escreva o código/);
  definirSituacaoTikz('b', 'l', 'A', { fase: 'erro', mensagem: 'Undefined control sequence.' });
  assert.equal(textoSemImagemTikz('b', 'l', 'A'),
    '(não foi possível gerar o desenho TikZ: Undefined control sequence. Corrija o código no inspetor.)');
  definirSituacaoTikz('b', 'l', 'A', { fase: 'permissao' });
  assert.match(textoSemImagemTikz('b', 'l', 'A'), /pasta do projeto/);
  assert.equal(esquecerSituacoesTikz('permissao'), true);
  assert.equal(situacaoTikz('b', 'l', 'A'), null);
});

test('a célula TikZ sem o campo imagem aceita o PNG compilado', () => {
  st.substituir([{ id: 'p1', tipo: 'prancha', dados: { linhas: [
    { id: 'l3', figura: { tipo: 'tikz', tikz: '\\begin{tikzpicture}\\end{tikzpicture}' }, codigo: null },
  ] } }]);
  assert.equal(st.updateDados('p1', 'linhas.l3.figura.imagem', 'imagens/abc.png'), true);
  assert.equal(st.linhasDaPrancha('p1')[0].figura.imagem, 'imagens/abc.png');
  assert.match(st.linhasDaPrancha('p1')[0].figura.tikz, /tikzpicture/);
  // Campo desconhecido continua recusado.
  assert.equal(st.updateDados('p1', 'linhas.l3.figura.inventado', 1), false);
});
