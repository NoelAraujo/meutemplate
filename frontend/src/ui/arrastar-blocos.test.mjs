import test from 'node:test';
import assert from 'node:assert/strict';

const { moverBloco, moverUmPasso } = await import('./arrastar-blocos.mts');

const f = (id, modelo = 'colunas') => ({ id, tipo: 'folha', dados: { modelo } });
const p = (id, area) => ({ id, tipo: 'paragrafo', dados: area ? { _area: area } : {} });
const ids = (l) => l.map((b) => b.id).join(',');

test('mover entre blocos comuns', () => {
  const l = [p('1'), p('2'), p('3')];
  assert.equal(ids(moverBloco(l, '3', { onde: 'antes', alvoId: '1' })), '3,1,2');
  assert.equal(ids(moverBloco(l, '1', { onde: 'depois', alvoId: '3' })), '2,3,1');
  assert.equal(moverBloco(l, '2', { onde: 'antes', alvoId: '3' }), null);   // já está aí
  assert.equal(moverBloco(l, 'x', { onde: 'antes', alvoId: '1' }), null);
});

test('não altera a lista original', () => {
  const l = [p('1'), p('2')];
  const copia = JSON.stringify(l);
  moverBloco(l, '2', { onde: 'antes', alvoId: '1' });
  assert.equal(JSON.stringify(l), copia);
});

test('soltar numa área de outra coluna grava _area', () => {
  const l = [f('F'), p('1', 'a'), p('2', 'a'), p('3', 'b')];
  const r = moverBloco(l, '1', { onde: 'fimDaArea', folhaId: 'F', area: 'b' });
  assert.equal(r.find((b) => b.id === '1').dados._area, 'b');
  assert.equal(ids(r), 'F,2,3,1');
});

test('soltar ao lado de um bloco de outra área herda a área dele', () => {
  const l = [f('F'), p('1', 'a'), p('3', 'b')];
  const r = moverBloco(l, '1', { onde: 'depois', alvoId: '3' });
  assert.equal(r.find((b) => b.id === '1').dados._area, 'b');
});

test('sair da folha remove _area', () => {
  const l = [f('F'), p('1', 'b'), { id: 'c', tipo: 'capitulo', dados: {} }, p('9')];
  const r = moverBloco(l, '1', { onde: 'depois', alvoId: '9' });
  assert.equal('_area' in r.find((b) => b.id === '1').dados, false);
});

test('entrar numa folha vinda de fora ganha a área', () => {
  const l = [p('0'), f('F'), p('1', 'b')];
  const r = moverBloco(l, '0', { onde: 'depois', alvoId: '1' });
  assert.equal(r.find((b) => b.id === '0').dados._area, 'b');
});

test('mover uma folha leva o conteúdo junto', () => {
  const l = [f('A'), p('1', 'a'), f('B'), p('2', 'a'), p('3')];
  const r = moverBloco(l, 'B', { onde: 'antes', alvoId: 'A' });
  assert.equal(ids(r), 'B,2,3,A,1');
});

test('Alt+setas dentro de uma folha: na área e cruzando para a vizinha', () => {
  const l = [f('F'), p('1', 'a'), p('2', 'a'), p('3', 'b')];
  assert.equal(ids(moverUmPasso(l, '2', -1)), 'F,2,1,3');
  const baixo = moverUmPasso(l, '2', 1);   // último da área a → vai para o fim da b
  assert.equal(baixo.find((b) => b.id === '2').dados._area, 'b');
  assert.equal(moverUmPasso([p('1')], '1', -1), null);
});

test('Alt+setas em blocos comuns troca com o vizinho', () => {
  const l = [p('1'), p('2'), p('3')];
  assert.equal(ids(moverUmPasso(l, '2', 1)), '1,3,2');
  assert.equal(ids(moverUmPasso(l, '2', -1)), '2,1,3');
});
