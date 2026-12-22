import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preferenciasFundo } from './preferencias.mts';

test('o fundo do tema permanece ativo até a escolha explícita de um ambiente', () => {
  const inicial = preferenciasFundo(null);
  assert.equal(inicial.cena, 'tema');
  for (const invalido of ['{', 'null', '{"cena":"constructor","velocidade":0,"veu":1,"mouse":"não"}']) {
    assert.deepEqual(preferenciasFundo(invalido), inicial);
  }
  assert.equal(preferenciasFundo(null, true).pausado, true);
});
