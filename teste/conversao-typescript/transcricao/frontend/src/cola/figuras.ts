// Protótipo isolado de mídia P2P. Os metadados vão ao Y.Doc; os bytes ficam
// no IndexedDB local e passam por um RTCDataChannel dedicado.
import { Y } from '../../vendor/cola/cola.mjs';

interface ItemFigura {
  hash: string;
  nome: string;
  mime: string;
  tamanho: number;
  blob: Blob;
}

interface EstadoPar {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  candidatos: RTCIceCandidateInit[];
}

interface Recebimento {
  hash: string;
  nome?: string;
  mime?: string;
  tamanho: number;
  partes: ArrayBuffer[];
  recebido: number;
  iniciadoEm: number;
  picoBuffersPartes?: number;
  picoEstimadoBytes?: number;
}

interface PedidoPendente {
  paresTentados: Set<string>;
  parAtivo: string | null;
  timer: ReturnType<typeof setTimeout> | null;
}

type EventoCanal = Record<string, unknown> & { tipo: string };

const BANCO = 'artbook-midia';
const LOJA = 'figuras';
// O ensaio no Chromium consumiu ~89 MiB de heap para um arquivo de 40 MiB.
// Limitar a 16 MiB mantém a estimativa conservadora (3x) abaixo de 48 MiB.
const MAX_BYTES = 16 * 1024 * 1024;
const TAMANHO_PARTE = 48 * 1024;
const LIMITE_BUFFER = 256 * 1024;

const abrirBanco = () => new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(BANCO, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(LOJA, { keyPath: 'hash' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
});

const transacao = async <T = unknown>(modo: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest | undefined): Promise<T | undefined> => {
    const db = await abrirBanco();
    try {
        return await new Promise<T | undefined>((resolve, reject) => {
            const tx = db.transaction(LOJA, modo);
            const req = fn(tx.objectStore(LOJA));
            tx.oncomplete = () => resolve(req?.result as T | undefined);
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error('Transação IndexedDB cancelada'));
        });
    } finally { db.close(); }
};

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const hashBlob = async (blob: Blob) => hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));

/** Valida o arquivo completo antes de guardá-lo ou gerar a prévia. */
export async function arquivoIntegro(blob: Blob, tamanho: number, hash: string) {
    return blob instanceof Blob && blob.size === tamanho && await hashBlob(blob) === hash;
}

