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

import { WebrtcProvider, IndexeddbPersistence } from '../../vendor/cola/cola.mjs';

import {
    criarDoc, conferirCompatibilidade, inicializarMeta, migrarFormatoLegado,
    VERSAO_FORMATO,
} from './doc.ts';
import { registrarDiagnostico } from '../diagnostico.mts';
import type { DocumentoYjs } from './doc.ts';

interface Armazenamento {
    getItem(chave: string): string | null;
    setItem(chave: string, valor: string): void;
}

interface SalaLembrada { sala: string; senha: string | null }
type MapaSalas = Record<string, SalaLembrada>;

interface ConexaoSinalizacao {
    url: string;
    on(evento: 'connect', callback: () => void): void;
    on(evento: 'disconnect', callback: (evento: { reason?: string } | undefined) => void): void;
}
/** Estado publicado por um cliente no awareness (identidade + cursor). */
interface EstadoAwareness {
    usuario?: { nome?: string; cor?: string };
    cursor?: unknown;
    [campo: string]: unknown;
}
interface AwarenessSala {
    clientID: number;
    setLocalStateField(campo: string, valor: unknown): void;
    getLocalState(): EstadoAwareness | null;
    getStates(): Map<number, EstadoAwareness>;
    on(evento: string, callback: (...args: any[]) => void): void;
    off(evento: string, callback: (...args: any[]) => void): void;
}
interface ProviderSala {
    signalingConns?: ConexaoSinalizacao[];
    room: { webrtcConns?: Set<unknown>; bcConns?: Set<unknown>; synced?: boolean } | null;
    shouldConnect: boolean;
    awareness: AwarenessSala;
    on(evento: 'status', callback: (payload: { status?: unknown }) => void): void;
    on(evento: 'synced', callback: (payload: { state?: boolean }) => void): void;
    on(evento: 'connection-error', callback: (erro: Error) => void): void;
    on(evento: 'room-full', callback: (payload: { topic?: string; maximum?: number }) => void): void;
    on(evento: 'peers', callback: (payload: { webrtcPeers?: unknown[]; webrtcPeersCount?: number; bcPeers?: unknown[] }) => void): void;
    connect(): void;
    disconnect(): void;
    destroy(): void;
}
interface PersistenciaSala {
    whenSynced: Promise<unknown>;
    destroy(): Promise<void>;
    /** Banco local do `y-indexeddb`; exposto só para as métricas do teste. */
    db?: IDBDatabase;
}

function detalhesErro(erro: unknown): { nomeErro: string; mensagem: string } {
    if (erro instanceof Error) return { nomeErro: erro.name || 'Error', mensagem: String(erro.message || erro).slice(0, 240) };
    if (typeof erro === 'object' && erro !== null) {
        const registro = erro as { name?: unknown; message?: unknown };
        return {
            nomeErro: String(registro.name || 'Error'),
            mensagem: String(registro.message || erro).slice(0, 240),
        };
    }
    return { nomeErro: 'Error', mensagem: String(erro).slice(0, 240) };
}

export interface EntradaSala {
    projetoId?: string;
    urlSinalizacao?: string;
    sala?: string;
    senha?: string | null;
    doc?: DocumentoYjs | null;
    iceServers?: readonly RTCIceServer[];
    identidade?: { nome?: string; cor?: string } | null;
    usarIndexeddb?: boolean;
    armazenamento?: Armazenamento;
    aoExcederCapacidade?: (evento: { topico: string; maximum: number }) => void;
}

