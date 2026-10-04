// filepath: testes/cola/sincronizacao-offline.test.mjs
// ============================================================================
// O MECANISMO DE SINCRONIZAÇÃO OFFLINE — prova no Node, com os Y.Docs reais.
//
// É o CP5 do `docs/arquitetura/PLANO-CRDT-HISTORICO-VERSOES.md`: dois alunos
// editam o mesmo projeto, perdem a conexão, continuam editando e, ao se
// reencontrarem, os dois lados convergem para o MESMO documento — sem perder o
// que foi feito offline e sem que um snapshot velho sobrescreva o outro.
//
// O que este arquivo prova (e não apenas exercita):
//   A. edições offline em PARTES DIFERENTES se somam no reencontro (nada some);
//   B. edições offline no MESMO trecho convergem de forma determinística, com
//      as duas contribuições presentes (o merge que exige revisão humana);
//   C. o merge estrutural offline (inserir + mover + remover) também converge;
//   D. a edição offline sobrevive a um "recarregar a página" (é o que o
//      y-indexeddb garante) e a reconexão manda só o delta que falta;
//   E. reenvio duplicado na reconexão é idempotente (não duplica nada);
//   F. o snapshot antigo NÃO sobrescreve o que o par já tem;
//   G. a decisão da UI acompanha o ciclo: offline libera edição local; só o
//      syncStep2 de um par confirma conteúdo.
//
// O transporte real (y-webrtc) precisa de WebRTC e não roda no Node. O que se
// modela aqui é o CONTRATO dele, o mesmo que o `sala.ts` usa: propagar updates
// locais, enfileirar enquanto offline e, na volta, trocar o delta pelo state
// vector. Se o contrato converge no Node, o transporte é o que varia — não a
// garantia de merge.
//
//   node testes/cola/sincronizacao-offline.test.mjs
// ============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import { Y } from '../../frontend/vendor/cola/cola.mjs';
import {
    criarDoc,
    idsNaOrdem,
    inicializarMeta,
    inserirBloco,
    lerBlocks,
    moverBloco,
    removerBloco,
    textoDe,
} from '../../frontend/src/cola/doc.ts';
import { ESTADO, estadoDeSala } from '../../frontend/src/cola/sala.ts';

/**
 * Origem das aplicações remotas. O handler de `update` ignora o que veio daqui
 * para não devolver o update ao par — o mesmo papel do `ORIGEM_LOCAL` do
 * `doc.ts`. Sem isto, cada aplicação remota viraria um eco infinito.
 */
const REMOTO = Symbol('remoto');

/** Manda para `para` só o que ele ainda não tem — o `syncStep2` do y-webrtc. */
function mandarDelta(de, para) {
    Y.applyUpdate(para, Y.encodeStateAsUpdate(de, Y.encodeStateVector(para)), REMOTO);
}

/**
 * Duas pontas ligadas por um transporte que pode CAIR.
 * Online: cada update local vai direto para o outro lado.
 * Offline: os updates ficam numa fila e são entregues na reconexão.
 */
function criarRede({ projetoId = 'projeto-tcc' } = {}) {
    const a = criarDoc();
    const b = criarDoc();
    inicializarMeta(a, { projetoId });

    let online = true;
    const filaA = [];
    const filaB = [];

    const enlacar = (doc, fila, outro) => doc.on('update', (update, origem) => {
        if (origem === REMOTO) return;
        if (online) Y.applyUpdate(outro, update, REMOTO);
        else fila.push(update);
    });
    enlacar(a, filaA, b);
    enlacar(b, filaB, a);

    return {
        a,
        b,
        online: () => online,
        /** Primeira entrada na sala: os dois trocam o estado inicial. */
        entrar() { mandarDelta(a, b); mandarDelta(b, a); },
        /** O transporte cai: daqui em diante os updates só entram na fila. */
        cai() { online = false; },
        /** Reconexão: entrega a fila e confirma com o state vector. */
        voltar() {
            online = true;
            for (const update of filaA.splice(0)) Y.applyUpdate(b, update, REMOTO);
            for (const update of filaB.splice(0)) Y.applyUpdate(a, update, REMOTO);
            mandarDelta(a, b);
            mandarDelta(b, a);
        },
        /** Quantos updates ficaram esperando na fila. */
        pendentes: () => filaA.length + filaB.length,
    };
}

