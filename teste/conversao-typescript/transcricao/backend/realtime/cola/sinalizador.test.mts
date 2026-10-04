// filepath: web/servidor/cola/sinalizador.test.mjs
// Testes do sinalizador da sala colaborativa.
//
// O que se prova aqui é o contrato que o cliente `y-webrtc` espera: repasse por
// tópico, contagem de `clients`, e o remetente recebendo o próprio publish (o
// cliente depende disso, então está travado de propósito). Nada disto toca em
// documento — o sinalizador não guarda estado.
//
//   node servidor/cola/sinalizador.test.mjs

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { WebSocket } from '../../../frontend/vendor/cola/ws.cjs';
import type { ChildProcessByStdio } from "node:child_process";
import type { Readable } from "node:stream";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SERVIDOR = path.join(AQUI, 'sinalizador.mts');

const espera = (ms: number | undefined) => new Promise((ok) => setTimeout(ok, ms));

/** Pede uma porta livre ao sistema, para o teste nunca colidir com nada. */
const portaLivre = () => new Promise<number>((ok, erro) => {
    const s = net.createServer();
    s.on('error', erro);
    s.listen(0, '127.0.0.1', () => {
        const p = (s.address() as net.AddressInfo).port;
        s.close(() => ok(p));
    });
});

const abrir = (porta: number) => new Promise<WebSocket>((ok, erro) => {
    const ws = new WebSocket(`ws://127.0.0.1:${porta}`);
    ws.on('open', () => ok(ws));
    ws.on('error', erro);
});

/** Espera a próxima mensagem; devolve `null` se estourar o prazo. */
const proxima = (ws: WebSocket, ms = 2000) => new Promise<any>((ok) => {
    const aoReceber = (dados: { toString(): string }) => { clearTimeout(relogio); ok(JSON.parse(dados.toString())); };
    const relogio = setTimeout(() => { ws.off('message', aoReceber); ok(null); }, ms);
    ws.once('message', aoReceber);
});

/** Inscreve e dá um respiro: o protocolo não tem confirmação de subscribe. */
const inscrever = async (ws: WebSocket, topico: string) => {
    ws.send(JSON.stringify({ type: 'subscribe', topics: [topico] }));
    await espera(60);
};

/**
 * Acumula tudo o que chegar na conexão a partir de agora.
 *
 * Existe porque `once('message')` só escuta do momento em que é chamado: se a
 * mensagem chegar antes, ela é descartada sem erro, e uma asserção negativa
 * ("não deveria receber") passaria por acidente. Coletar ANTES de publicar é o
 * que torna as duas direções honestas.
 */
const coletar = (ws: WebSocket) => {
    const recebidas: any[] = [];
    const aoReceber = (dados: { toString(): string }) => recebidas.push(JSON.parse(dados.toString()));
    ws.on('message', aoReceber);
    return { recebidas, parar: () => ws.off('message', aoReceber) };
};

const httpGet = (porta: number, caminho = '/') => new Promise<{ codigo: number | undefined; corpo: string; tipo: string | string[] | undefined }>((ok, erro) => {
    http.get({ host: '127.0.0.1', port: porta, path: caminho }, (resposta) => {
        let corpo = '';
        resposta.on('data', (d) => { corpo += d; });
        resposta.on('end', () => ok({ codigo: resposta.statusCode, corpo, tipo: resposta.headers['content-type'] }));
    }).on('error', erro);
});

let filho: ChildProcessByStdio<null, Readable, Readable>;
let porta: number = 0;
let saida = '';

before(async () => {
    porta = await portaLivre();
    filho = spawn(process.execPath, [SERVIDOR, String(porta)], { stdio: ['ignore', 'pipe', 'pipe'] });
    filho.stdout.on('data', (d) => { saida += d.toString(); });
    filho.stderr.on('data', (d) => { saida += d.toString(); });
    for (let i = 0; i < 100 && !saida.includes('ouvindo em'); i++) await espera(50);
    assert.match(saida, /ouvindo em 127\.0\.0\.1:/, `o sinalizador não subiu. Saída: ${saida}`);
});

