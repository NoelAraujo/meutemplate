// filepath: web/src/cola/sala.test.mjs
// Testes do ciclo de vida da sala — as partes puras, que rodam no Node.
//
// O que importa provar aqui não é o transporte (isso é o
// testes/cola-navegador.py, com dois navegadores) e sim as DECISÕES que as
// medições obrigaram a tomar:
//
//   - o id de sala é sorteado de verdade, e nunca derivado do projetoId;
//   - o mapa local `projetoId -> { sala, senha }` sobrevive e não explode com
//     JSON corrompido;
//   - **"não sei" não é "vazio"** — o caso que evita abrir folha em branco para
//     quem entra na sala com o autor offline;
//   - `urlSinalizacao` faltando é erro, porque o default do `y-webrtc` é um
//     servidor público de terceiros.
//
//   node src/cola/sala.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import {
    CHAVE_MAPA,
    ESTADO,
    entrarNaSala,
    estadoDeSala,
    mapaDeSalas,
    nomeDoBanco,
    nomeDoTopico,
    sortearSala,
} from './sala.ts';
import { VERSAO_FORMATO } from './doc.ts';

/** Armazenamento de mentira, com a mesma cara do localStorage. */
const armazenamentoFalso = (inicial: string | null = null) => {
    const dados = new Map();
    if (inicial !== null) dados.set(CHAVE_MAPA, inicial);
    return {
        getItem: (chave: string) => (dados.has(chave) ? dados.get(chave) : null),
        setItem: (chave: string, valor: unknown) => dados.set(chave, String(valor)),
    };
};

test('o id de sala é sorteado, longo e sem relação com o projeto', () => {
    const projetoId = 'meu-projeto';
    const sorteados = new Set();
    for (let i = 0; i < 200; i++) {
        const sala = sortearSala();
        assert.match(sala, /^sala-[0-9a-f]{32}$/, `formato inesperado: ${sala}`);
        assert.ok(!sala.includes(projetoId), 'o id não pode conter o projeto');
        sorteados.add(sala);
    }
    assert.equal(sorteados.size, 200, '200 sorteios têm de dar 200 ids distintos');
});

test('o nome do banco local é por projeto, para não misturar salas', () => {
    assert.equal(nomeDoBanco('a'), 'artbook-cola-a');
    assert.notEqual(nomeDoBanco('a'), nomeDoBanco('b'));
});

test('o tópico de rede separa o formato atual de salas antigas sem mudar o convite', () => {
    assert.equal(nomeDoTopico('sala-abc'), `artbook-formato-${VERSAO_FORMATO}:sala-abc`);
    assert.notEqual(nomeDoTopico('sala-abc'), 'sala-abc');
});

test('o mapa local grava, lê e esquece', () => {
    const guarda = armazenamentoFalso();
    const mapa = mapaDeSalas(guarda);

    assert.equal(mapa.ler('p1'), null, 'projeto novo não tem sala lembrada');
    assert.deepEqual(mapa.gravar('p1', { sala: 'sala-abc', senha: 'segredo' }),
        { sala: 'sala-abc', senha: 'segredo' });
    assert.deepEqual(mapa.ler('p1'), { sala: 'sala-abc', senha: 'segredo' });

    // Sem senha, grava null (e não undefined, que sumiria no JSON).
    mapa.gravar('p2', { sala: 'sala-sem-senha' });
    assert.deepEqual(mapa.ler('p2'), { sala: 'sala-sem-senha', senha: null });

    mapa.esquecer('p1');
    assert.equal(mapa.ler('p1'), null);
    assert.deepEqual(mapa.ler('p2'), { sala: 'sala-sem-senha', senha: null },
        'esquecer um projeto não pode mexer no outro');
});

test('mapa local corrompido não derruba a leitura', () => {
    // Um JSON quebrado no localStorage (edição manual, cota estourada) não pode
    // impedir de entrar na sala.
    const mapa = mapaDeSalas(armazenamentoFalso('{isso nao e json'));
    assert.equal(mapa.ler('p1'), null);
    mapa.gravar('p1', { sala: 'sala-nova' });
    assert.deepEqual(mapa.ler('p1'), { sala: 'sala-nova', senha: null });
});

test('"não sei" NÃO é "vazio": cópia local pronta sem par não libera edição', () => {
    // O defeito mais grave medido na fase de provas: uma sala nova e uma sala
    // COM conteúdo cujo autor está offline produzem estado idêntico em 15 de 16
    // campos, incluindo texto vazio. Se o app tratasse isso como "projeto
    // vazio", abriria folha em branco e a pessoa digitaria por cima.
    const semPar = estadoDeSala({ persistSynced: true, roomSynced: false, conexoes: 0 });
    assert.equal(semPar.estado, ESTADO.NAO_SEI);
    assert.equal(semPar.podeEditar, false, 'não pode liberar edição sem saber');
    assert.match(semPar.motivo, /aguardando alguém que já tenha o projeto/);

    const comParChegando = estadoDeSala({ persistSynced: true, roomSynced: false, conexoes: 1 });
    assert.equal(comParChegando.estado, ESTADO.NAO_SEI);
    assert.equal(comParChegando.podeEditar, false);
    assert.match(comParChegando.motivo, /aguardando o par enviar/);
});

test('só o syncStep2 de um par confirma conteúdo', () => {
    const pronto = estadoDeSala({ persistSynced: true, roomSynced: true, conexoes: 1 });
    assert.equal(pronto.estado, ESTADO.PRONTO);
    assert.equal(pronto.podeEditar, true);

    // Sincronizado mas sozinho (o par saiu depois de sincronizar): ainda é
    // conteúdo conhecido, então pode editar.
    const sozinho = estadoDeSala({ persistSynced: true, roomSynced: true, conexoes: 0 });
    assert.equal(sozinho.estado, ESTADO.PRONTO);
    assert.equal(sozinho.podeEditar, true);
});

test('os outros estados: carregando, offline e erro', () => {
    const carregando = estadoDeSala({ persistSynced: false, roomSynced: false, conexoes: 0 });
    assert.equal(carregando.estado, ESTADO.CARREGANDO);
    assert.equal(carregando.podeEditar, false);

    // Desconectado de propósito: a cópia local é a que vale, e editar é seguro.
    const offline = estadoDeSala({
        persistSynced: true, roomSynced: false, conexoes: 0, conectado: false,
    });
    assert.equal(offline.estado, ESTADO.OFFLINE);
    assert.equal(offline.podeEditar, true);

    const comErro = estadoDeSala({
        persistSynced: true, roomSynced: false, conectado: true, erro: new Error('senha errada'),
    });
    assert.equal(comErro.estado, ESTADO.ERRO);
    assert.equal(comErro.podeEditar, false);
    assert.match(comErro.motivo, /senha errada/);
});

test('sem urlSinalizacao a entrada é recusada', async () => {
    // Sem esta guarda o provider cairia no `wss://y-webrtc-eu.fly.dev`, um
    // servidor público operado por outros — levando junto o nome da sala, os
    // IPs internos e as credenciais ICE.
    await assert.rejects(
        () => entrarNaSala({ projetoId: 'p1' }),
        /urlSinalizacao é obrigatória/,
    );
    await assert.rejects(
        () => entrarNaSala({ projetoId: 'p1', urlSinalizacao: '' }),
        /urlSinalizacao é obrigatória/,
    );
    await assert.rejects(
        () => entrarNaSala({ urlSinalizacao: 'ws://127.0.0.1:8766' }),
        /preciso do projetoId/,
    );
});