/** O invariante que todo cenário exige: o mesmo documento nos dois lados. */
function assertConvergiu(rede, contexto) {
    assert.deepEqual(idsNaOrdem(rede.a), idsNaOrdem(rede.b), `${contexto}: a ordem divergiu`);
    assert.deepEqual(lerBlocks(rede.a), lerBlocks(rede.b), `${contexto}: o conteúdo divergiu`);
}

test('A. offline em partes diferentes: o reencontro soma as duas edições', () => {
    const rede = criarRede();
    rede.entrar();
    inserirBloco(rede.a, { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Introdução.' } });
    inserirBloco(rede.a, { id: 'p2', tipo: 'paragrafo', dados: { texto: 'Método.' } });
    assert.deepEqual(idsNaOrdem(rede.b), ['p1', 'p2'], 'online, o par já vê os dois blocos');

    rede.cai();
    // A continua o parágrafo que era dele; B cria um bloco novo, sem rede.
    textoDe(rede.a, 'p1').insert(11, ' Escrito por A, sem rede.');
    inserirBloco(rede.b, { id: 'p3', tipo: 'codigo', dados: { texto: 'print(1)', linguagem: 'julia' } });
    assert.equal(rede.pendentes(), 2, 'os dois updates esperam na fila enquanto offline');

    rede.voltar();

    assertConvergiu(rede, 'cenário A');
    assert.deepEqual(idsNaOrdem(rede.a), ['p1', 'p2', 'p3'], 'o bloco criado por B não pode ter sumido');
    assert.equal(lerBlocks(rede.a).find((b) => b.id === 'p1').dados.texto,
        'Introdução. Escrito por A, sem rede.');
});

test('B. offline no MESMO trecho: converge com as duas contribuições presentes', () => {
    const rede = criarRede();
    rede.entrar();
    inserirBloco(rede.a, { id: 'p1', tipo: 'paragrafo', dados: { texto: 'O resultado foi ' } });
    const base = lerBlocks(rede.a)[0].dados.texto;

    rede.cai();
    textoDe(rede.a, 'p1').insert(base.length, 'positivo (A).');
    textoDe(rede.b, 'p1').insert(base.length, 'negativo (B).');
    rede.voltar();

    const finalA = textoDe(rede.a, 'p1').toString();
    const finalB = textoDe(rede.b, 'p1').toString();
    assert.equal(finalA, finalB, 'os dois lados terminam com a MESMA string');
    assert.ok(finalA.startsWith(base), `a base tem de continuar inteira: ${finalA}`);
    assert.ok(finalA.includes('positivo (A).') && finalA.includes('negativo (B).'),
        `as duas edições offline têm de estar presentes: ${finalA}`);
});

test('C. merge estrutural offline (inserir + mover + remover) converge', () => {
    const rede = criarRede();
    rede.entrar();
    for (const id of ['c1', 'c2', 'c3']) {
        inserirBloco(rede.a, { id, tipo: 'paragrafo', dados: { texto: id } });
    }

    rede.cai();
    inserirBloco(rede.a, { id: 'a-novo', tipo: 'paragrafo', dados: { texto: 'novo' } }, 1);
    moverBloco(rede.b, 'c3', 0);
    removerBloco(rede.b, 'c2');
    rede.voltar();

    assertConvergiu(rede, 'cenário C');
    assert.deepEqual([...idsNaOrdem(rede.a)].sort(), ['a-novo', 'c1', 'c3'],
        'o bloco inserido entra e o removido sai nos dois lados');
    assert.equal(lerBlocks(rede.a).length, 3, 'nenhum bloco a mais nem a menos');
});

test('D. edição offline sobrevive ao recarregar e a reconexão manda só o delta', () => {
    const original = criarDoc();
    inicializarMeta(original, { projetoId: 'projeto-tcc' });
    inserirBloco(original, { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Rascunho.' } });

    // B entra na sala e recebe o estado.
    const b = criarDoc();
    Y.applyUpdate(b, Y.encodeStateAsUpdate(original));

    // A "recarrega a página": o y-indexeddb guarda os BYTES do Y.Doc e devolve
    // um documento novo com o mesmo estado. É o que acontece ao reabrir.
    const a = criarDoc();
    Y.applyUpdate(a, Y.encodeStateAsUpdate(original));
    assert.equal(lerBlocks(a)[0].dados.texto, 'Rascunho.', 'o reload preservou a cópia local');

    // Os dois ficam offline e editam.
    inserirBloco(b, { id: 'p2', tipo: 'paragrafo', dados: { texto: 'Só B.' } });
    textoDe(a, 'p1').insert(0, 'Do aluno: ');

    // Reconexão: cada lado manda só o que o outro não tem.
    const paraB = Y.encodeStateAsUpdate(a, Y.encodeStateVector(b));
    const paraA = Y.encodeStateAsUpdate(b, Y.encodeStateVector(a));
    Y.applyUpdate(b, paraB);
    Y.applyUpdate(a, paraA);

    assert.deepEqual(idsNaOrdem(a), ['p1', 'p2']);
    assert.deepEqual(lerBlocks(a), lerBlocks(b), 'os dois documentos têm de ficar idênticos');
    assert.equal(textoDe(a, 'p1').toString(), 'Do aluno: Rascunho.',
        'a edição feita offline depois do reload tem de sobreviver');
    assert.equal(lerBlocks(a).find((x) => x.id === 'p2').dados.texto, 'Só B.',
        'o que B fez offline tem de chegar ao recarregado');
});

test('E. reenvio duplicado na reconexão não duplica nada', () => {
    const rede = criarRede();
    rede.entrar();
    for (const id of ['x', 'y', 'z']) {
        inserirBloco(rede.a, { id, tipo: 'paragrafo', dados: { texto: id } });
    }

    rede.cai();
    const offlineA = [];
    const offlineB = [];
    rede.a.on('update', (u, origem) => { if (origem !== REMOTO) offlineA.push(u); });
    rede.b.on('update', (u, origem) => { if (origem !== REMOTO) offlineB.push(u); });
    moverBloco(rede.a, 'y', 0);
    moverBloco(rede.b, 'y', 2);

    rede.voltar();
    // O transporte repetiu os pacotes da reconexão: Yjs precisa ser idempotente.
    for (const u of offlineB) Y.applyUpdate(rede.a, u, REMOTO);
    for (const u of offlineA) Y.applyUpdate(rede.b, u, REMOTO);

    assertConvergiu(rede, 'cenário E');
    assert.equal(new Set(idsNaOrdem(rede.a)).size, 3, 'o replay não pode duplicar IDs');
});

test('F. snapshot antigo não sobrescreve o que o par já tem', () => {
    const a = criarDoc();
    const b = criarDoc();
    inicializarMeta(a, { projetoId: 'projeto-tcc' });
    inserirBloco(a, { id: 'p1', tipo: 'paragrafo', dados: { texto: 'v1' } });

    // A tira um "snapshot" do estado atual (o que um autosave em disco faria).
    const snapshotAntigo = Y.encodeStateAsUpdate(a);

    // B avança a partir desse estado, enquanto A está parado.
    Y.applyUpdate(b, snapshotAntigo);
    textoDe(b, 'p1').insert(0, 'revisado por B: ');
    inserirBloco(b, { id: 'p2', tipo: 'paragrafo', dados: { texto: 'novo' } });

    // A volta com o snapshot velho. Yjs é add-only: o snapshot só ADICIONA o
    // que falta, e o que B já tem permanece. Nada é sobrescrito.
    Y.applyUpdate(b, snapshotAntigo);
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));

    assert.equal(lerBlocks(a).find((x) => x.id === 'p1').dados.texto, 'revisado por B: v1',
        'o snapshot antigo não pode apagar a revisão de B');
    assert.ok(idsNaOrdem(a).includes('p2'), 'o bloco criado por B tem de sobreviver');
    assert.deepEqual(lerBlocks(a), lerBlocks(b));
});

test('G. a decisão da UI acompanha o ciclo offline → reconectado', () => {
    // Offline: a cópia local é a que vale, então editar é seguro.
    const offline = estadoDeSala({ persistSynced: true, roomSynced: false, conexoes: 0, conectado: false });
    assert.equal(offline.estado, ESTADO.OFFLINE);
    assert.equal(offline.podeEditar, true);

    // Voltou a rede, mas nenhum par confirmou conteúdo ainda: é "não sei".
    const voltando = estadoDeSala({ persistSynced: true, roomSynced: false, conexoes: 1, conectado: true });
    assert.equal(voltando.estado, ESTADO.NAO_SEI);
    assert.equal(voltando.podeEditar, false, 'não pode liberar edição antes de saber o que há do outro lado');

    // Depois do syncStep2 de um par, o conteúdo está confirmado.
    const pronto = estadoDeSala({ persistSynced: true, roomSynced: true, conexoes: 1, conectado: true });
    assert.equal(pronto.estado, ESTADO.PRONTO);
    assert.equal(pronto.podeEditar, true);
});