after(() => { filho?.kill('SIGKILL'); });

test('responde ao health check', async () => {
    const r = await httpGet(porta);
    assert.equal(r.codigo, 200);
    assert.equal(r.corpo, 'okay');
    assert.equal(r.tipo, 'text/plain');
});

test('o default é loopback e o log diz o endereço real', () => {
    // O `bin/server.js` do pacote faz `server.listen(port)`, que escuta em TODAS
    // as interfaces, e ainda assim imprime "running on localhost" — uma linha
    // que mente. Aqui o padrão é loopback e o log confere.
    assert.match(saida, /ouvindo em 127\.0\.0\.1:\d+ — 127\.0\.0\.1/,
        'o log tem de dizer o endereço real, e o default tem de ser loopback');
});

test('repassa o publish ao outro inscrito do mesmo tópico, com a contagem de clientes', async () => {
    const a = await abrir(porta);
    const b = await abrir(porta);
    try {
        await inscrever(a, 'sala-repasse');
        await inscrever(b, 'sala-repasse');
        a.send(JSON.stringify({
    type: 'publish', topic: 'sala-repasse',
    data: { type: 'announce', from: 'par-a' },
}));
        const recebida = await proxima(b);
        assert.ok(recebida, 'o segundo inscrito não recebeu nada');
        assert.deepEqual(recebida.data, { type: 'announce', from: 'par-a' });
        assert.equal(recebida.clients, 2, 'clients conta todos os inscritos, inclusive o remetente');
        assert.equal(recebida.topic, 'sala-repasse');
    } finally {
        a.close(); b.close();
    }
});

test('o remetente também recebe o próprio publish', async () => {
    // Comportamento do original, travado de propósito: o cliente `y-webrtc`
    // depende de receber de volta o que publicou.
    const a = await abrir(porta);
    try {
        await inscrever(a, 'sala-eco');
        a.send(JSON.stringify({
    type: 'publish', topic: 'sala-eco',
    data: { type: 'announce', from: 'par-solto' },
}));
        const propria = await proxima(a);
        assert.ok(propria, 'o remetente não recebeu o próprio publish');
        assert.deepEqual(propria.data, { type: 'announce', from: 'par-solto' });
        assert.equal(propria.clients, 1);
    } finally {
        a.close();
    }
});

test('publish em tópico sem inscritos não entrega nada e não derruba o servidor', async () => {
    const a = await abrir(porta);
    const saco = coletar(a);
    try {
        a.send(JSON.stringify({
    type: 'publish', topic: 'sala-que-ninguem-assinou',
    data: { type: 'announce', from: 'par-solto' },
}));
        await espera(300);
        assert.equal(saco.recebidas.length, 0, 'não deveria receber nada');
    } finally {
        saco.parar();
        a.close();
    }
    // O servidor continua de pé — um publish órfão não pode derrubar o processo.
    assert.equal((await httpGet(porta)).codigo, 200);
});

test('depois de unsubscribe o par para de receber, e o remetente continua recebendo o próprio', async () => {
    const a = await abrir(porta);
    const b = await abrir(porta);
    const sacoA = coletar(a);
    const sacoB = coletar(b);
    try {
        await inscrever(a, 'sala-saida');
        await inscrever(b, 'sala-saida');
        b.send(JSON.stringify({ type: 'unsubscribe', topics: ['sala-saida'] }));
        await espera(60);
        a.send(JSON.stringify({
    type: 'publish', topic: 'sala-saida',
    data: { type: 'announce', from: 'par-a' },
}));
        await espera(300);
        assert.equal(sacoB.recebidas.length, 0, 'o par que saiu ainda recebeu');
        assert.equal(sacoA.recebidas.length, 1, 'o remetente deveria continuar recebendo o próprio');
        assert.equal(sacoA.recebidas[0].clients, 1, 'só o remetente segue inscrito no tópico');
    } finally {
        sacoA.parar(); sacoB.parar();
        a.close(); b.close();
    }
});

