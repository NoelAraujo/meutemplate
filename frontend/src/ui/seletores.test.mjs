// filepath: web/src/ui/seletores.test.mjs
//
// `escaparSeletor` é o único ponto de escape dos IDs interpolados em seletores
// CSS. No navegador usa `CSS.escape`; no Node (sem `CSS`) cai na mesma regra.
// Aqui provamos a regra de reserva com os caracteres que quebravam o seletor:
// aspas, colchete, barra invertida e quebra de linha.
import test from 'node:test';
import assert from 'node:assert/strict';

import { escaparSeletor } from './seletores.mts';

test('ID comum passa igual', () => {
  assert.equal(escaparSeletor('bloco-01'), 'bloco-01');
  assert.equal(escaparSeletor(''), '');
  assert.equal(escaparSeletor(null), '');
  assert.equal(escaparSeletor(undefined), '');
});

test('aspas, colchete e barra invertida saem escapados', () => {
  assert.equal(escaparSeletor('a"b'), 'a\\"b', 'aspas não fecham o atributo');
  assert.equal(escaparSeletor('a]b'), 'a\\]b', 'colchete não fecha o seletor');
  assert.equal(escaparSeletor('a\\b'), 'a\\\\b', 'barra invertida vira literal');
});

test('controles e dígito inicial seguem a regra de CSS.escape', () => {
  assert.equal(escaparSeletor('a\nb'), 'a\\a b');
  assert.equal(escaparSeletor('123'), '\\31 23', 'dígito inicial é escapado');
  assert.equal(escaparSeletor('-1'), '-\\31 ');
  assert.equal(escaparSeletor('-'), '\\-');
  assert.equal(escaparSeletor('a b'), 'a\\ b');
});

test('quando o navegador tem CSS.escape, o helper delega a ele', () => {
  const anterior = globalThis.CSS;
  const recebidos = [];
  globalThis.CSS = { escape: (valor) => { recebidos.push(valor); return 'ESCAPADO'; } };
  try {
    assert.equal(escaparSeletor('a"b]'), 'ESCAPADO');
    assert.deepEqual(recebidos, ['a"b]']);
  } finally {
    if (anterior === undefined) delete globalThis.CSS;
    else globalThis.CSS = anterior;
  }
});
