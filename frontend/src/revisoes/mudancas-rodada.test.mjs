import test from 'node:test';
import assert from 'node:assert/strict';
import { compararRodadas, resumirMudancas, trechosNovos, capitulosAprovadosEditados } from './mudancas-rodada.mts';
import { hashConteudo, aprovarCapitulo } from './aprovacao.mts';
const cap = (id) => ({ id, tipo: 'capitulo', dados: { texto: id } });
const p = (id, texto, extra = {}) => ({ id, tipo: 'paragrafo', dados: { texto, ...extra } });

test('trechosNovos marca só palavras novas com offsets do texto atual', () => {
  const depois = 'O gato preto dorme muito bem';
  const r = trechosNovos('O gato dorme bem', depois);
  assert.deepEqual(r.map(([a, b]) => depois.slice(a, b)), ['preto', 'muito']);
  assert.deepEqual(trechosNovos('igual', 'igual'), []);
  assert.deepEqual(trechosNovos('a b', 'a b c'), [[4, 5]]);
});
test('classifica novo/removido/alterado/igual e ignora _revisao*', () => {
  const ant = { blocks: [cap('c1'), p('a', 'um dois'), p('b', 'x'), p('r', 'sai')] };
  const atu = { blocks: [cap('c1'), p('a', 'um dois três'), p('b', 'x', { _revisao_1: 'nota' }), p('n', 'novo bloco')] };
  const m = Object.fromEntries(compararRodadas(ant, atu).map(x => [x.id, x]));
  assert.equal(m.c1.tipo, 'igual');
  assert.equal(m.b.tipo, 'igual');
  assert.equal(m.a.tipo, 'alterado');
  assert.deepEqual(m.a.trechos, [{ campo: 'texto', inicio: 8, fim: 12 }]);
  assert.equal(m.n.tipo, 'novo'); assert.equal(m.n.trechos[0].fim, 10);
  assert.equal(m.r.tipo, 'removido');
  assert.equal(m.a.capituloId, 'c1');
});
test('resumirMudancas conta por capítulo', () => {
  const ant = { blocks: [cap('c1'), p('a', 'x'), cap('c2'), p('b', 'y')] };
  const atu = { blocks: [cap('c1'), p('a', 'x2'), p('a2', 'n'), cap('c2'), p('b', 'y')] };
  assert.deepEqual(resumirMudancas(compararRodadas(ant, atu)), [{ capituloId: 'c1', novos: 1, removidos: 0, alterados: 1, total: 2 }]);
});
test('capítulos aprovados e editados', () => {
  const ant = { blocks: [cap('c1'), p('a', 'x'), cap('c2'), p('b', 'y')] };
  const selos = ['c1', 'c2'].map(id => aprovarCapitulo(id, hashConteudo(ant.blocks.filter((_, i) => (id === 'c1' ? i < 2 : i >= 2))), 'prof'));
  const atu = { blocks: [cap('c1'), p('a', 'x mudou'), cap('c2'), p('b', 'y', { _revisao_x: 1 })] };
  assert.deepEqual(capitulosAprovadosEditados(atu, selos), ['c1']);
});
