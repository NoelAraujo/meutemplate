// filepath: web/src/cola/sala.js
// ============================================================================
// O ciclo de vida da sala colaborativa.
//
// Este módulo junta as três peças (Y.Doc, WebrtcProvider e
// IndexeddbPersistence) e cuida das decisões que as provas de 2026-10-01
// obrigaram a tomar. Cada uma está anotada no lugar onde é aplicada:
//
//   1. **`signaling` é obrigatório e explícito.** O default do `y-webrtc` é
//      `wss://y-webrtc-eu.fly.dev` — um servidor público operado por outros.
//      Deixar em branco jogaria o nome da sala, os IPs internos e as
//      credenciais ICE para terceiros sem ninguém perceber. Aqui, faltando
//      `urlSinalizacao`, a função LANÇA.
//   2. **`iceServers` explícito no `peerOpts`.** O `y-webrtc` repassa o
//      `peerOpts` ao `simple-peer`, cujo padrão aponta para
//      `stun.l.google.com` e Twilio. Em LAN e em loopback o candidato host
//      basta (medido: conecta com `iceServers: []`), então o padrão é lista
//      vazia e coturn entra quando existir.
//   3. **O id da sala é sorteado, nunca derivado do `projetoId`.** O `y-webrtc`
//      não sorteia nada: o tópico é literalmente a string passada. Quem
//      derivasse do `projetoId` entregaria o nome do projeto ao sinalizador.
//
// E a regra que evita perda de dados: **não existe "vazio confirmado"**. Ver
// `estadoDeSala`.
// ============================================================================

import { WebrtcProvider, IndexeddbPersistence, Y } from '../../vendor/cola/cola.mjs';

import {
    criarDoc, conferirCompatibilidade, inicializarMeta, migrarFormatoLegado,
    VERSAO_FORMATO,
} from './doc.ts';
import { registrarDiagnostico } from '../diagnostico.mts';

/** Chave do mapa local `projetoId → { sala, senha }`. */
export const CHAVE_MAPA = 'artbook-cola-salas';

/** Nome do banco local de cada projeto (`y-indexeddb`). */
export const nomeDoBanco = (projetoId: string) => `artbook-cola-${projetoId}`;

/** Isola clientes desta versão de convites antigos ainda abertos no navegador. */
export const nomeDoTopico = (sala: string) => `artbook-formato-${VERSAO_FORMATO}:${sala}`;

/**
 * Em LAN e loopback o candidato host basta — medido: dois pares convergem com
 * `iceServers: []`. Expor para fora exige STUN/TURN, e aí a lista vem de fora.
 */
export const ICE_SERVIDORES_PADRAO = Object.freeze([]);

/** Estados possíveis da sala, do ponto de vista de quem vai editar. */
export const ESTADO = Object.freeze({
    CARREGANDO: 'carregando',
    /** Cópia local pronta, mas nenhum par chegou: NÃO SE SABE se há conteúdo. */
    NAO_SEI: 'nao-sei',
    PRONTO: 'pronto',
    OFFLINE: 'offline',
    ERRO: 'erro',
});

/**
 * Um id de sala aleatório. 16 bytes de `crypto.getRandomValues`, em hex.
 * "sala-" só para o log ficar legível; a entropia está no resto.
 */