export interface EstadoSala {
    estado: string;
    podeEditar: boolean;
    motivo: string;
}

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
export const ICE_SERVIDORES_PADRAO: readonly RTCIceServer[] = Object.freeze([]);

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
export function sortearSala(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return `sala-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** O mapa local de salas, sobre um armazenamento injetável (localStorage). */
export function mapaDeSalas(armazenamento: Armazenamento = globalThis.localStorage) {
    const lerTudo = () => {
        try {
            const valor: unknown = JSON.parse(armazenamento.getItem(CHAVE_MAPA) || '{}');
            return valor !== null && typeof valor === 'object' && !Array.isArray(valor)
                ? valor as MapaSalas
                : {};
        } catch {
            return {};
        }
    };
    return {
        ler: (projetoId: string): SalaLembrada | null => lerTudo()[projetoId] || null,
        gravar: (projetoId: string, { sala, senha }: { sala: string; senha?: string | null }) => {
            const tudo = lerTudo();
            tudo[projetoId] = { sala, senha: senha ?? null };
            armazenamento.setItem(CHAVE_MAPA, JSON.stringify(tudo));
            return tudo[projetoId];
        },
        esquecer: (projetoId: string) => {
            const tudo = lerTudo();
            delete tudo[projetoId];
            armazenamento.setItem(CHAVE_MAPA, JSON.stringify(tudo));
        },
    };
}

/** O endereço de uma sala, como ele viaja num convite. */
export interface Convite {
    sala: string;
    projetoId: string | null;
    urlSinalizacao: string | null;
    senha: string | null;
}

/**
 * Monta o convite. A SENHA vai no FRAGMENTO (`#senha=…`), e não na query: o
 * fragmento não é enviado ao servidor nem entra no `Referer`, então a senha não
 * vaza para o sinalizador. O resto (sala, projeto, sinalizador) vai na query
 * porque o app precisa dele para se remontar depois de um F5.
 */
export function conviteDe({ url, sala, projetoId = null, urlSinalizacao = null, senha = null }: {
    url: string | URL;
    sala: string;
    projetoId?: string | null;
    urlSinalizacao?: string | null;
    senha?: string | null;
}): string {
    const convite = new URL(url instanceof URL ? url.href : String(url));
    convite.searchParams.set('cola', sala);
    if (projetoId) convite.searchParams.set('projeto', projetoId);
    if (urlSinalizacao) convite.searchParams.set('sinalizacao', urlSinalizacao);
    convite.hash = senha ? `senha=${encodeURIComponent(senha)}` : '';
    return convite.href;
}

/**
 * Lê o endereço da sala de um convite. É o que permite entrar SEM nada guardado
 * no navegador — aparelho novo, dados do site limpos ou aba anônima. Devolve
 * null quando não há convite: aí só restam o mapa local ou um arquivo `.artbook`.
 */
export function lerConvite(entrada: string | URL): Convite | null {
    let url: URL;
    try {
        url = entrada instanceof URL ? entrada : new URL(String(entrada));
    } catch {
        return null;
    }
    const sala = url.searchParams.get('cola');
    if (!sala) return null;
    const fragmento = new URLSearchParams(url.hash.replace(/^#/, ''));
    return {
        sala,
        projetoId: url.searchParams.get('projeto'),
        urlSinalizacao: url.searchParams.get('sinalizacao'),
        senha: fragmento.get('senha'),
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
export function estadoDeSala({
    persistSynced,
    roomSynced,
    conexoes = 0,
    conectado = true,
    erro = null,
}: {
    persistSynced: boolean;
    roomSynced: boolean | null;
    conexoes?: number;
    conectado?: boolean;
    erro?: Error | null;
}): EstadoSala {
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
export async function entrarNaSala({
    projetoId,
    urlSinalizacao,
    sala,
    senha = null,
    doc = null,
    iceServers = ICE_SERVIDORES_PADRAO,
    identidade = null,
    usarIndexeddb = true,
    armazenamento = globalThis.localStorage,
    aoExcederCapacidade = () => {},
}: EntradaSala = {}) {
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
    let persistencia: PersistenciaSala | null = null;
    let persistSynced = !usarIndexeddb;
    let quandoCopiaLocal: Promise<unknown> = Promise.resolve();
    if (usarIndexeddb) {
        persistencia = new IndexeddbPersistence(nomeDoBanco(projetoId), documento) as PersistenciaSala;
        quandoCopiaLocal = persistencia.whenSynced.then(() => {
            persistSynced = true;
            registrarDiagnostico('sala', 'sincronizacao-local');
        }, (erro) => {
            registrarDiagnostico('sala', 'falha-sincronizacao-local', {
                ...detalhesErro(erro),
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
    let provider: ProviderSala;
    try {
        provider = new WebrtcProvider(topico, documento, {
            signaling: [urlSinalizacao],
            password: senhaUsada,
            // Explícito, para não herdar o STUN do `simple-peer` (Google/Twilio).
            peerOpts: { iceServers },
        }) as ProviderSala;
    } catch (erro) {
        registrarDiagnostico('sala', 'falha-criar-provider', {
            ...detalhesErro(erro),
        });
        if (persistencia) await persistencia.destroy();
        throw erro;
    }
    provider.signalingConns?.forEach((conn) => {
        conn.on('connect', () => {
            registrarDiagnostico('sinalizacao', 'websocket-conectado', { url: conn.url, sala: nomeDaSala });
        });
        conn.on('disconnect', (evento) => {
            registrarDiagnostico('sinalizacao', 'websocket-desconectado', {
                url: conn.url,
                sala: nomeDaSala,
                motivo: evento?.reason || 'conexão perdida ou servidor offline',
            });
        });
    });
    provider.on('status', ({ status } = {}) => {
        registrarDiagnostico('sala', 'status-provider', { status: String(status || 'desconhecido') });
    });
    provider.on('synced', ({ state } = {}) => {
        registrarDiagnostico('sala', 'sincronizacao-remota', { sincronizado: state !== false });
    });
    provider.on('connection-error', (erro) => {
        registrarDiagnostico('sala', 'falha-conexao-par', {
            ...detalhesErro(erro),
        });
    });
    provider.on('room-full', ({ topic, maximum } = {}) => {
        const evento = { topico: topic || topico, maximum: Number(maximum) || 10 };
        registrarDiagnostico('sala', 'limite-participantes', evento);
        aoExcederCapacidade(evento);
    });
    provider.on('peers', ({ webrtcPeers, webrtcPeersCount, bcPeers } = {}) => {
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
        estado: (erro = null) => estadoDeSala({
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