test('limita cada tópico a 10 participantes e libera vaga quando uma conexão sai', async () => {
    const topico = `sala-limite-${Date.now()}`;
    const clientes = await Promise.all(Array.from({ length: 11 }, () => abrir(porta)));
    const monitor11 = coletar(clientes[10]);
    const monitor1 = coletar(clientes[0]);
    try {
        for (const cliente of clientes.slice(0, 10)) await inscrever(cliente, topico);
        clientes[10].send(JSON.stringify({ type: 'subscribe', topics: [topico] }));
        await espera(80);
        assert.deepEqual(monitor11.recebidas.filter((m: { type: string; }) => m.type === 'room-full'), [
            { type: 'room-full', topic: topico, maximum: 10 },
        ]);

        clientes[0].send(JSON.stringify({
    type: 'publish', topic: topico, data: { type: 'announce', from: 'par-existente' },
}));
        await espera(80);
        assert.equal(monitor1.recebidas.at(-1)?.clients, 10,
            'a conexão recusada não deve alterar a contagem dos participantes aceitos');
        assert.equal(monitor11.recebidas.some((m: { type: string; }) => m.type === 'publish'), false,
            'a conexão recusada não recebe sinalização da sala');

        clientes[0].close();
        await espera(80);
        clientes[10].send(JSON.stringify({ type: 'subscribe', topics: [topico] }));
        await espera(80);
        assert.equal(monitor11.recebidas.filter((m: { type: string; }) => m.type === 'room-full').length, 1,
            'a vaga liberada deve aceitar o novo participante');
        clientes[10].send(JSON.stringify({
    type: 'publish', topic: topico, data: { type: 'announce', from: 'par-novo' },
}));
        await espera(80);
        assert.equal(monitor1.recebidas.filter((m: { type: string; }) => m.type === 'publish').length, 1,
            'a conexão que saiu não pode receber depois da reconexão do novo participante');
    } finally {
        monitor11.parar(); monitor1.parar();
        clientes.forEach((cliente: WebSocket) => cliente.close());
    }
});

test('com REGISTRAR=1 o payload cru vai para o log', async () => {
    // Este é o mecanismo de evidência da prova de senha do bloco 1: sem senha o
    // `announce`/`signal` aparece em claro no log; com senha, `data` é um
    // envelope AES-GCM. Se isto quebrar em silêncio, a prova de criptografia
    // deixa de ter evidência — por isso está travado aqui.
    const p = await portaLivre();
    const linhas: any[] = [];
    const srv = spawn(process.execPath, [SERVIDOR, String(p)], {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, REGISTRAR: '1' },
    });
    srv.stdout.on('data', (d) => linhas.push(d.toString()));
    srv.stderr.on('data', (d) => linhas.push(d.toString()));
    try {
        for (let i = 0; i < 100 && !linhas.join('').includes('ouvindo em'); i++) await espera(50);
        const ws = await abrir(p);
        await inscrever(ws, 'sala-registro');
        ws.send(JSON.stringify({
    type: 'publish', topic: 'sala-registro',
    data: { type: 'announce', from: 'par-visivel' },
}));
        await espera(200);
        ws.close();
        const log = linhas.join('');
        assert.match(log, /"registro":"publish"/, 'não registrou o publish');
        assert.match(log, /par-visivel/, 'o payload cru tem de aparecer no log');
        assert.match(log, /sala-registro/, 'o tópico tem de aparecer no log');
    } finally {
        srv.kill('SIGKILL');
    }
});

test('responde ao ping do cliente', async () => {
    const a = await abrir(porta);
    try {
        a.send(JSON.stringify({ type: 'ping' }));
        const pong = await proxima(a);
        assert.deepEqual(pong, { type: 'pong' });
    } finally {
        a.close();
    }
});
