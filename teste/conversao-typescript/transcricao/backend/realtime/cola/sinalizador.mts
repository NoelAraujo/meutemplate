// filepath: web/backend/realtime/cola/sinalizador.mjs
// ============================================================================
// Sinalização do protótipo de edição colaborativa.
//
// O que este processo faz: apresenta os pares uns aos outros. Ele recebe
// `announce` e `signal` (SDP/ICE) por tópico e repassa aos inscritos no mesmo
// tópico. **Não guarda nada** — não há disco, nem banco, nem histórico: se
// todos saírem, o tópico evapora. O documento nunca passa por aqui (verificado
// em docs/YJS-PROTOTIPO-CHECKLIST.md: o payload de sincronização trafega só
// entre pares, pelo datachannel).
//
// Protocolo e fluxo são os do `bin/server.js` do pacote `y-webrtc` 10.3.0
// (MIT, ver vendor/cola/LICENSES/y-webrtc.txt) — mantidos idênticos de
// propósito, para o cliente não precisar de adaptação. O que muda em relação ao
// original está listado abaixo.
//
// O que este arquivo muda em relação ao `bin/server.js` do pacote:
//
//   1. **Porta padrão 8766, não 4444.** A 4444 é o default da biblioteca e é
//      porta que outras ferramentas usam; `backend/porta.sh` não reserva porta,
//      ele MATA quem estiver escutando, então herdar o default é convidar
//      acidente (ver o item 3 do checklist).
//   2. **Bind em 127.0.0.1 por padrão.** O original faz `server.listen(port)`,
//      que escuta em TODAS as interfaces — e ainda imprime "running on
//      localhost", o que é falso. Aqui o padrão é só loopback e o log diz o
//      endereço real; expor na LAN é escolha explícita (`HOST=0.0.0.0`), para
//      não repetir o descuido que a regra de segurança do laboratório proíbe.
//   3. **Log de payload opcional (`REGISTRAR=1`).** É o que torna reproduzível
//      a prova de que a senha da sala cifra o que passa por aqui: sem senha o
//      `announce`/`signal` aparece em claro; com senha, `data` é um envelope
//      AES-GCM. Sem essa opção o servidor não registra conteúdo algum.
//
// Uso:
//   node backend/realtime/cola/sinalizador.mjs [porta]
//   PORT=8766 HOST=0.0.0.0 REGISTRAR=1 node backend/realtime/cola/sinalizador.mjs
// ============================================================================

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { WebSocketServer } from '../../../frontend/vendor/cola/ws.cjs';

// Mesmos valores do original. `pingTimeout` de 30 s é o que explica o par
// fantasma medido no checklist: o servidor só derruba quem não responde ao
// ping depois de 30 s.
const CONECTANDO = 0;
const ABERTO = 1;

const porta = Number(process.argv[2] || process.env.PORT || 8766);
const host = process.env.HOST || '127.0.0.1';
const maxParticipantes = Math.max(1, Number(process.env.MAX_PARTICIPANTES) || 10);
const registrar = process.env.REGISTRAR === '1';
const servirDiagnostico = process.env.SERVIR_DIAGNOSTICO === '1';
const arquivosDiagnostico = new Map([
    ['/', ['testes/cola-remota.html', 'text/html; charset=utf-8']],
    ['/testes/cola-remota.html', ['testes/cola-remota.html', 'text/html; charset=utf-8']],
    ['/vendor/cola/cola.mjs', ['vendor/cola/cola.mjs', 'text/javascript; charset=utf-8']],
]);

const wss = new WebSocketServer({ noServer: true });

const servidor = http.createServer(async (pedido, resposta) => {
    const caminho = new URL(pedido.url || '/', 'http://localhost').pathname;
    if (caminho === '/health') {
        resposta.writeHead(200, { 'Content-Type': 'text/plain' });
        resposta.end('okay');
        return;
    }
    if (servirDiagnostico && (pedido.method === 'GET' || pedido.method === 'HEAD')) {
        const arquivo = arquivosDiagnostico.get(caminho);
        if (arquivo) {
            try {
                const bytes = await readFile(new URL(`../../${arquivo[0]}`, import.meta.url));
                resposta.writeHead(200, {
                    'Content-Type': arquivo[1],
                    'Content-Length': bytes.length,
                    'Cache-Control': 'no-store',
                    'X-Content-Type-Options': 'nosniff',
                });
                resposta.end(pedido.method === 'HEAD' ? undefined : bytes);
                return;
            } catch (erro) {
                console.error('falha ao servir arquivo do diagnóstico:', erro);
                resposta.writeHead(500);
                resposta.end('erro interno');
                return;
            }
        }
    }
    // O sinalizador tradicional expõe somente health check. No modo de
    // diagnóstico Railway, os demais caminhos também são uma allowlist
    // estrita; nenhuma API de projeto/imagem ou arquivo arbitrário é servido.
    resposta.writeHead(servirDiagnostico ? 404 : 200, { 'Content-Type': 'text/plain' });
    resposta.end(servirDiagnostico ? 'não encontrado' : 'okay');
});

