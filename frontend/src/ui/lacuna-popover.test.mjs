import test from 'node:test';
import assert from 'node:assert/strict';

const { lerMarca, montarMarca, respostaValida, lerUltimaEscolha, guardarUltimaEscolha } = await import('./lacuna-popover.mts');

test('lê traço simples, largura e letras', () => {
  assert.deepEqual(lerMarca('chuva'), { resposta: 'chuva', modo: 'traco', largura: null });
  assert.deepEqual(lerMarca('chuva|40'), { resposta: 'chuva', modo: 'traco', largura: 40 });
  assert.deepEqual(lerMarca('chuva|letras'), { resposta: 'chuva', modo: 'letras', largura: null });
});

test('montar: a largura só existe no traço', () => {
  assert.equal(montarMarca({ resposta: 'chuva', modo: 'traco', largura: null }), 'chuva');
  assert.equal(montarMarca({ resposta: 'chuva', modo: 'traco', largura: 40 }), 'chuva|40');
  assert.equal(montarMarca({ resposta: 'chuva', modo: 'letras', largura: 40 }), 'chuva|letras');
  assert.equal(montarMarca({ resposta: 'chuva', modo: 'traco', largura: 999 }), 'chuva|170');
  assert.equal(montarMarca({ resposta: 'chuva', modo: 'traco', largura: 1 }), 'chuva|5');
});

test('ida e volta preserva a marca', () => {
  for (const m of ['a', 'a b|letras', 'a|55']) assert.equal(montarMarca(lerMarca(m)), m);
});

test('resposta inválida', () => {
  assert.equal(respostaValida(''), false);
  assert.equal(respostaValida('a|b'), false);
  assert.equal(respostaValida('{a}'), false);
  assert.equal(respostaValida('água'), true);
});

test('lembra a última escolha, com padrão seguro', () => {
  const mem = new Map();
  const arm = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.deepEqual(lerUltimaEscolha(arm), { modo: 'traco', largura: null });
  guardarUltimaEscolha(arm, { modo: 'letras', largura: null });
  assert.equal(lerUltimaEscolha(arm).modo, 'letras');
  assert.deepEqual(lerUltimaEscolha({ getItem: () => '{lixo' }), { modo: 'traco', largura: null });
});
