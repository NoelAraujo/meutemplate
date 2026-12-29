import test from 'node:test';
import assert from 'node:assert/strict';
import { parteDaPosicao, posicaoNoTodo } from './caret-partes.mts';

const p = (...pares) => pares.map(([tamanho, corte]) => ({ tamanho, corte }));

test('o texto que transborda leva o cursor para a parte da folha seguinte', () => {
  const posicao = posicaoNoTodo(p([900, 0]), 0, 900);
  // O corte engoliu um espaço: 700 + 1 + 199.
  assert.deepEqual(parteDaPosicao(p([700, 0], [199, 1]), posicao), { indice: 1, offset: 199 });
});

test('o corte que anda não desloca o cursor', () => {
  const posicao = posicaoNoTodo(p([700, 0], [199, 1]), 1, 50);
  assert.deepEqual(parteDaPosicao(p([720, 0], [179, 1]), posicao), { indice: 1, offset: 30 });
  assert.deepEqual(parteDaPosicao(p([900, 0]), posicao), { indice: 0, offset: 751 });
});

test('três partes: a do meio também conta', () => {
  const partes = p([10, 0], [10, 1], [10, 1]);
  for (const [i, o] of [[0, 3], [1, 0], [1, 10], [2, 0], [2, 10]]) {
    assert.deepEqual(parteDaPosicao(partes, posicaoNoTodo(partes, i, o), o === 0), { indice: i, offset: o });
  }
});

test('corte sem espaço (itens de lista): o cursor fica do lado em que estava', () => {
  const partes = p([10, 0], [5, 0]);
  assert.deepEqual(parteDaPosicao(partes, 10, false), { indice: 0, offset: 10 });
  assert.deepEqual(parteDaPosicao(partes, 10, true), { indice: 1, offset: 0 });
});

test('texto que encolheu: prende no fim', () => {
  assert.deepEqual(parteDaPosicao(p([10, 0]), 50), { indice: 0, offset: 10 });
});
