import test from 'node:test';
import assert from 'node:assert/strict';
import { indiceDepoisDoDesenho, folhaUnicaLigada, indiceDaFolhaUnica, trazerFolhaDe, trechoAMostra } from './folha-unica.mts';

test('o redesenho mantém a folha enquanto o bloco que a abre continua nela', () => {
  assert.equal(indiceDepoisDoDesenho([['a'], ['b', 'c'], ['d']], 1, 'b'), 1);
  // Parágrafo partido entre a 2.ª e a 3.ª: quem lê a 3.ª fica na 3.ª.
  assert.equal(indiceDepoisDoDesenho([['a'], ['b'], ['b', 'c']], 2, 'b'), 2);
});

test('folha nova ou removida antes da atual não troca o que o autor está vendo', () => {
  assert.equal(indiceDepoisDoDesenho([['novo'], ['a'], ['b'], ['c']], 1, 'b'), 2);
  assert.equal(indiceDepoisDoDesenho([['b'], ['c']], 1, 'b'), 0);
});

test('com o trecho partido em várias folhas, vai para a mais próxima', () => {
  assert.equal(indiceDepoisDoDesenho([['b'], ['x'], ['y'], ['z'], ['b']], 3, 'b'), 4);
});

test('bloco apagado ou documento menor: o número é preso aos limites', () => {
  assert.equal(indiceDepoisDoDesenho([['a'], ['c']], 5, 'b'), 1);
  assert.equal(indiceDepoisDoDesenho([], 3, 'b'), 0);
  assert.equal(indiceDepoisDoDesenho([['a'], []], 1, null), 1);
});

test('sem tela o modo fica desligado e não atrapalha quem o consulta', () => {
  assert.equal(folhaUnicaLigada(), false);
  assert.equal(indiceDaFolhaUnica(), null);
  assert.equal(trazerFolhaDe(null), false);
});

test('entre os trechos de um bloco, prefere o que está à mostra', () => {
  const trecho = (oculto) => ({ closest: () => (oculto ? {} : null) });
  const [a, b] = [trecho(true), trecho(false)];
  assert.equal(trechoAMostra([a, b]), b);
  assert.equal(trechoAMostra([a]), a);
  assert.equal(trechoAMostra([]), undefined);
});
