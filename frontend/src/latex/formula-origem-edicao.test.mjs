import test from 'node:test';
import assert from 'node:assert/strict';
import { trocaPorOrigem, aplicarTroca, edicaoSegura } from './formula-origem-edicao.mts';
import { resolverOrigemFormula } from './origem-formula.mts';

const tex = 'a $x = \\cos(t)$ e $x = \\cos(t)$ fim $y$\n';
const fontes = new Map([['cap/a.tex', tex]]);

test('editar a segunda fórmula idêntica deixa a primeira intacta', () => {
  const t = trocaPorOrigem(fontes, { arquivo: 'a.tex', linha: 1, ordem: 1 }, 'x = \\sin(t)');
  assert.equal(aplicarTroca(tex, t), 'a $x = \\cos(t)$ e $x = \\sin(t)$ fim $y$\n');
});
test('intervalos posteriores se deslocam pelo saldo', () => {
  const t = trocaPorOrigem(fontes, { arquivo: 'a.tex', linha: 1, ordem: 1 }, 'z');
  const novo = aplicarTroca(tex, t);
  const antes = resolverOrigemFormula(tex, 1, 2), depois = resolverOrigemFormula(novo, 1, 2);
  const saldo = 'z'.length - (t.ate - t.de);
  assert.deepEqual(depois, { de: antes.de + saldo, ate: antes.ate + saldo });
  assert.equal(novo.slice(depois.de, depois.ate), 'y');
});
test('sem origem resolvível devolve null (não escreve)', () => {
  assert.equal(trocaPorOrigem(fontes, { arquivo: 'a.tex', linha: 1, ordem: 9 }, 'q'), null);
  assert.equal(trocaPorOrigem(fontes, { arquivo: 'outro.tex', linha: 1, ordem: 0 }, 'q'), null);
  assert.equal(trocaPorOrigem(new Map([['a.tex', '$$x$$\n']]), { arquivo: 'a.tex', linha: 1, ordem: 0 }, 'q'), null);
});

test('texto ASCII passa; glifo convertível vira comando; glifo desconhecido recusa', () => {
  const o = { arquivo: 'a.tex', linha: 1, ordem: 1 };
  assert.equal(trocaPorOrigem(fontes, o, 'x = 2').texto, 'x = 2');
  assert.equal(trocaPorOrigem(fontes, o, 'a·b ≤ π').texto, 'a\\cdot b \\leq \\pi');
  assert.equal(trocaPorOrigem(fontes, o, 'x ⊕ y'), null);
});

test('fórmula fragmentada ou com nome de função: recusa, arquivo intacto', () => {
  const o = { arquivo: 'a.tex', linha: 1, ordem: 1 };
  assert.equal(edicaoSegura(o, [o, o, o, o], '= tan('), false);
  assert.equal(edicaoSegura(o, [o], 'x = tan(t)'), false);
  assert.equal(edicaoSegura(o, [o], 'x = 2'), true);
});
