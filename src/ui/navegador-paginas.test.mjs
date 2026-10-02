// filepath: web/src/ui/navegador-paginas.test.mjs
// Testes PUROS do navegador flutuante de páginas (Frente 5 do checklist).
//
// A integração com `IntersectionObserver` / `MutationObserver` é browser-only
// e fica verificada manualmente via `./abrir.sh`: este arquivo cobre só as
// funções puras que decidem saltos, aberturas e limites.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  alvoScrollPara,
  clampIndice,
  indiceAberturaAdjacente,
  inicioDaAbertura,
  lerIndiceSalto,
} from './navegador-paginas.mjs';

test('alvoScrollPara centraliza a folha na área visível', () => {
  const area = {
    scrollTop: 100,
    getBoundingClientRect: () => ({ top: 200, height: 600, bottom: 800, left: 0, right: 0, width: 0 }),
  };
  // Folha bem no centro → alvo 0.
  const folhaCentro = {
    getBoundingClientRect: () => ({ top: 300, height: 200, bottom: 500, left: 0, right: 0, width: 0 }),
  };
  assert.equal(alvoScrollPara(area, folhaCentro), 0);
  // Folha abaixo do centro → rola para baixo.
  const folhaBaixo = {
    getBoundingClientRect: () => ({ top: 900, height: 200, bottom: 1100, left: 0, right: 0, width: 0 }),
  };
  assert.equal(alvoScrollPara(area, folhaBaixo), 600);
});

test('alvoScrollPara nunca devolve negativo (clampa em 0)', () => {
  const area = {
    scrollTop: 0,
    getBoundingClientRect: () => ({ top: 100, height: 800, bottom: 900, left: 0, right: 0, width: 0 }),
  };
  // Folha acima do centro da área → alvo natural seria negativo.
  const folhaAcima = {
    getBoundingClientRect: () => ({ top: 50, height: 100, bottom: 150, left: 0, right: 0, width: 0 }),
  };
  assert.equal(alvoScrollPara(area, folhaAcima), 0);
});

test('alvoScrollPara devolve 0 quando a área tem altura zero', () => {
  const area = {
    scrollTop: 0,
    getBoundingClientRect: () => ({ top: 0, height: 0, bottom: 0, left: 0, right: 0, width: 0 }),
  };
  const folha = {
    getBoundingClientRect: () => ({ top: 0, height: 100, bottom: 100, left: 0, right: 0, width: 0 }),
  };
  assert.equal(alvoScrollPara(area, folha), 0);
});

test('clampIndice respeita os extremos e total=0', () => {
  assert.equal(clampIndice(0, 0), 0);
  assert.equal(clampIndice(0, 5), 0);
  assert.equal(clampIndice(5, -1), 0);
  assert.equal(clampIndice(5, 0), 0);
  assert.equal(clampIndice(5, 4), 4);
  assert.equal(clampIndice(5, 5), 4);
  assert.equal(clampIndice(5, 99), 4);
  assert.equal(clampIndice(NaN, 3), 0);
  assert.equal(clampIndice(5, NaN), 0);
});

test('modo revista navega pelas aberturas 1–2, 3–4, 5–6', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(inicioDaAbertura), [0, 0, 2, 2, 4, 4]);
  assert.equal(indiceAberturaAdjacente(0, 1), 2);
  assert.equal(indiceAberturaAdjacente(3, 1), 4);
  assert.equal(indiceAberturaAdjacente(4, -1), 2);
  assert.equal(indiceAberturaAdjacente(1, -1), 0);
});

test('lerIndiceSalto aceita 1..total e rejeita o resto', () => {
  assert.equal(lerIndiceSalto('3', 7), 3);
  assert.equal(lerIndiceSalto('1', 7), 1);
  assert.equal(lerIndiceSalto('7', 7), 7);
  assert.equal(lerIndiceSalto('99', 7), 7);     // cap no total
  assert.equal(lerIndiceSalto('0', 7), null);   // rejeita
  assert.equal(lerIndiceSalto('-2', 7), null);
  assert.equal(lerIndiceSalto('abc', 7), null);
  assert.equal(lerIndiceSalto('', 7), null);
  assert.equal(lerIndiceSalto('  4  ', 7), 4);  // tolera espaços
  assert.equal(lerIndiceSalto('4.5', 7), 4);    // parseInt trunca
  assert.equal(lerIndiceSalto(null, 7), null);
});
