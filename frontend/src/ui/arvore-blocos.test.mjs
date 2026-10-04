// filepath: web/src/ui/arvore-blocos.test.mjs
// Testes PUROS da árvore da lista de blocos (capítulo → seção → página → blocos).

import test from 'node:test';
import assert from 'node:assert/strict';

import { montarArvore, idsDaArvore } from './arvore-blocos.mts';

/** `nivelDe` de mentira: os ids dizem o que são. */
const nivelDe = (id) => (id.startsWith('cap') ? 'cap' : id.startsWith('sec') ? 'sec' : null);
const paginas = (pares) => new Map(pares);

test('capítulo abre grupo; seção abre subgrupo; o resto cai na seção', () => {
  const arvore = montarArvore(
    ['cap1', 'a', 'sec1', 'b', 'c'],
    nivelDe,
    paginas([['a', 1], ['b', 2], ['c', 2]]),
  );
  assert.equal(arvore.capitulos.length, 1);
  assert.equal(arvore.capitulos[0].id, 'cap1');
  // `a` vem antes da seção, então é "avulsa" do capítulo.
  assert.deepEqual(arvore.capitulos[0].avulsas, [{ pagina: 1, ids: ['a'] }]);
  assert.equal(arvore.capitulos[0].secoes.length, 1);
  assert.equal(arvore.capitulos[0].secoes[0].id, 'sec1');
  assert.deepEqual(arvore.capitulos[0].secoes[0].paginas, [{ pagina: 2, ids: ['b', 'c'] }]);
  assert.deepEqual(arvore.soltos, []);
  assert.deepEqual(arvore.secoesSoltas, []);
});

test('o que vem antes do primeiro capítulo fica solto, sem cabeçalho', () => {
  const arvore = montarArvore(['a', 'b', 'cap1', 'c'], nivelDe, paginas([['a', 1], ['b', 1], ['c', 2]]));
  assert.deepEqual(arvore.soltos, [{ pagina: 1, ids: ['a', 'b'] }]);
  assert.equal(arvore.capitulos.length, 1);
  assert.deepEqual(arvore.capitulos[0].avulsas, [{ pagina: 2, ids: ['c'] }]);
});

test('seção sem capítulo antes vira seção solta', () => {
  const arvore = montarArvore(['sec1', 'a', 'cap1', 'sec2', 'b'], nivelDe, paginas([['a', 1], ['b', 2]]));
  assert.equal(arvore.secoesSoltas.length, 1);
  assert.equal(arvore.secoesSoltas[0].id, 'sec1');
  assert.deepEqual(arvore.secoesSoltas[0].paginas, [{ pagina: 1, ids: ['a'] }]);
  assert.equal(arvore.capitulos.length, 1);
  assert.equal(arvore.capitulos[0].secoes[0].id, 'sec2');
});

test('a página NÃO atravessa um cabeçalho: o grupo fecha antes dele', () => {
  // `a` e `b` estão na página 3, mas entre eles vem uma seção: dois grupos.
  const arvore = montarArvore(['cap1', 'sec1', 'a', 'sec2', 'b'], nivelDe, paginas([['a', 3], ['b', 3]]));
  const cap = arvore.capitulos[0];
  assert.deepEqual(cap.secoes[0].paginas, [{ pagina: 3, ids: ['a'] }]);
  assert.deepEqual(cap.secoes[1].paginas, [{ pagina: 3, ids: ['b'] }]);
});

test('sem mapa de páginas, sai um grupo com pagina null (lista continua usável)', () => {
  const arvore = montarArvore(['cap1', 'sec1', 'a', 'b'], nivelDe, null);
  assert.deepEqual(arvore.capitulos[0].secoes[0].paginas, [{ pagina: null, ids: ['a', 'b'] }]);
});

test('idsDaArvore devolve a ordem do livro, com os cabeçalhos no lugar', () => {
  const ordem = ['x', 'cap1', 'a', 'sec1', 'b', 'cap2', 'sec2', 'c', 'd'];
  const arvore = montarArvore(ordem, nivelDe, paginas([['a', 1], ['b', 2], ['c', 3], ['d', 3]]));
  assert.deepEqual(idsDaArvore(arvore), ordem);
});

test('nenhum bloco se perde, seja qual for a mistura', () => {
  const ordem = ['a', 'sec0', 'b', 'cap1', 'c', 'sec1', 'd', 'cap2', 'e'];
  const arvore = montarArvore(ordem, nivelDe, null);
  assert.deepEqual([...idsDaArvore(arvore)].sort(), [...ordem].sort());
  assert.equal(idsDaArvore(arvore).length, ordem.length);
});
