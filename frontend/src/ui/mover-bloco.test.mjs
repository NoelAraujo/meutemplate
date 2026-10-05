// Testes PUROS do "soltar" do arrasto na folha (celular).
import test from 'node:test';
import assert from 'node:assert/strict';

import { moverBlocoPara } from './mover-bloco.mts';

const bloco = (id, dados = {}) => ({ id, tipo: 'paragrafo', dados });
const ids = (blocos) => blocos.map((b) => b.id);
const doc = () => ['a', 'b', 'c', 'd', 'e'].map((id) => bloco(id));

test('leva o bloco para antes ou depois do alvo, para frente e para trás', () => {
  assert.deepEqual(ids(moverBlocoPara(doc(), 'a', 'd', false)), ['b', 'c', 'a', 'd', 'e']);
  assert.deepEqual(ids(moverBlocoPara(doc(), 'a', 'd', true)), ['b', 'c', 'd', 'a', 'e']);
  assert.deepEqual(ids(moverBlocoPara(doc(), 'e', 'b', false)), ['a', 'e', 'b', 'c', 'd']);
  assert.deepEqual(ids(moverBlocoPara(doc(), 'e', 'a', false)), ['e', 'a', 'b', 'c', 'd']);
  assert.deepEqual(ids(moverBlocoPara(doc(), 'a', 'e', true)), ['b', 'c', 'd', 'e', 'a']);
});

test('não faz nada quando o bloco já está no lugar ou os ids não existem', () => {
  assert.equal(moverBlocoPara(doc(), 'b', 'b', true), null);
  assert.equal(moverBlocoPara(doc(), 'b', 'c', false), null);   // b já está antes de c
  assert.equal(moverBlocoPara(doc(), 'c', 'b', true), null);    // c já está depois de b
  assert.equal(moverBlocoPara(doc(), 'x', 'b', true), null);
  assert.equal(moverBlocoPara(doc(), 'a', 'x', true), null);
});

test('não altera a lista recebida', () => {
  const original = doc();
  moverBlocoPara(original, 'a', 'e', true);
  assert.deepEqual(ids(original), ['a', 'b', 'c', 'd', 'e']);
});

test('ao cair num apêndice o bloco adota a marcação; ao sair dele, perde', () => {
  const apendice = { id: 'apA', campo: 'apendices', grupo: 'g', letra: 'A', tipoElemento: 'apendice' };
  const blocos = [bloco('a'), bloco('b'), bloco('x', { _posTextual: apendice }), bloco('y', { _posTextual: apendice })];

  const entrou = moverBlocoPara(blocos, 'a', 'x', true);
  assert.deepEqual(ids(entrou), ['b', 'x', 'a', 'y']);
  assert.deepEqual(entrou[2].dados._posTextual, apendice);
  assert.equal(blocos[0].dados._posTextual, undefined, 'o bloco original não é tocado');

  const saiu = moverBlocoPara(blocos, 'y', 'a', false);
  assert.deepEqual(ids(saiu), ['y', 'a', 'b', 'x']);
  assert.equal('_posTextual' in saiu[0].dados, false);
});

test('mudar só de apêndice (mesma posição) ainda conta como movimento', () => {
  const ap = (letra) => ({ id: `ap${letra}`, campo: 'apendices', grupo: 'g', letra, tipoElemento: 'apendice' });
  const blocos = [bloco('a', { _posTextual: ap('A') }), bloco('b', { _posTextual: ap('B') })];
  const novo = moverBlocoPara(blocos, 'a', 'b', false);
  assert.deepEqual(ids(novo), ['a', 'b']);
  assert.equal(novo[0].dados._posTextual.letra, 'B');
});

test('o marcador do apêndice leva a própria marcação', () => {
  const marcador = { id: 'apA', letra: 'A', tipoElemento: 'apendice', marcador: true };
  const blocos = [bloco('m', { _posTextual: marcador }), bloco('a'), bloco('b')];
  const novo = moverBlocoPara(blocos, 'm', 'b', true);
  assert.deepEqual(ids(novo), ['a', 'b', 'm']);
  assert.equal(novo[2], blocos[0]);
});
