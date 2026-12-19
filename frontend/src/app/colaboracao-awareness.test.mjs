// filepath: web/src/app/colaboracao-awareness.test.mjs
//
// Cursores colaborativos com Y.Doc real e awareness falso: posições relativas
// preservam a intenção do cursor quando updates remotos chegam antes da
// decodificação. Sem WebRTC.
import test from 'node:test';
import assert from 'node:assert/strict';

import { Y } from '../../vendor/cola/cola.mjs';
import { criarDoc, inicializarMeta, inserirBloco, textoDe } from '../cola/doc.ts';
import { criarAwarenessColaborativa } from './colaboracao-awareness.ts';

const REMOTO = Symbol('remoto');

function transportar(de, para) {
  Y.applyUpdate(para, Y.encodeStateAsUpdate(de, Y.encodeStateVector(para)), REMOTO);
}

function criarAwarenessFalsa(clientID) {
  const states = new Map();
  return {
    clientID,
    states,
    getStates: () => states,
    setLocalStateField(campo, valor) {
      states.set(clientID, { ...(states.get(clientID) || {}), [campo]: valor });
    },
  };
}

function montarContexto(doc, awareness) {
  const visto = { cursores: null };
  const contexto = {
    salaColaborativa: { editavel: true, sessao: { doc, provider: { awareness } } },
    diagnosticoCursorPublicacao: null,
    editor: { mostrarCursoresRemotos(cursores) { visto.cursores = cursores; } },
  };
  return { contexto, visto };
}

function criarCena() {
  const docA = criarDoc();
  inicializarMeta(docA, { projetoId: 'awareness-test' });
  inserirBloco(docA, { id: 'b1', tipo: 'paragrafo', dados: { texto: 'Olá mundo' } });
  const docB = criarDoc();
  transportar(docA, docB);
  return { docA, docB };
}

test('publica posições relativas e acompanha uma inserção remota anterior', () => {
  const { docA, docB } = criarCena();
  const awarenessB = criarAwarenessFalsa(2);
  const { contexto: contextoB } = montarContexto(docB, awarenessB);
  const noB = criarAwarenessColaborativa(contextoB);

  noB.publicarCursorColaborativo({ id: 'b1', campo: 'texto', ancora: 4, cabeca: 9 });
  assert.equal(contextoB.diagnosticoCursorPublicacao.motivo, 'publicado');
  assert.equal(contextoB.diagnosticoCursorPublicacao.tamanhoTexto, 9);
  const estadoPublicado = awarenessB.states.get(2);
  assert.equal(estadoPublicado.cursor.id, 'b1');
  assert.equal(estadoPublicado.cursor.campo, 'texto');
  assert.equal(typeof estadoPublicado.cursor.ancora, 'string');
  assert.equal(typeof estadoPublicado.cursor.cabeca, 'string');

  // Enquanto o cursor remoto está publicado, alguém insere no início do texto.
  textoDe(docA, 'b1', 'texto').insert(0, 'Novo ');
  transportar(docA, docB);

  const awarenessA = criarAwarenessFalsa(1);
  awarenessA.states.set(2, {
    usuario: { nome: 'Ana', cor: 'hsl(10 72% 40%)' },
    cursor: estadoPublicado.cursor,
  });
  const { contexto: contextoA, visto } = montarContexto(docA, awarenessA);
  const noA = criarAwarenessColaborativa(contextoA);
  noA.atualizarCursoresRemotos(contextoA.salaColaborativa.sessao);

  assert.equal(visto.cursores.length, 1);
  assert.deepEqual(visto.cursores[0], {
    clientId: 2,
    id: 'b1',
    campo: 'texto',
    ancora: 9,
    cabeca: 14,
    nome: 'Ana',
    cor: 'hsl(10 72% 40%)',
  });
});

test('sala não editável limpa o cursor e registra o motivo', () => {
  const { docB } = criarCena();
  const awareness = criarAwarenessFalsa(2);
  const { contexto } = montarContexto(docB, awareness);
  const no = criarAwarenessColaborativa(contexto);

  no.publicarCursorColaborativo({ id: 'b1', campo: 'texto', ancora: 0, cabeca: 0 });
  assert.equal(awareness.states.get(2).cursor.id, 'b1');

  contexto.salaColaborativa.editavel = false;
  no.publicarCursorColaborativo({ id: 'b1', campo: 'texto', ancora: 0, cabeca: 0 });
  assert.equal(contexto.diagnosticoCursorPublicacao.motivo, 'sala-nao-editavel');
  assert.equal(contexto.diagnosticoCursorPublicacao.editavel, false);
  assert.equal(awareness.states.get(2).cursor, null);
});

test('seleção nula e texto ausente também limpam o cursor', () => {
  const { docB } = criarCena();
  const awareness = criarAwarenessFalsa(2);
  const { contexto } = montarContexto(docB, awareness);
  const no = criarAwarenessColaborativa(contexto);

  no.publicarCursorColaborativo(null);
  assert.equal(contexto.diagnosticoCursorPublicacao.motivo, 'selecao-fora-do-campo');

  contexto.salaColaborativa.editavel = true;
  no.publicarCursorColaborativo({ id: 'nao-existe', campo: 'texto', ancora: 0, cabeca: 0 });
  assert.equal(contexto.diagnosticoCursorPublicacao.motivo, 'texto-colaborativo-ausente');
  assert.equal(awareness.states.get(2).cursor, null);
});

test('ignora o próprio cliente e cursores com posição inválida', () => {
  const { docA } = criarCena();
  const awareness = criarAwarenessFalsa(1);
  awareness.states.set(1, { cursor: { id: 'b1', campo: 'texto', ancora: 'x', cabeca: 'y' } });
  awareness.states.set(2, { cursor: { id: 'b1', campo: 'texto', ancora: '***', cabeca: '***' } });
  const { contexto, visto } = montarContexto(docA, awareness);
  const no = criarAwarenessColaborativa(contexto);

  no.atualizarCursoresRemotos(contexto.salaColaborativa.sessao);
  assert.deepEqual(visto.cursores, []);
});
