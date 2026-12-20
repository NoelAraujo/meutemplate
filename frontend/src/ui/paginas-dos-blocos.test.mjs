// filepath: web/src/ui/paginas-dos-blocos.test.mjs
// Testes PUROS do agrupamento da lista de blocos por página.

import test from 'node:test';
import assert from 'node:assert/strict';

import { agruparPorPagina, idParaPaginas } from './paginas-dos-blocos.mts';

const item = (id) => ({ f: { base: { id } } });

test('idParaPaginas pega o capítulo (cabeçalho) e a prancha (página inteira)', () => {
  const paginas = [
    { numero: 1, capituloId: 'cap', nota: { itens: [] }, texto: { itens: [item('a')] } },
    { numero: 2, prancha: { origemId: 'pr' }, nota: { itens: [] }, texto: { itens: [] } },
    { numero: 3, nota: { itens: [] }, texto: { itens: [item('b'), { f: { id: 'c' } }] } },
  ];
  const m = idParaPaginas(paginas);
  assert.equal(m.get('cap'), 1);
  assert.equal(m.get('pr'), 2);
  assert.equal(m.get('b'), 3);
  assert.equal(m.get('c'), 3); // fatia inteira: o id mora no próprio `f`
});

test('agruparPorPagina junta blocos consecutivos da mesma página, na ordem', () => {
  const mapa = new Map([['a', 1], ['b', 1], ['c', 2], ['d', 4]]);
  assert.deepEqual(agruparPorPagina(['a', 'b', 'c', 'd'], mapa), [
    { pagina: 1, ids: ['a', 'b'] },
    { pagina: 2, ids: ['c'] },
    { pagina: 4, ids: ['d'] },
  ]);
});

test('agruparPorPagina não volta de página (nota que cai antes do texto)', () => {
  // 'n' é da coluna de notas e caiu na página 1, depois de 'b' (página 2).
  const mapa = new Map([['a', 1], ['b', 2], ['n', 1], ['c', 2], ['d', 3]]);
  assert.deepEqual(agruparPorPagina(['a', 'b', 'n', 'c', 'd'], mapa), [
    { pagina: 1, ids: ['a'] },
    { pagina: 2, ids: ['b', 'n', 'c'] },
    { pagina: 3, ids: ['d'] },
  ]);
});

test('agruparPorPagina: sem página, o bloco fica no grupo corrente (ou no primeiro)', () => {
  const mapa = new Map([['b', 1], ['d', 2]]);
  assert.deepEqual(agruparPorPagina(['a', 'b', 'c', 'd'], mapa), [
    { pagina: 1, ids: ['a', 'b', 'c'] },
    { pagina: 2, ids: ['d'] },
  ]);
});

test('agruparPorPagina sem paginação: um grupo só, sem página', () => {
  assert.deepEqual(agruparPorPagina(['a', 'b'], new Map()), [{ pagina: null, ids: ['a', 'b'] }]);
  assert.deepEqual(agruparPorPagina([], new Map()), []);
});

test('idParaPaginas lê a página dos blocos das folhas fixas do LaTeX', () => {
  const paginas = [{ numero: 1, htmlLatex: '' }, { numero: 2, htmlLatex: '<p></p>' }, { numero: 3, texto: { itens: [{ f: { id: 'solto' } }] } }];
  const blocos = [
    { id: 'a', dados: { posLatex: { pagina: 0 } } }, { id: 'b', dados: { posLatex: { pagina: 1 } } },
    { id: 'solto', dados: {} }, { id: 'fora', dados: { posLatex: { pagina: 9 } } },
  ];
  assert.deepEqual([...idParaPaginas(paginas, blocos)], [['solto', 3], ['a', 1], ['b', 2]]);
  // Convertido em blocos, o documento não tem mais folha fixa: a posição antiga não vale.
  assert.equal(idParaPaginas([{ numero: 1 }], blocos).size, 0);
});
