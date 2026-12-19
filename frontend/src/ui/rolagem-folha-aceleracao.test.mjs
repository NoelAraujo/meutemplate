import test from 'node:test';
import assert from 'node:assert/strict';
import { velocidadeSegurando, passoDoQuadro, polegar, VELOCIDADE_INICIAL, VELOCIDADE_MAXIMA, TEMPO_ATE_O_TETO_MS } from './rolagem-folha-aceleracao.mts';

test('acelera do início ao teto e não passa dele', () => {
  assert.equal(velocidadeSegurando(0), VELOCIDADE_INICIAL);
  assert.equal(velocidadeSegurando(TEMPO_ATE_O_TETO_MS), VELOCIDADE_MAXIMA);
  assert.equal(velocidadeSegurando(TEMPO_ATE_O_TETO_MS * 10), VELOCIDADE_MAXIMA);
  assert.ok(velocidadeSegurando(300) < velocidadeSegurando(900));
});
test('movimento reduzido mantém velocidade constante', () => {
  assert.equal(velocidadeSegurando(5000, true), VELOCIDADE_INICIAL);
});
test('um quadro longo demais não faz a folha saltar', () => {
  assert.equal(passoDoQuadro(0, 5000), VELOCIDADE_INICIAL * 0.05);
  assert.equal(passoDoQuadro(0, -10), 0);
});
test('polegar: invisível sem rolagem, proporcional com ela', () => {
  assert.equal(polegar(0, 500, 500, 400).visivel, false);
  const p = polegar(0, 4000, 400, 400);
  assert.equal(p.topo, 0);
  assert.equal(p.altura, 40);
  const fim = polegar(3600, 4000, 400, 400);
  assert.equal(fim.topo + fim.altura, 400);
  assert.equal(polegar(0, 40000, 400, 400).altura, 24);
});
