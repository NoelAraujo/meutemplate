// filepath: web/src/app/colaboracao-ime.test.mjs
//
// Composição IME com Y.Doc real e transporte simulado: as âncoras relativas
// sobrevivem a uma edição remota recebida durante a digitação.
import test from 'node:test';
import assert from 'node:assert/strict';

import { Y } from '../../vendor/cola/cola.mjs';
import { criarDoc, inicializarMeta, inserirBloco, textoDe } from '../cola/doc.ts';
import { criarImeColaborativo, ehComposicaoColaborativa } from './colaboracao-ime.ts';

const REMOTO = Symbol('remoto');

function transportar(de, para) {
  Y.applyUpdate(para, Y.encodeStateAsUpdate(de, Y.encodeStateVector(para)), REMOTO);
}

function criarCena(texto = 'Olá') {
  const docA = criarDoc();
  inicializarMeta(docA, { projetoId: 'ime-test' });
  inserirBloco(docA, { id: 'p1', tipo: 'paragrafo', dados: { texto } });
  const docB = criarDoc();
  transportar(docA, docB);
  return { docA, docB };
}

function contextoDe(doc) {
  return {
    salaColaborativa: { editavel: true, sessao: { doc } },
    atualizacoesTextoColaborativo: 0,
  };
}

test('aplica a composição local sem perder a inserção remota concorrente', async () => {
  const { docA, docB } = criarCena('Olá');
  const contextoA = contextoDe(docA);
  let hidratacoes = 0;
  const ime = criarImeColaborativo(contextoA, {
    hidratarEstadoColaborativo: async () => { hidratacoes += 1; return true; },
  });

  // Cursor no fim do texto (seleção colapsada).
  const composicao = ime.iniciarComposicaoColaborativa('p1', 'texto', 'Olá', 3, 3);
  assert.ok(composicao);
  assert.equal(composicao.base, 'Olá');
  assert.equal(composicao.remocaoOriginal, 0);
  assert.equal(ehComposicaoColaborativa(composicao), true);

  // Enquanto o autor compõe, o par insere no mesmo limite.
  textoDe(docB, 'p1', 'texto').insert(3, '!');
  transportar(docB, docA);
  assert.equal(textoDe(docA, 'p1', 'texto').toString(), 'Olá!');

  const aplicada = ime.finalizarComposicaoColaborativa(composicao, 'p1', 'texto', 'Olá mundo');
  assert.equal(aplicada, true);
  assert.equal(textoDe(docA, 'p1', 'texto').toString(), 'Olá mundo!');
  assert.equal(contextoA.atualizacoesTextoColaborativo, 1);
  assert.equal(hidratacoes, 1);

  transportar(docA, docB);
  assert.equal(textoDe(docB, 'p1', 'texto').toString(), 'Olá mundo!');
});

test('composição sem mudança é aceita sem tocar no documento', () => {
  const { docA } = criarCena('abc');
  const contextoA = contextoDe(docA);
  let hidratacoes = 0;
  const ime = criarImeColaborativo(contextoA, {
    hidratarEstadoColaborativo: async () => { hidratacoes += 1; return true; },
  });
  const composicao = ime.iniciarComposicaoColaborativa('p1', 'texto', 'abc', 0, 0);
  assert.equal(ime.finalizarComposicaoColaborativa(composicao, 'p1', 'texto', 'abc'), true);
  assert.equal(textoDe(docA, 'p1', 'texto').toString(), 'abc');
  assert.equal(contextoA.atualizacoesTextoColaborativo, 0);
  assert.equal(hidratacoes, 0);
});

test('recusa composição quando a sala não é editável ou o token não confere', () => {
  const { docA } = criarCena('Olá');
  const contextoA = contextoDe(docA);
  let hidratacoes = 0;
  const ime = criarImeColaborativo(contextoA, {
    hidratarEstadoColaborativo: async () => { hidratacoes += 1; return true; },
  });
  const composicao = ime.iniciarComposicaoColaborativa('p1', 'texto', 'Olá', 3, 3);
  assert.ok(composicao);

  assert.equal(ime.finalizarComposicaoColaborativa({}, 'p1', 'texto', 'Olá!'), false);
  assert.equal(ime.finalizarComposicaoColaborativa(composicao, 'outro', 'texto', 'Olá!'), false);

  contextoA.salaColaborativa.editavel = false;
  assert.equal(ime.iniciarComposicaoColaborativa('p1', 'texto', 'Olá', 0, 0), null);
  assert.equal(ime.finalizarComposicaoColaborativa(composicao, 'p1', 'texto', 'Olá!'), false);
  assert.equal(textoDe(docA, 'p1', 'texto').toString(), 'Olá');
  assert.equal(hidratacoes, 0);
});

test('início fora do texto devolve null', () => {
  const { docA } = criarCena('abc');
  const contextoA = contextoDe(docA);
  const ime = criarImeColaborativo(contextoA, {
    hidratarEstadoColaborativo: async () => true,
  });
  assert.equal(ime.iniciarComposicaoColaborativa('p1', 'texto', 'abc', 4, 4), null);
  assert.equal(ime.iniciarComposicaoColaborativa('p1', 'texto', 'abc', 0, 4), null);
  assert.equal(ime.iniciarComposicaoColaborativa('inexistente', 'texto', 'abc', 0, 0), null);
});
