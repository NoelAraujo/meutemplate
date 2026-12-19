// filepath: web/src/app/colaboracao-estrutura.test.mjs
//
// Estrutura compartilhada com Y.Doc real e transporte simulado: a ordem local
// publicada converge nos dois lados; as letras de apêndices/anexos seguem o
// esquema do perfil.
import test from 'node:test';
import assert from 'node:assert/strict';

import { Y } from '../../vendor/cola/cola.mjs';
import { criarDoc, idsNaOrdem, inicializarMeta, inserirBloco, lerBlocks } from '../cola/doc.ts';
import {
  letraLivrePosTextual,
  proximaLetraPosTextual,
  publicarEstruturaNoDoc,
} from './colaboracao-estrutura.ts';

const REMOTO = Symbol('remoto');
const bloco = (id, texto = id) => ({ id, tipo: 'paragrafo', dados: { texto } });

function transportar(de, para) {
  Y.applyUpdate(para, Y.encodeStateAsUpdate(de, Y.encodeStateVector(para)), REMOTO);
}

function criarCena() {
  const docA = criarDoc();
  inicializarMeta(docA, { projetoId: 'estrutura-test' });
  inserirBloco(docA, bloco('a', 'A'));
  inserirBloco(docA, bloco('b', 'B'));
  const docB = criarDoc();
  transportar(docA, docB);
  return { docA, docB };
}

test('publicar a ordem local converge para o par via updates do Y.Doc', () => {
  const { docA, docB } = criarCena();
  const sala = { editavel: true, sessao: { doc: docA } };
  const ordemNova = [bloco('b', 'B'), bloco('novo', 'N'), bloco('a', 'A')];

  assert.equal(publicarEstruturaNoDoc(sala, ordemNova), true);
  transportar(docA, docB);

  assert.deepEqual(idsNaOrdem(docA), ['b', 'novo', 'a']);
  assert.deepEqual(idsNaOrdem(docB), ['b', 'novo', 'a']);
  assert.deepEqual(lerBlocks(docB).map((item) => item.dados.texto), ['B', 'N', 'A']);
});

test('publicar de novo é idempotente e não duplica blocos', () => {
  const { docA, docB } = criarCena();
  const sala = { editavel: true, sessao: { doc: docA } };
  const ordem = [bloco('a', 'A'), bloco('b', 'B')];

  assert.equal(publicarEstruturaNoDoc(sala, ordem), true);
  assert.equal(publicarEstruturaNoDoc(sala, ordem), true);
  transportar(docA, docB);
  assert.deepEqual(idsNaOrdem(docA), ['a', 'b']);
  assert.deepEqual(idsNaOrdem(docB), ['a', 'b']);
});

test('sala não editável não publica nem altera o documento', () => {
  const { docA, docB } = criarCena();
  assert.equal(publicarEstruturaNoDoc({ editavel: false, sessao: { doc: docA } }, [bloco('b'), bloco('a')]), false);
  assert.equal(publicarEstruturaNoDoc(null, [bloco('b'), bloco('a')]), false);
  transportar(docA, docB);
  assert.deepEqual(idsNaOrdem(docA), ['a', 'b']);
  assert.deepEqual(idsNaOrdem(docB), ['a', 'b']);
});

test('próxima letra e letra livre seguem A..Z, AA..', () => {
  assert.equal(proximaLetraPosTextual('A'), 'B');
  assert.equal(proximaLetraPosTextual('Z'), 'AA');
  assert.equal(proximaLetraPosTextual('AZ'), 'BA');
  assert.equal(letraLivrePosTextual([], 'A'), 'B');
  assert.equal(letraLivrePosTextual(['B', 'C'], 'A'), 'D');
  assert.equal(letraLivrePosTextual(['B', 'C', 'D'], 'a'), 'E');
});
