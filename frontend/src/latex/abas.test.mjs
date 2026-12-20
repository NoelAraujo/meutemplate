import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrirAba, guardarAbas, lerAbas, lerLugares, reordenarAba, rotulosDasAbas, vizinha } from './abas.mts';

test('arquivo abre ao lado da aba atual e não se repete', () => {
  assert.deepEqual(abrirAba(['a', 'b'], 'c', 'a'), ['a', 'c', 'b']);
  assert.deepEqual(abrirAba(['a', 'b'], 'b', 'a'), ['a', 'b']);
  assert.deepEqual(abrirAba([], 'a'), ['a']);
});
test('ao fechar, assume a da direita ou, na ponta, a da esquerda', () => {
  assert.equal(vizinha(['a', 'b', 'c'], 'b'), 'c');
  assert.equal(vizinha(['a', 'b', 'c'], 'c'), 'b');
  assert.equal(vizinha(['a'], 'a'), undefined);
});
test('reordenar põe a aba no lugar da outra nos dois sentidos', () => {
  assert.deepEqual(reordenarAba(['a', 'b', 'c'], 'a', 'c'), ['b', 'c', 'a']);
  assert.deepEqual(reordenarAba(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b']);
  assert.deepEqual(reordenarAba(['a', 'b'], 'x', 'a'), ['a', 'b']);
});
test('só nomes repetidos mostram a pasta', () => {
  assert.deepEqual(rotulosDasAbas(['x/intro.tex', 'y/intro.tex', 'y/fim.tex']).map(({ nome, pasta }) => [nome, pasta]),
    [['intro.tex', 'x'], ['intro.tex', 'y'], ['fim.tex', '']]);
});
test('o lugar em cada arquivo volta com as abas, e valor estragado é ignorado', () => {
  const lugares = { a: { cursor: 5, topo: 3, desvio: 0 }, b: { cursor: 'x', topo: 1, desvio: 0 }, c: null };
  const json = guardarAbas(null, { de: '1', abas: ['a'], atual: 'a', lugares });
  assert.deepEqual(lerLugares(lerAbas(json, '1')), { a: { cursor: 5, topo: 3, desvio: 0 } });
  assert.deepEqual(lerLugares(lerAbas('[{"de":"1","abas":[],"lugares":7}]', '1')), {});
  assert.deepEqual(lerLugares(undefined), {});
});
test('cada projeto lembra as suas abas, e registro estragado não derruba', () => {
  let json = guardarAbas('{{', { de: '1', abas: ['a', 'b'], atual: 'b' });
  json = guardarAbas(json, { de: '2', abas: ['z'], atual: 'z' });
  assert.deepEqual(lerAbas(json, '1'), { de: '1', abas: ['a', 'b'], atual: 'b' });
  assert.equal(lerAbas(json, '3'), undefined);
  assert.equal(lerAbas('[null, {"de":"3"}]', '3'), undefined);
  for (let i = 3; i < 20; i++) json = guardarAbas(json, { de: String(i), abas: [], atual: '' });
  assert.equal(JSON.parse(json).length, 12);
});
