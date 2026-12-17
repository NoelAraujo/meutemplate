import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CENAS, preferenciasFundo } from './preferencias.mts';

test('o fundo do tema permanece ativo até a escolha explícita de um ambiente', () => {
  const inicial = preferenciasFundo(null);
  assert.equal(inicial.cena, 'tema');
  for (const invalido of ['{', 'null', '{"cena":"constructor","velocidade":0,"veu":1,"mouse":"não"}']) {
    assert.deepEqual(preferenciasFundo(invalido), inicial);
  }
  assert.equal(preferenciasFundo(null, true).pausado, true);
});

test('todos os ambientes do mockup têm miniatura e mantêm seus ajustes', () => {
  const html = readFileSync(new URL('../../../mockup-fundo.html', import.meta.url), 'utf8');
  const ids = Array.from(html.matchAll(/data-cena="([^"]+)"/g), m => m[1]);
  assert.deepEqual(new Set(Object.keys(CENAS)), new Set(['tema', ...ids]));
  for (const cena of ids) {
    const imagem = readFileSync(new URL(`./previas/${cena}.webp`, import.meta.url));
    assert.equal(imagem.toString('ascii', 8, 12), 'WEBP');
    const fundo = { cena, velocidade: .65, veu: .35, mouse: false, digitar: false, pausado: false };
    assert.deepEqual(preferenciasFundo(JSON.stringify(fundo), true), fundo);
  }
});