/** tópico (nome da sala) -> conexões inscritas. Só em memória. */
interface ConexaoWs {
    readyState: number;
    close(): void;
    send(dados: string): void;
    ping(): void;
    on(evento: string, cb: (bruto?: unknown) => void): void;
}

interface MensagemSinalizacao {
    type: string;
    topics?: string[];
    topic?: string;
    data?: { type?: string };
    clients?: number;
}

const topicos = new Map<string, Set<ConexaoWs>>();

const enviar = (conexao: ConexaoWs, mensagem: { type: string; topic?: string; maximum?: number; clients?: number }) => {
    if (conexao.readyState !== CONECTANDO && conexao.readyState !== ABERTO) {
        conexao.close();
    }
    try {
        conexao.send(JSON.stringify(mensagem));
    } catch {
        conexao.close();
    }
};

const aoConectar = (conexao: ConexaoWs) => {
    const inscritos = new Set<string>();
    let fechada = false;
    let recebeuPong = true;

    const intervaloPing = setInterval(() => {
        if (!recebeuPong) {
            conexao.close();
            clearInterval(intervaloPing);
        } else {
            recebeuPong = false;
            try {
                conexao.ping();
            } catch {
                conexao.close();
            }
        }
    }, 30000);

    conexao.on('pong', () => { recebeuPong = true; });

    conexao.on('close', () => {
        inscritos.forEach((topico) => {
            const assinantes = topicos.get(topico) || new Set();
            assinantes.delete(conexao);
            if (assinantes.size === 0) topicos.delete(topico);
        });
        inscritos.clear();
        fechada = true;
        clearInterval(intervaloPing);
    });

    conexao.on('message', (bruto) => {
        let mensagem: MensagemSinalizacao | string | Buffer | undefined = bruto as MensagemSinalizacao | string | Buffer | undefined;
        if (typeof mensagem === 'string' || mensagem instanceof Buffer) {
            mensagem = JSON.parse(mensagem.toString());
        }
        if (!mensagem || typeof mensagem !== 'object' || !('type' in mensagem) || !mensagem.type || fechada) return;

        switch (mensagem.type) {
        case 'subscribe':
            (mensagem.topics || []).forEach((nome) => {
                if (typeof nome !== 'string') return;
                const assinantes = topicos.get(nome) || new Set();
                if (!assinantes.has(conexao) && assinantes.size >= maxParticipantes) {
                    enviar(conexao, { type: 'room-full', topic: nome, maximum: maxParticipantes });
                    console.warn(JSON.stringify({ evento: 'sala-cheia', topic: nome, maximum: maxParticipantes }));
                    return;
                }
                if (!topicos.has(nome)) topicos.set(nome, assinantes);
                assinantes.add(conexao);
                inscritos.add(nome);
            });
            break;

        case 'unsubscribe':
            (mensagem.topics || []).forEach((nome) => {
                const assinantes = topicos.get(nome);
                if (assinantes) {
                    assinantes.delete(conexao);
                    if (assinantes.size === 0) topicos.delete(nome);
                }
                inscritos.delete(nome);
            });
            break;

        case 'publish':
            if (!mensagem.topic) break;
            if (registrar) {
                // A evidência da prova de criptografia. `data` é exatamente o
                // que chegou pelo fio: string (cifrada) ou objeto (em claro).
                console.log(JSON.stringify({
                    registro: 'publish',
                    topic: mensagem.topic,
                    tipo: mensagem.data?.type ?? null,
                    data: mensagem.data ?? null,
                }));
            }
            {
                const receptores = topicos.get(mensagem.topic);
                if (receptores) {
                    // Igual ao original: o remetente TAMBÉM recebe o próprio
                    // publish, e `clients` conta todos os inscritos no tópico
                    // (inclusive ele). O cliente espera isso.
                    mensagem.clients = receptores.size;
                    receptores.forEach((receptor) => enviar(receptor, mensagem));
                }
            }
            break;

        case 'ping':
            enviar(conexao, { type: 'pong' });
            break;
        }
    });
};

wss.on('connection', aoConectar);

servidor.on('upgrade', (pedido, socket, cabecalho) => {
    // O original não autentica nada aqui ("You may check auth of request here").
    // O segredo da sala é o nome do tópico; por isso o ID de sala tem de ser
    // aleatório (item 4), e por isso a senha existe (item 6).
    wss.handleUpgrade(pedido, socket, cabecalho, (ws: ConexaoWs) => {
        wss.emit('connection', ws, pedido);
    });
});

servidor.listen(porta, host, () => {
    // O log diz o endereço REAL — o original imprime "localhost" enquanto
    // escuta em todas as interfaces.
    const onde = host === '0.0.0.0' ? 'todas as interfaces (exposto na rede)' : host;
    console.log(`sinalizador: ouvindo em ${host}:${porta} — ${onde}`);
    if (servirDiagnostico) console.log('sinalizador: servindo apenas a página diagnóstica e cola.mjs');
    if (registrar) console.log('sinalizador: REGISTRAR=1 — os payloads serão impressos');
});