/** Canal experimental para uma sala; requer um Y.Doc e o sinalizador y-webrtc. */
export function criarCanalFiguras({ doc, sala, urlSinalizacao, aoAtualizar = () => {} }: {
    doc: Y.Doc;
    sala: string;
    urlSinalizacao: string;
    aoAtualizar?: (evento: EventoCanal) => void;
}) {
    if (!doc || !sala || !urlSinalizacao) throw new Error('doc, sala e urlSinalizacao são obrigatórios');
    const refs = doc.getMap<Omit<ItemFigura, 'blob'>>('figuras');
    const id = crypto.randomUUID();
    const topico = `${sala}:figuras`;
    const ws = new WebSocket(urlSinalizacao);
    const peers = new Map<string, EstadoPar>();
    const recebimentos = new Map<string, Recebimento>();
    const pedidosPendentes = new Map<string, PedidoPendente>();
    let anuncio: ReturnType<typeof setInterval> | null = null;
    const aoMudarRefs = () => emitir('referencias', { figuras: [...refs.entries()] });

    function emitir(tipo: string, dados: Record<string, unknown> = {}) {
      return aoAtualizar({ tipo, ...dados });
    }
    const diagnostico = (evento: string, dados: Record<string, unknown> = {}) => emitir('diagnostico', {
        instante: new Date().toISOString(), evento, ...dados,
    });
    const publicarSinal = (data: Record<string, unknown>) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'publish', topic: topico, data }));
    };
    const enviar = (pc: { dc?: RTCDataChannel | null }, msg: unknown) => {
        if (pc.dc?.readyState !== 'open') return false;
        pc.dc.send(JSON.stringify(msg));
        return true;
    };
    const despacharPedido = (hash: string) => {
        const pedido = pedidosPendentes.get(hash);
        if (!pedido || pedido.parAtivo) return;
        const proximo = [...peers.entries()].find(([peerId, estado]) =>
            estado.dc?.readyState === 'open' && !pedido.paresTentados.has(peerId));
        if (!proximo) {
            diagnostico('pedido-aguardando-par', { hash, paresTentados: [...pedido.paresTentados] });
            emitir('aguardando-par', { hash });
            return;
        }
        const [peerId, estado] = proximo;
        pedido.parAtivo = peerId;
        pedido.timer = setTimeout(() => {
            if (pedidosPendentes.get(hash) !== pedido || pedido.parAtivo !== peerId) return;
            pedido.parAtivo = null;
            pedido.paresTentados.add(peerId);
            diagnostico('pedido-timeout-par', { peerId, hash, timeoutMs: 5000 });
            despacharPedido(hash);
        }, 5000);
        if (!enviar(estado, { tipo: 'pedir', hash })) {
            clearTimeout(pedido.timer!);
            pedido.parAtivo = null;
            pedido.paresTentados.add(peerId);
            return despacharPedido(hash);
        }
        diagnostico('pedido-enviado', { hash, peerId, paresTentados: [...pedido.paresTentados] });
    };
    const novaConexao = (peerId: string) => {
        if (peers.has(peerId)) return peers.get(peerId)!;
        const pc = new RTCPeerConnection({ iceServers: [] });
        const estado: EstadoPar = { pc, dc: null, candidatos: [] };
        peers.set(peerId, estado);
        pc.onicecandidate = (ev) => ev.candidate && publicarSinal({ app: 'figuras', from: id, to: peerId, candidate: ev.candidate });
        pc.onconnectionstatechange = () => {
            emitir('conexao', { peerId, estado: pc.connectionState });
            diagnostico('estado-conexao', { peerId, estado: pc.connectionState });
        };
        const configurarCanal = (dc: RTCDataChannel) => {
            estado.dc = dc;
            dc.binaryType = 'arraybuffer';
            dc.bufferedAmountLowThreshold = LIMITE_BUFFER / 2;
            dc.onopen = () => {
                emitir('canal', { peerId, aberto: true });
                diagnostico('canal-aberto', { peerId });
                for (const hash of pedidosPendentes.keys()) despacharPedido(hash);
            };
            dc.onclose = () => {
                emitir('canal', { peerId, aberto: false });
                diagnostico('canal-fechado', { peerId });
                for (const [hash, pedido] of pedidosPendentes) {
                    if (pedido.parAtivo !== peerId) continue;
                    clearTimeout(pedido.timer!);
                    pedido.parAtivo = null;
                    pedido.paresTentados.add(peerId);
                    despacharPedido(hash);
                }
            };
            dc.onerror = (ev) => diagnostico('erro-canal', { peerId, mensagem: (ev as RTCErrorEvent).error?.message || 'erro no RTCDataChannel' });
            dc.onmessage = (ev) => receber(peerId, ev.data).catch((erro) => {
                diagnostico('erro-recebimento', { peerId, mensagem: (erro as Error).message, pilha: (erro as Error).stack });
                emitir('erro', { mensagem: `Falha ao processar mensagem do par: ${(erro as Error).message}` });
            });
        };
        pc.ondatachannel = (ev) => configurarCanal(ev.channel);
        if (id < peerId) configurarCanal(pc.createDataChannel('artbook-figuras', { ordered: true }));
        return estado;
    };

    const esperarBuffer = (dc: RTCDataChannel) => dc.bufferedAmount <= LIMITE_BUFFER ? Promise.resolve() : new Promise<void>((resolve) => {
        dc.addEventListener('bufferedamountlow', () => resolve(), { once: true });
    });

    async function receber(peerId: string, dados: string | ArrayBuffer | Blob) {
        if (typeof dados === 'string') {
            let msg;
            try { msg = JSON.parse(dados); } catch (erro) {
                diagnostico('mensagem-invalida', { peerId, mensagem: (erro as Error).message });
                return;
            }
            const estado = peers.get(peerId);
            if (msg.tipo === 'pedir') {
                const item = await transacao<ItemFigura>('readonly', (store) => store.get(msg.hash));
                if (!item || !estado?.dc) {
                    diagnostico('figura-indisponivel-no-par', { peerId, hash: msg.hash });
                    return enviar(estado || {}, { tipo: 'indisponivel', hash: msg.hash });
                }
                diagnostico('envio-iniciado', { peerId, hash: item.hash, bytes: item.blob.size });
                enviar(estado, { tipo: 'inicio', hash: item.hash, nome: item.nome, mime: item.mime, tamanho: item.blob.size });
                for (let offset = 0; offset < item.blob.size; offset += TAMANHO_PARTE) {
                    await esperarBuffer(estado.dc);
                    estado.dc.send(await item.blob.slice(offset, offset + TAMANHO_PARTE).arrayBuffer());
                    const enviado = Math.min(offset + TAMANHO_PARTE, item.blob.size);
                    emitir('progresso-envio', { hash: item.hash, enviado, total: item.blob.size });
                    diagnostico('progresso-envio', { peerId, hash: item.hash, enviado, total: item.blob.size, bufferCanal: estado.dc.bufferedAmount });
                }
                enviar(estado, { tipo: 'fim', hash: item.hash });
                diagnostico('envio-finalizado', { peerId, hash: item.hash, bytes: item.blob.size });
            } else if (msg.tipo === 'inicio') {
                if (!Number.isSafeInteger(msg.tamanho) || msg.tamanho < 0 || msg.tamanho > MAX_BYTES || !/^[\da-f]{64}$/i.test(msg.hash || '')) {
                    diagnostico('inicio-rejeitado', { peerId, hash: msg.hash, bytes: msg.tamanho, maxBytes: MAX_BYTES });
                    return enviar(estado || {}, { tipo: 'erro', hash: msg.hash, mensagem: `Metadados inválidos ou arquivo acima de ${MAX_BYTES} bytes` });
                }
                const anterior = recebimentos.get(peerId);
                if (anterior) diagnostico('recebimento-substituido', { peerId, hash: anterior.hash, bytesRecebidos: anterior.recebido });
                const pedido = pedidosPendentes.get(msg.hash);
                if (pedido) {
                    clearTimeout(pedido.timer!);
                    pedido.timer = null;
                    pedido.parAtivo = peerId;
                }
                recebimentos.set(peerId, { ...msg, partes: [] as ArrayBuffer[], recebido: 0, iniciadoEm: performance.now() } as Recebimento);
                diagnostico('recebimento-iniciado', { peerId, hash: msg.hash, bytes: msg.tamanho, maxBytes: MAX_BYTES });
                emitir('progresso-recebimento', { hash: msg.hash, recebido: 0, total: msg.tamanho });
            } else if (msg.tipo === 'fim') {
                const item = recebimentos.get(peerId);
                if (!item || item.hash !== msg.hash) return;
                recebimentos.delete(peerId);
                const blob = new Blob(item.partes, { type: item.mime || 'application/octet-stream' });
                if (!(await arquivoIntegro(blob, item.tamanho, item.hash))) {
                    diagnostico('integridade-rejeitada', { peerId, hash: item.hash, bytesRecebidos: item.recebido, bytesEsperados: item.tamanho });
                    const pedido = pedidosPendentes.get(item.hash);
                    if (pedido) {
                        clearTimeout(pedido.timer!);
                        pedido.parAtivo = null;
                        pedido.paresTentados.add(peerId);
                        despacharPedido(item.hash);
                    }
                    emitir('erro', { mensagem: 'Tamanho ou SHA-256 divergente; arquivo descartado', hash: item.hash });
                    return;
                }
                await transacao('readwrite', (store) => store.put({ hash: item.hash, nome: item.nome, mime: item.mime, blob }));
                const pedido = pedidosPendentes.get(item.hash);
                if (pedido) clearTimeout(pedido.timer!);
                pedidosPendentes.delete(item.hash);
                diagnostico('recebimento-finalizado', {
    peerId, hash: item.hash, bytes: blob.size,
    duracaoMs: Math.round(performance.now() - item.iniciadoEm),
    picoBuffersPartes: item.picoBuffersPartes || 0,
    picoEstimadoBytes: item.picoEstimadoBytes || 0,
    heapUsadoBytes: performance.memory?.usedJSHeapSize ?? null,
});
                emitir('recebida', { hash: item.hash, nome: item.nome, blob });
            } else if (msg.tipo === 'indisponivel') {
                diagnostico('par-sem-copia-local', { peerId, hash: msg.hash });
                const pedido = pedidosPendentes.get(msg.hash);
                if (pedido) {
                    clearTimeout(pedido.timer!);
                    pedido.parAtivo = null;
                    pedido.paresTentados.add(peerId);
                    despacharPedido(msg.hash);
                }
            } else if (msg.tipo === 'erro') {
                diagnostico('erro-remoto', { peerId, mensagem: msg.mensagem });
                emitir('erro', { mensagem: msg.mensagem });
                const pedido = pedidosPendentes.get(msg.hash);
                if (pedido) {
                    clearTimeout(pedido.timer!);
                    pedido.parAtivo = null;
                    pedido.paresTentados.add(peerId);
                    despacharPedido(msg.hash);
                }
            }
            return;
        }
        const item = recebimentos.get(peerId);
        if (!item) return;
        const parte = dados instanceof ArrayBuffer ? dados : await dados.arrayBuffer();
        item.partes.push(parte);
        item.recebido += parte.byteLength;
        const bytesPartes = item.partes.reduce((soma, parteAtual) => soma + parteAtual.byteLength, 0);
        item.picoBuffersPartes = Math.max(item.picoBuffersPartes || 0, bytesPartes);
        // Estimativa conservadora: buffers de partes + Blob montado + cópia
        // arrayBuffer temporária usada no SHA-256 (aprox. 3x o tamanho final).
        item.picoEstimadoBytes = Math.max(item.picoEstimadoBytes || 0, bytesPartes * 3);
        if (item.recebido > item.tamanho || item.recebido > MAX_BYTES) {
            recebimentos.delete(peerId);
            diagnostico('recebimento-excedeu-limite', { peerId, hash: item.hash, recebido: item.recebido, anunciado: item.tamanho, maxBytes: MAX_BYTES });
            emitir('erro', { mensagem: 'Transferência excedeu o tamanho anunciado' });
            const pedido = pedidosPendentes.get(item.hash);
            if (pedido) {
                clearTimeout(pedido.timer!);
                pedido.parAtivo = null;
                pedido.paresTentados.add(peerId);
                despacharPedido(item.hash);
            }
            return;
        }
        emitir('progresso-recebimento', { hash: item.hash, recebido: item.recebido, total: item.tamanho });
        diagnostico('progresso-recebimento', {
    peerId, hash: item.hash, recebido: item.recebido, total: item.tamanho,
    picoBuffersPartes: item.picoBuffersPartes, picoEstimadoBytes: item.picoEstimadoBytes,
    heapUsadoBytes: performance.memory?.usedJSHeapSize ?? null,
});
    }

    ws.addEventListener('open', () => {
        diagnostico('sinalizacao-aberta', { topico });
        ws.send(JSON.stringify({ type: 'subscribe', topics: [topico] }));
        setTimeout(() => {
            publicarSinal({ app: 'figuras', from: id, hello: true });
            anuncio = setInterval(() => publicarSinal({ app: 'figuras', from: id, hello: true }), 2500);
        }, 100);
    });
    ws.addEventListener('error', () => {
        diagnostico('erro-sinalizacao', { url: urlSinalizacao, estado: ws.readyState });
        emitir('erro', { mensagem: 'Falha no WebSocket de sinalização; consulte o diagnóstico JSONL.' });
    });
    ws.addEventListener('close', (ev) => {
        diagnostico('sinalizacao-fechada', { codigo: ev.code, motivo: ev.reason, limpa: ev.wasClean });
    });
    ws.addEventListener('message', async (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch (erro) {
            diagnostico('sinalizacao-mensagem-invalida', { mensagem: (erro as Error).message });
            return;
        }
        const dado = msg.data;
        if (msg.type !== 'publish' || msg.topic !== topico || dado?.app !== 'figuras' || dado.from === id) return;
        const estado = novaConexao(dado.from);
        if (dado.hello && id < dado.from && estado.pc.signalingState === 'stable'
            && ['new', 'disconnected', 'failed'].includes(estado.pc.connectionState)) {
            try {
                const offer = await estado.pc.createOffer();
                await estado.pc.setLocalDescription(offer);
                publicarSinal({ app: 'figuras', from: id, to: dado.from, sdp: estado.pc.localDescription });
            } catch (erro) { diagnostico('erro-negociacao', { peerId: dado.from, mensagem: (erro as Error).message, pilha: (erro as Error).stack }); }
        } else if (dado.to === id && dado.sdp) {
            try {
                await estado.pc.setRemoteDescription(dado.sdp);
                if (dado.sdp.type === 'offer') {
                    const answer = await estado.pc.createAnswer();
                    await estado.pc.setLocalDescription(answer);
                    publicarSinal({ app: 'figuras', from: id, to: dado.from, sdp: estado.pc.localDescription });
                }
                for (const c of estado.candidatos.splice(0)) await estado.pc.addIceCandidate(c);
            } catch (erro) { diagnostico('erro-negociacao', { peerId: dado.from, mensagem: (erro as Error).message, pilha: (erro as Error).stack }); }
        } else if (dado.to === id && dado.candidate) {
            try {
                if (estado.pc.remoteDescription) await estado.pc.addIceCandidate(dado.candidate);
                else estado.candidatos.push(dado.candidate);
            } catch (erro) { diagnostico('erro-ice', { peerId: dado.from, mensagem: (erro as Error).message }); }
        }
    });
    refs.observe(aoMudarRefs);

    return {
        referencias: refs,
        conexoes: () => [...peers.values()].filter(({ dc }) => dc?.readyState === 'open').length,
        async publicarFigura(arquivo: Blob & { name?: string }) {
            if (!(arquivo instanceof Blob) || arquivo.size > MAX_BYTES) throw new Error(`Escolha um arquivo de até ${MAX_BYTES} bytes`);
            diagnostico('publicacao-iniciada', { nome: arquivo.name || 'figura', bytes: arquivo.size, heapUsadoBytes: performance.memory?.usedJSHeapSize ?? null });
            const hash = await hashBlob(arquivo);
            const meta = { hash, nome: arquivo.name || 'figura', mime: arquivo.type || 'application/octet-stream', tamanho: arquivo.size };
            await transacao('readwrite', (store) => store.put({ ...meta, blob: arquivo }));
            refs.set(hash, meta);
            emitir('local', { ...meta, blob: arquivo });
            diagnostico('publicacao-concluida', { hash, bytes: arquivo.size });
            return meta;
        },
        async solicitarFigura(hash: string) {
            const local = await transacao<ItemFigura>('readonly', (store) => store.get(hash));
            if (local) { emitir('local', { ...local, blob: local.blob }); return local.blob; }
            if (!pedidosPendentes.has(hash)) pedidosPendentes.set(hash, { paresTentados: new Set(), parAtivo: null, timer: null });
            despacharPedido(hash);
            return null;
        },
        async obterLocal(hash: string) { return (await transacao<ItemFigura>('readonly', (store) => store.get(hash)))?.blob || null; },
        async fechar() {
            if (anuncio) clearInterval(anuncio);
            refs.unobserve(aoMudarRefs);
            peers.forEach(({ pc }) => pc.close());
            peers.clear();
            if (ws.readyState < WebSocket.CLOSING) ws.close();
        },
    };
}

export const LIMITE_FIGURA_BYTES = MAX_BYTES;