export function sortearSala() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return `sala-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** O mapa local de salas, sobre um armazenamento injetável (localStorage). */
export function mapaDeSalas(armazenamento: Pick<Storage, 'getItem' | 'setItem'> = globalThis.localStorage) {
    const lerTudo = () => {
        try {
            return JSON.parse(armazenamento.getItem(CHAVE_MAPA) || '{}');
        } catch {
            return {};
        }
    };
    return {
        ler: (projetoId: string | number) => lerTudo()[projetoId] || null,
        gravar: (projetoId: string | number, { sala, senha }: { sala: string; senha?: string | null }) => {
            const tudo = lerTudo();
            tudo[projetoId] = { sala, senha: senha ?? null };
            armazenamento.setItem(CHAVE_MAPA, JSON.stringify(tudo));
            return tudo[projetoId];
        },
        esquecer: (projetoId: string | number) => {
            const tudo = lerTudo();
            delete tudo[projetoId];
            armazenamento.setItem(CHAVE_MAPA, JSON.stringify(tudo));
        },
    };
}

/**
 * Qual é o estado da sala — e, principalmente, **é seguro editar?**
 *
 * Esta é a função que impede o pior defeito medido na fase de provas: uma sala
 * nova e uma sala COM conteúdo cujo autor está offline produzem estado idêntico
 * em 15 de 16 campos, incluindo `texto = ""` e `synced` nunca emitido. Sem esta
 * distinção, o app abriria folha em branco para quem entra na sala e a pessoa
 * digitaria por cima do que não viu.
 *
 * As regras, todas tiradas de medição:
 *
 *   - `roomSynced === false` com `persistSynced === true` é **"não sei"**, não
 *     "vazio". `synced` só vira `true` depois de um `syncStep2` de algum par,
 *     então **não existe "vazio confirmado" sem par**. O app mostra espera.
 *   - `synced` pode ser `null` para sempre: esperar esse evento sem timeout
 *     trava em vez de mostrar o estado de espera.
 *   - a contagem de pares do `awareness` não serve (`clock 0` é rejeitado em
 *     silêncio, ~15 s de atraso); o indicador é `webrtcConns`.
 *
 * @param {object} entrada
 * @param {boolean} entrada.persistSynced  a cópia local (y-indexeddb) terminou de carregar
 * @param {boolean|null} entrada.roomSynced o provedor já sincronizou com a sala
 * @param {number} entrada.conexoes        `webrtcConns.size`
 * @param {boolean} entrada.conectado      o provedor está tentando conectar
 * @param {Error|null} [entrada.erro]
 * @returns {{estado: string, podeEditar: boolean, motivo: string}}
 */
export function estadoDeSala({ persistSynced, roomSynced, conexoes = 0, conectado = true, erro = null }: {
    persistSynced: boolean;
    roomSynced: boolean | null;
    conexoes?: number;
    conectado?: boolean;
    erro?: Error | null;
}) {
    if (erro) {
        return { estado: ESTADO.ERRO, podeEditar: false, motivo: erro.message || String(erro) };
    }
    if (!persistSynced) {
        return {
            estado: ESTADO.CARREGANDO,
            podeEditar: false,
            motivo: 'ainda lendo a cópia local',
        };
    }
    if (roomSynced === true) {
        return conexoes > 0
            ? { estado: ESTADO.PRONTO, podeEditar: true, motivo: `sincronizado, ${conexoes} par(es)` }
            : { estado: ESTADO.PRONTO, podeEditar: true, motivo: 'sincronizado com a sala' };
    }
    if (!conectado) {
        return {
            estado: ESTADO.OFFLINE,
            podeEditar: true,
            motivo: 'desconectado da sala; sua cópia local é a que vale',
        };
    }
    // O caso mais importante: cópia local pronta, sala ainda sem sync e algum
    // par conectado. Isso é "não sei" — pode haver conteúdo do outro lado.
    return {
        estado: ESTADO.NAO_SEI,
        podeEditar: false,
        motivo: conexoes > 0
            ? 'aguardando o par enviar o projeto'
            : 'aguardando alguém que já tenha o projeto',
    };
}

/**
 * Entra numa sala.
 *
 * @param {object} entrada
 * @param {string} entrada.projetoId
 * @param {string} entrada.urlSinalizacao  OBRIGATÓRIO (ver o cabeçalho).
 * @param {string} [entrada.sala]          se ausente, lê do mapa local ou sorteia.
 * @param {string|null} [entrada.senha]
 * @param {object} [entrada.doc]           Y.Doc já existente (reuso do app).
 * @param {Array} [entrada.iceServers]
 * @param {object} [entrada.identidade]    `{ nome, cor }` publicados no awareness.
 * @param {boolean} [entrada.usarIndexeddb]
 * @param {object} [entrada.armazenamento]
 * @returns {Promise<object>} a sala
 */


const erroInfo = (erro: unknown) => {
    const e = erro as { name?: unknown; message?: unknown } | null | undefined;
    return { nomeErro: e?.name || 'Error', mensagem: String(e?.message || erro).slice(0, 240) };
};

export async function entrarNaSala({ projetoId, urlSinalizacao, sala, senha = null, doc = null, iceServers = ICE_SERVIDORES_PADRAO, identidade = null, usarIndexeddb = true, armazenamento = globalThis.localStorage, aoExcederCapacidade = () => { }, }: {
    projetoId?: string;
    urlSinalizacao?: string;
    sala?: string;
    senha?: string | null;
    doc?: Y.Doc | null;
    iceServers?: ReadonlyArray<Record<string, unknown>>;
    identidade?: { nome?: string; cor?: string } | null;
    usarIndexeddb?: boolean;
    armazenamento?: Storage;
    aoExcederCapacidade?: (evento: { topico: string; maximum: number }) => void;
} = {}) {
    if (!projetoId) throw new Error('entrarNaSala: preciso do projetoId');
    if (!urlSinalizacao) {
        // Sem esta guarda o provider cairia no servidor público de terceiros.
        throw new Error('entrarNaSala: urlSinalizacao é obrigatória — o default do y-webrtc é um servidor público de terceiros');
    }

    const mapa = mapaDeSalas(armazenamento);
    const lembrado = mapa.ler(projetoId);
    const nomeDaSala = sala || lembrado?.sala || sortearSala();
    const senhaUsada = senha ?? lembrado?.senha ?? null;

    const documento = doc || criarDoc();
    let persistencia = null;
    let persistSynced = !usarIndexeddb;
    let quandoCopiaLocal = Promise.resolve();
    if (usarIndexeddb) {
        persistencia = new IndexeddbPersistence(nomeDoBanco(projetoId), documento);
        quandoCopiaLocal = persistencia.whenSynced.then(() => {
            persistSynced = true;
            registrarDiagnostico('sala', 'sincronizacao-local');
        }, (erro) => {
            registrarDiagnostico('sala', 'falha-sincronizacao-local', {
                nomeErro: erro?.name || 'Error',
                mensagem: String(erro?.message || erro).slice(0, 240),
            });
            throw erro;
        });
        quandoCopiaLocal.catch(() => {});
        // Primeiro restaura e migra a cópia local; só então entra na rede.
        // Assim uma sala v1 nunca recebe um Y.Doc v2 a meio da migração.
        try {
            await quandoCopiaLocal;
        } catch (erro) {
            await persistencia.destroy();
            throw erro;
        }
    }

    const migrouFormato = migrarFormatoLegado(documento);
    if (migrouFormato) {
        registrarDiagnostico('sala', 'migracao-formato-local', {
            de: 1,
            para: VERSAO_FORMATO,
            blocos: documento.getMap('blocos').size,
        });
    }
    inicializarMeta(documento, { projetoId });
    const compatibilidade = conferirCompatibilidade(documento);
    if (!compatibilidade.ok) {
        if (persistencia) await persistencia.destroy();
        throw new Error(compatibilidade.motivo);
    }
    const topico = nomeDoTopico(nomeDaSala);

    registrarDiagnostico('sala', 'entrada-iniciada', {
        usarIndexeddb,
        projetoId,
        nomeDaSala,
        urlSinalizacao,
        quantidadeIceServers: iceServers.length,
        salaNova: !sala && !lembrado?.sala,
    });
    let provider;
    try {
        provider = new WebrtcProvider(topico, documento, {
            signaling: [urlSinalizacao],
            password: senhaUsada,
            // Explícito, para não herdar o STUN do `simple-peer` (Google/Twilio).
            peerOpts: { iceServers },
        });
    } catch (erro) {
        registrarDiagnostico('sala', 'falha-criar-provider', erroInfo(erro));
        if (persistencia) await persistencia.destroy();
        throw erro;
    }
    provider.signalingConns?.forEach((conn: { on(evento: string, cb: (arg?: { reason?: string }) => void): void; url: string }) => {
        conn.on('connect', () => {
            registrarDiagnostico('sinalizacao', 'websocket-conectado', { url: conn.url, sala: nomeDaSala });
        });
        conn.on('disconnect', (evento?: { reason?: string }) => {
            registrarDiagnostico('sinalizacao', 'websocket-desconectado', {
                url: conn.url,
                sala: nomeDaSala,
                motivo: evento?.reason || 'conexão perdida ou servidor offline',
            });
        });
    });
    provider.on('status', ({ status }: { status?: string } = {}) => {
        registrarDiagnostico('sala', 'status-provider', { status: String(status || 'desconhecido') });
    });
    provider.on('synced', ({ state }: { state?: boolean } = {}) => {
        registrarDiagnostico('sala', 'sincronizacao-remota', { sincronizado: state !== false });
    });
    provider.on('connection-error', (erro: unknown) => {
        registrarDiagnostico('sala', 'falha-conexao-par', erroInfo(erro));
    });
    provider.on('room-full', ({ topic, maximum }: { topic?: string; maximum?: number } = {}) => {
        const evento = { topico: topic || topico, maximum: Number(maximum) || 10 };
        registrarDiagnostico('sala', 'limite-participantes', evento);
        aoExcederCapacidade(evento);
    });
    provider.on('peers', ({ webrtcPeers, webrtcPeersCount, bcPeers }: { webrtcPeers?: unknown[]; webrtcPeersCount?: number; bcPeers?: unknown[] } = {}) => {
        registrarDiagnostico('sala', 'pares-atualizados', {
            paresWebrtc: Number(webrtcPeersCount ?? webrtcPeers?.length ?? 0),
            abasLocais: Number(bcPeers?.length ?? 0),
        });
    });

    // Publicar a identidade conserta a contagem de pares: o estado inicial do
    // awareness tem clock 0 e o par o rejeita em silêncio, então sem isto a
    // contagem só se corrige aos ~15 s. Com `setLocalStateField` nos dois
    // lados, fica certa em ~10 ms (medido).
    if (identidade) provider.awareness.setLocalStateField('usuario', identidade);

    mapa.gravar(projetoId, { sala: nomeDaSala, senha: senhaUsada });

    const sessao = {
        projetoId,
        nome: nomeDaSala,
        topico,
        senha: senhaUsada,
        doc: documento,
        provider,
        persistencia,
        quandoCopiaLocal: () => quandoCopiaLocal,
        urlSinalizacao,
        iceServers,

        /** `webrtcConns` é o indicador válido; `awareness` não é (ver o cabeçalho). */
        pares: () => provider.room?.webrtcConns?.size ?? 0,

        /** Abas do mesmo navegador ligadas por BroadcastChannel (item 14). */
        abasLocais: () => provider.room?.bcConns?.size ?? 0,

        conectado: () => provider.shouldConnect,

        /** O mesmo veredito de `estadoDeSala`, com o que a sala sabe. */
        estado: (erro: Error | null = null) => estadoDeSala({
            persistSynced,
            roomSynced: provider.room?.synced ?? false,
            conexoes: provider.room?.webrtcConns?.size ?? 0,
            conectado: provider.shouldConnect,
            erro,
        }),

        /** O join é compatível com o formato desta build? */
        compatibilidade: () => conferirCompatibilidade(documento),

        /** Desconectar sem destruir — é o gancho do ciclo offline. */
        desconectar() {
            registrarDiagnostico('sala', 'desconectar');
            return provider.disconnect();
        },
        reconectar() {
            registrarDiagnostico('sala', 'reconectar');
            return provider.connect();
        },

        /** Sair de vez: derruba provedor e persistência, preserva o mapa local. */
        async sair() {
            registrarDiagnostico('sala', 'sair');
            provider.disconnect();
            provider.destroy();
            if (persistencia) await persistencia.destroy();
        },
    };
    return sessao;
}
