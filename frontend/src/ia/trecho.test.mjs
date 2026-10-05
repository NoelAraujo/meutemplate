import test from 'node:test';
import assert from 'node:assert/strict';
import { selecionarTrecho } from './trecho.mts';

const blocos = [
  { id: 'cap1', tipo: 'capitulo' },
  { id: 'p1', tipo: 'paragrafo' },
  { id: 'sec1', tipo: 'secao' },
  { id: 'p2', tipo: 'paragrafo' },
  { id: 'subsec', tipo: 'subsecao' },
  { id: 'p3', tipo: 'paragrafo' },
  { id: 'sec2', tipo: 'secao' },
  { id: 'p4', tipo: 'paragrafo' },
  { id: 'cap2', tipo: 'capitulo' },
  { id: 'p5', tipo: 'paragrafo' },
];

test('seleciona documento, capítulo e seção incluindo conteúdo na ordem', () => {
  assert.deepEqual(selecionarTrecho(blocos, { tipo: 'documento' }), blocos.map(({ id }) => id));
  assert.deepEqual(selecionarTrecho(blocos, { tipo: 'capitulo', id: 'cap1' }),
    ['cap1', 'p1', 'sec1', 'p2', 'subsec', 'p3', 'sec2', 'p4']);
  assert.deepEqual(selecionarTrecho(blocos, { tipo: 'secao', id: 'sec1' }),
    ['sec1', 'p2', 'subsec', 'p3']);
});

test('seleção manual aceita somente blocos contíguos e devolve a ordem do documento', () => {
  assert.deepEqual(selecionarTrecho(blocos, { tipo: 'blocos', ids: ['p3', 'subsec'] }), ['subsec', 'p3']);
  assert.throws(() => selecionarTrecho(blocos, { tipo: 'blocos', ids: ['p1', 'p2'] }), /contíguos/);
  assert.throws(() => selecionarTrecho(blocos, { tipo: 'blocos', ids: ['apagado'] }), /não existem mais/);
});

test('rejeita seleção vazia, cabeçalho de tipo errado e documentos com ids repetidos', () => {
  assert.throws(() => selecionarTrecho(blocos, { tipo: 'blocos', ids: [] }), /ao menos um/);
  assert.throws(() => selecionarTrecho(blocos, { tipo: 'capitulo', id: 'sec1' }), /não é um capítulo/);
  assert.throws(() => selecionarTrecho([...blocos, blocos[0]], { tipo: 'documento' }), /duplicados/);
});
