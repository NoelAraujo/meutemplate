// filepath: web/src/tikz/pendentes.test.mjs
// Quem espera o PNG: a regra "código preenchido, imagem vazia" vale para a
// célula da Prancha e para o bloco Figura (é o que a CLI grava ao gerar um
// diagrama). Módulo puro — roda no Node sem DOM.

import test from 'node:test';
import assert from 'node:assert/strict';

import { desenhosPendentes } from './pendentes.mts';

const codigo = '\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}';

const prancha = (linhas) => ({ id: 'p1', tipo: 'prancha', dados: { linhas } });
const figura = (dados) => ({ id: 'f1', tipo: 'figura', dados });

test('figura com tikz e sem imagem espera o PNG', () => {
  const pendentes = desenhosPendentes([figura({ imagem: '', tikz: codigo })]);
  assert.deepEqual(pendentes, [{ blocoId: 'f1', linhaId: '', destino: 'figura', codigo }]);
});

test('figura que já tem imagem não é candidata, e sem código também não', () => {
  assert.deepEqual(desenhosPendentes([figura({ imagem: 'imagens/a.png', tikz: codigo })]), []);
  assert.deepEqual(desenhosPendentes([figura({ imagem: '', tikz: '   ' })]), []);
  assert.deepEqual(desenhosPendentes([figura({ imagem: '' })]), []);
});

test('a célula da Prancha continua sendo candidata, com o id da linha', () => {
  const pendentes = desenhosPendentes([prancha([
    { id: 'l1', figura: { tipo: 'tikz', tikz: codigo, imagem: '' } },
    { id: 'l2', figura: { tipo: 'imagem', imagem: 'imagens/b.png' } },
    { id: 'l3', figura: { tipo: 'tikz', tikz: codigo, imagem: 'imagens/c.png' } },
  ])]);
  assert.deepEqual(pendentes.map((p) => [p.blocoId, p.linhaId, p.destino]),
    [['p1', 'l1', 'prancha']]);
});

test('a ordem do documento é respeitada e blocos sem id são ignorados', () => {
  const pendentes = desenhosPendentes([
    figura({ imagem: '', tikz: codigo }),
    { tipo: 'figura', dados: { imagem: '', tikz: codigo } },
    { id: 'p2', tipo: 'paragrafo', dados: { texto: 'x' } },
    { id: 'f2', tipo: 'figura', dados: { imagem: '', tikz: `${codigo}\n% outro` } },
  ]);
  assert.deepEqual(pendentes.map((p) => p.blocoId), ['f1', 'f2']);
});
