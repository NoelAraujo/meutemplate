import test from 'node:test';
import assert from 'node:assert/strict';
import { ajustarNiveis, escreverItens, lerItens, mudarNivel, numerarItens } from './lista-niveis.mts';

const niveis = (itens) => itens.map((item) => item.nivel);

test('o nível é a tabulação no começo da linha e vai e volta igual', () => {
  const texto = 'um\n\tdois\n\t\ttres\nquatro';
  assert.deepEqual(niveis(lerItens(texto)), [0, 1, 2, 0]);
  assert.equal(escreverItens(lerItens(texto)), texto);
});

test('Tab desce um nível só, e nunca o primeiro item', () => {
  const lista = lerItens('um\ndois\ntres');
  assert.deepEqual(niveis(mudarNivel(lista, 0, 0, 1)), [0, 0, 0]);
  const um = mudarNivel(lista, 1, 1, 1);
  assert.deepEqual(niveis(um), [0, 1, 0]);
  assert.deepEqual(niveis(mudarNivel(um, 1, 1, 1)), [0, 1, 0], 'não pula de nível');
  assert.deepEqual(niveis(mudarNivel(um, 2, 2, 1)), [0, 1, 1]);
});

test('Shift+Tab leva os subitens junto', () => {
  const lista = lerItens('um\n\tdois\n\t\ttres\n\tquatro');
  assert.deepEqual(niveis(mudarNivel(lista, 1, 1, -1)), [0, 0, 1, 1]);
});

test('níveis soltos são ajustados e a numeração reinicia em cada subnível', () => {
  assert.deepEqual(niveis(ajustarNiveis(lerItens('\t\tum\n\t\t\tdois'))), [0, 1]);
  assert.deepEqual(numerarItens([0, 1, 1, 0, 1]), [1, 1, 2, 2, 1]);
});
