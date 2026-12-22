import test from 'node:test';
import assert from 'node:assert/strict';
import { ehCapitulo, gruposPorCapitulo, hashesPorCapitulo, lerSelos, lerRodadasDoDoc, CHAVE_SELO } from './capitulo.mts';
import { criarRodada } from './rodada.mts';
import { capitulosAprovadosEditados } from './mudancas-rodada.mts';

const blocos = () => [
  { id: 'p0', tipo: 'paragrafo', dados: { texto: 'pré' } },
  { id: 'c1', tipo: 'capitulo', dados: { texto: 'Um' } },
  { id: 'p1', tipo: 'paragrafo', dados: { texto: 'a' } },
  { id: 'c2', tipo: 'capitulo', dados: { texto: 'Dois' } },
];
test('capítulo = bloco "capitulo"; grupos e hashes por capítulo', () => {
  assert.ok(ehCapitulo({ tipo: 'capitulo' })); assert.ok(!ehCapitulo({ tipo: 'secao' }));
  const g = gruposPorCapitulo(blocos());
  assert.deepEqual([...g.keys()], ['c1', 'c2']); assert.equal(g.get('c1').length, 2);
  assert.deepEqual(Object.keys(hashesPorCapitulo(blocos())), ['c1', 'c2']);
});
test('selo gravado no bloco não altera o hash e concorda com capitulosAprovadosEditados', () => {
  const b = blocos(), h = hashesPorCapitulo(b).c1;
  b[1].dados[CHAVE_SELO] = { hash: h, aprovadoPor: 'Ana', aprovadoEm: '2026-01-01T00:00:00Z' };
  assert.equal(hashesPorCapitulo(b).c1, h);
  assert.equal(lerSelos(b).length, 1);
  assert.deepEqual(capitulosAprovadosEditados({ blocks: b }, lerSelos(b), { ehCapitulo }), []);
  b[2].dados.texto = 'b';
  assert.deepEqual(capitulosAprovadosEditados({ blocks: b }, lerSelos(b), { ehCapitulo }), ['c1']);
});
test('rodadas lidas do documento; documento antigo ⇒ vazio', () => {
  const b = blocos(); assert.deepEqual(lerRodadasDoDoc(b), []);
  const r = criarRodada({ numero: 1, autor: { id: 'a', nome: 'A' }, recado: 'oi' });
  b[0].dados['_revisaoRodada_' + r.id] = r;
  assert.equal(lerRodadasDoDoc(b)[0].recado, 'oi');
});
