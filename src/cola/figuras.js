// Protótipo isolado de mídia P2P. Os metadados vão ao Y.Doc; os bytes ficam
// no IndexedDB local e passam por um RTCDataChannel dedicado.
const BANCO = 'artbook-midia';
const LOJA = 'figuras';
const MAX_BYTES = 40 * 1024 * 1024;
const TAMANHO_PARTE = 48 * 1024;
const LIMITE_BUFFER = 256 * 1024;

const abrirBanco = () => new Promise((resolve, reject) => {
    const req = indexedDB.open(BANCO, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(LOJA, { keyPath: 'hash' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
});

const transacao = async (modo, fn) => {
    const db = await abrirBanco();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(LOJA, modo);
            const req = fn(tx.objectStore(LOJA));
            tx.oncomplete = () => resolve(req?.result);
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error('Transação IndexedDB cancelada'));
        });
    } finally { db.close(); }
};

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const hashBlob = async (blob) => hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));

/** Valida o arquivo completo antes de guardá-lo ou gerar a prévia. */
export async function arquivoIntegro(blob, tamanho, hash) {
    return blob instanceof Blob && blob.size === tamanho && await hashBlob(blob) === hash;
}

/** Canal experimental para uma sala; requer um Y.Doc e o sinalizador y-webrtc. */
export function criarCanalFiguras({ doc, sala, urlSinalizacao, aoAtualizar = () => {} }) {
    if (!doc || !sala || !urlSinalizacao) throw new Error('doc, sala e urlSinalizacao são obrigatórios');
    const refs = doc.getMap('figuras');
    const id = crypto.randomUUID();
    const topico = `${sala}:figuras`;
    const ws = new WebSocket(urlSinalizacao);
    const peers = new Map();
    const recebimentos = new Map();
    let anuncio = null;
    const aoMudarRefs = () => emitir('referencias', { figuras: [...refs.entries()] });

    const emitir = (tipo, dados = {}) => aoAtualizar({ tipo, ...dados });
    const publicarSinal = (data) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'publish', topic: topico, data }));
    };
    const enviar = (pc, msg) => {
        if (pc.dc?.readyState === 'open') pc.dc.send(JSON.stringify(msg));
    };
    const novaConexao = (peerId) => {
        if (peers.has(peerId)) return peers.get(peerId);
        const pc = new RTCPeerConnection({ iceServers: [] });
        const estado = { pc, dc: null, candidatos: [] };
        peers.set(peerId, estado);
        pc.onicecandidate = (ev) => ev.candidate && publicarSinal({ app: 'figuras', from: id, to: peerId, candidate: ev.candidate });
        pc.onconnectionstatechange = () => emitir('conexao', { peerId, estado: pc.connectionState });
        const configurarCanal = (dc) => {
            estado.dc = dc;
            dc.binaryType = 'arraybuffer';
            dc.bufferedAmountLowThreshold = LIMITE_BUFFER / 2;
            dc.onopen = () => emitir('canal', { peerId, aberto: true });
            dc.onclose = () => emitir('canal', { peerId, aberto: false });
            dc.onmessage = (ev) => receber(peerId, ev.data);
        };
        pc.ondatachannel = (ev) => configurarCanal(ev.channel);
        if (id < peerId) configurarCanal(pc.createDataChannel('artbook-figuras', { ordered: true }));
        return estado;
    };

    const esperarBuffer = (dc) => dc.bufferedAmount <= LIMITE_BUFFER ? Promise.resolve() : new Promise((resolve) => {
        dc.addEventListener('bufferedamountlow', resolve, { once: true });
    });

    const receber = async (peerId, dados) => {
        if (typeof dados === 'string') {
            let msg;
            try { msg = JSON.parse(dados); } catch { return; }
            const estado = peers.get(peerId);
            if (msg.tipo === 'pedir') {
                const item = await transacao('readonly', (store) => store.get(msg.hash));
                if (!item || !estado?.dc) return enviar(estado || {}, { tipo: 'indisponivel', hash: msg.hash });
                enviar(estado, { tipo: 'inicio', hash: item.hash, nome: item.nome, mime: item.mime, tamanho: item.blob.size });
                for (let offset = 0; offset < item.blob.size; offset += TAMANHO_PARTE) {
                    await esperarBuffer(estado.dc);
                    estado.dc.send(await item.blob.slice(offset, offset + TAMANHO_PARTE).arrayBuffer());
                    emitir('progresso-envio', { hash: item.hash, enviado: Math.min(offset + TAMANHO_PARTE, item.blob.size), total: item.blob.size });
                }
                enviar(estado, { tipo: 'fim', hash: item.hash });
            } else if (msg.tipo === 'inicio') {
                if (msg.tamanho > MAX_BYTES) return enviar(estado, { tipo: 'erro', mensagem: `Arquivo excede ${MAX_BYTES} bytes` });
                recebimentos.set(peerId, { ...msg, partes: [], recebido: 0 });
                emitir('progresso-recebimento', { hash: msg.hash, recebido: 0, total: msg.tamanho });
            } else if (msg.tipo === 'fim') {
                const item = recebimentos.get(peerId);
                if (!item || item.hash !== msg.hash) return;
                recebimentos.delete(peerId);
                const blob = new Blob(item.partes, { type: item.mime || 'application/octet-stream' });
                if (!(await arquivoIntegro(blob, item.tamanho, item.hash))) {
                    emitir('erro', { mensagem: 'Tamanho ou SHA-256 divergente; arquivo descartado', hash: item.hash });
                    return;
                }
                await transacao('readwrite', (store) => store.put({ hash: item.hash, nome: item.nome, mime: item.mime, blob }));
                emitir('recebida', { hash: item.hash, nome: item.nome, blob });
            } else if (msg.tipo === 'indisponivel') emitir('aguardando-par', { hash: msg.hash });
            else if (msg.tipo === 'erro') emitir('erro', { mensagem: msg.mensagem });
            return;
        }
        const item = recebimentos.get(peerId);
        if (!item) return;
        const parte = dados instanceof ArrayBuffer ? dados : await dados.arrayBuffer();
        item.partes.push(parte);
        item.recebido += parte.byteLength;
        if (item.recebido > item.tamanho || item.recebido > MAX_BYTES) {
            recebimentos.delete(peerId);
            emitir('erro', { mensagem: 'Transferência excedeu o tamanho anunciado' });
            return;
        }
        emitir('progresso-recebimento', { hash: item.hash, recebido: item.recebido, total: item.tamanho });
    };

    ws.addEventListener('open', () => {
        ws.send(JSON.stringify({ type: 'subscribe', topics: [topico] }));
        setTimeout(() => {
            publicarSinal({ app: 'figuras', from: id, hello: true });
            anuncio = setInterval(() => publicarSinal({ app: 'figuras', from: id, hello: true }), 2500);
        }, 100);
    });
    ws.addEventListener('message', async (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        const dado = msg.data;
        if (msg.type !== 'publish' || msg.topic !== topico || dado?.app !== 'figuras' || dado.from === id) return;
        const estado = novaConexao(dado.from);
        if (dado.hello && id < dado.from && estado.pc.signalingState === 'stable') {
            const offer = await estado.pc.createOffer();
            await estado.pc.setLocalDescription(offer);
            publicarSinal({ app: 'figuras', from: id, to: dado.from, sdp: estado.pc.localDescription });
        } else if (dado.to === id && dado.sdp) {
            await estado.pc.setRemoteDescription(dado.sdp);
            if (dado.sdp.type === 'offer') {
                const answer = await estado.pc.createAnswer();
                await estado.pc.setLocalDescription(answer);
                publicarSinal({ app: 'figuras', from: id, to: dado.from, sdp: estado.pc.localDescription });
            }
            for (const c of estado.candidatos.splice(0)) await estado.pc.addIceCandidate(c);
        } else if (dado.to === id && dado.candidate) {
            if (estado.pc.remoteDescription) await estado.pc.addIceCandidate(dado.candidate);
            else estado.candidatos.push(dado.candidate);
        }
    });
    refs.observe(aoMudarRefs);

    return {
        referencias: refs,
        async publicarFigura(arquivo) {
            if (!(arquivo instanceof Blob) || arquivo.size > MAX_BYTES) throw new Error(`Escolha um arquivo de até ${MAX_BYTES} bytes`);
            const hash = await hashBlob(arquivo);
            const meta = { hash, nome: arquivo.name || 'figura', mime: arquivo.type || 'application/octet-stream', tamanho: arquivo.size };
            await transacao('readwrite', (store) => store.put({ ...meta, blob: arquivo }));
            refs.set(hash, meta);
            emitir('local', { ...meta, blob: arquivo });
            return meta;
        },
        async solicitarFigura(hash) {
            const local = await transacao('readonly', (store) => store.get(hash));
            if (local) { emitir('local', { ...local, blob: local.blob }); return local.blob; }
            const par = [...peers.values()].find((p) => p.dc?.readyState === 'open');
            if (!par) { emitir('aguardando-par', { hash }); return null; }
            enviar(par, { tipo: 'pedir', hash });
            return null;
        },
        async obterLocal(hash) { return (await transacao('readonly', (store) => store.get(hash)))?.blob || null; },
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
