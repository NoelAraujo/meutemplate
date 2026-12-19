// filepath: web/src/app/colaboracao-api.test.mjs
//
// Contrato congelado da API de teste publicada em window.__artbookCollab.
import test from 'node:test';
import assert from 'node:assert/strict';

import { criarApiColaboracaoTeste, publicarApiColaboracaoTeste } from './colaboracao-api.ts';

function criarEstadoFalso() {
  return {
    salaColaborativa: null,
    diagnosticoCursorPublicacao: null,
    atualizacoesTextoColaborativo: 0,
    identidadesTextoColaborativo: new WeakMap(),
    proximaIdentidadeTexto: 1,
    editor: null,
  };
}

function criarDeps() {
  return {
    criarSalaColaborativa: async () => ({ sala: 'sala-teste', link: 'http://exemplo/sala' }),
    entrarPeloConvite: async () => null,
    sairDaSala: async () => {},
    inserirBlocoEstrutural: () => 'id-novo',
    moverBlocoEstrutural: () => true,
  };
}

const CHAVES_DA_API = [
  'criarSala', 'entrarNaSala', 'sairDaSala', 'estado', 'metricas',
  'identidadeTexto', 'textoCompartilhado', 'textoLocal', 'desconectar',
  'reconectar', 'inserirBloco', 'moverBloco', 'ordem', 'ordemLocal',
];

test('a API de teste mantém exatamente o contrato de métodos', () => {
  const api = criarApiColaboracaoTeste(criarEstadoFalso(), criarDeps());
  assert.deepEqual(Object.keys(api).sort(), [...CHAVES_DA_API].sort());
  for (const chave of CHAVES_DA_API) assert.equal(typeof api[chave], 'function', chave);
});

test('estado() sem sala devolve a mesma forma e os defaults de antes', async () => {
  const estado = criarEstadoFalso();
  const deps = criarDeps();
  const api = criarApiColaboracaoTeste(estado, deps);

  assert.deepEqual(api.estado(), {
    ativo: false,
    editavel: false,
    diagnosticoSelecaoLocal: null,
    diagnosticoCursorPublicacao: null,
    sala: null,
    pares: 0,
    awareness: [],
    paresFiguras: 0,
    limiteParticipantes: null,
    hashesFiguras: [],
    atualizacoesTexto: 0,
  });
  assert.equal(api.criarSala, deps.criarSalaColaborativa);
  assert.equal(api.entrarNaSala, deps.entrarPeloConvite);
  assert.equal(api.sairDaSala, deps.sairDaSala);
  assert.equal(api.inserirBloco, deps.inserirBlocoEstrutural);
  assert.equal(api.moverBloco, deps.moverBlocoEstrutural);
  assert.equal(await api.metricas(), null);
  assert.equal(api.identidadeTexto('p1'), null);
  assert.equal(api.textoCompartilhado('p1'), null);
  assert.equal(api.desconectar(), undefined);
  assert.equal(api.reconectar(), undefined);
});

test('publicarApiColaboracaoTeste é o único ponto de escrita do global', () => {
  const api = criarApiColaboracaoTeste(criarEstadoFalso(), criarDeps());
  const janelaOriginal = globalThis.window;
  globalThis.window = {};
  try {
    publicarApiColaboracaoTeste(api);
    assert.equal(globalThis.window.__artbookCollab, api);
  } finally {
    if (janelaOriginal === undefined) delete globalThis.window;
    else globalThis.window = janelaOriginal;
  }
});
