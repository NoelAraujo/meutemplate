import test from 'node:test';
import assert from 'node:assert/strict';

const { posicaoNoFimDaArea, itensPermitidos } = await import('./area-folha.mts');

const folha = (modelo = 'colunas') => ({ id: 'f', tipo: 'folha', dados: { modelo } });
const p = (id, area) => ({ id, tipo: 'paragrafo', dados: area ? { _area: area } : {} });

test('área com blocos: logo depois do último dela', () => {
  const b = [folha(), p('1', 'a'), p('2', 'b'), p('3', 'a'), p('4', 'b')];
  assert.equal(posicaoNoFimDaArea(b, 0, 'a'), 4);
  assert.equal(posicaoNoFimDaArea(b, 0, 'b'), 5);
});

test('bloco sem _area conta como a primeira área', () => {
  const b = [folha(), p('1'), p('2', 'b')];
  assert.equal(posicaoNoFimDaArea(b, 0, 'a'), 2);
});

test('área vazia: no fim do conteúdo da folha, antes da próxima folha', () => {
  const b = [folha(), p('1', 'a'), folha(), p('9', 'a')];
  assert.equal(posicaoNoFimDaArea(b, 0, 'b'), 2);
  assert.equal(posicaoNoFimDaArea(b, 2, 'b'), 4);
});

test('folha seguida de capítulo e folha no fim do documento', () => {
  const b = [folha(), p('1', 'a'), { id: 'c', tipo: 'capitulo', dados: {} }, p('x')];
  assert.equal(posicaoNoFimDaArea(b, 0, 'b'), 2);
  assert.equal(posicaoNoFimDaArea([folha()], 0, 'a'), 1);
});

test('o menu só oferece o que o perfil permite', () => {
  const itens = itensPermitidos(new Set(['paragrafo', 'tabela']));
  assert.deepEqual(itens.map((i) => i.rotulo), ['Parágrafo', 'Tabela', 'Lacuna no texto']);
  assert.equal(itensPermitidos(new Set()).length, 0);
});
