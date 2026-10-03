import { entrarNaSala } from '../src/cola/sala.js';
import { criarCanalFiguras, LIMITE_FIGURA_BYTES } from '../src/cola/figuras.js';
import { Y } from '../vendor/cola/cola.mjs';

const $ = (seletor) => document.querySelector(seletor);
const logEl = $('#log');
const lista = $('#figuras');
window.__diagnosticosFiguras = [];
let sessao = null;
let canal = null;
const urls = new Map();

function log(mensagem) {
    const hora = new Date().toLocaleTimeString();
    logEl.textContent = `[${hora}] ${mensagem}\n${logEl.textContent}`;
}

function mostrarImagem(hash, nome, blob) {
    const item = lista.querySelector(`[data-hash="${hash}"]`);
    if (!item) return;
    if (urls.has(hash)) URL.revokeObjectURL(urls.get(hash));
    const url = URL.createObjectURL(blob);
    urls.set(hash, url);
    item.querySelector('.estado').textContent = `Disponível neste navegador · ${blob.size.toLocaleString()} bytes`;
    if (blob.type.startsWith('image/')) {
        const img = document.createElement('img');
        img.alt = nome;
        img.src = url;
        item.querySelector('.previa').replaceChildren(img);
    }
}

function atualizarReferencias(refs) {
    const anteriores = new Map([...lista.children].map((li) => [li.dataset.hash, li]));
    const fragmento = document.createDocumentFragment();
    for (const [hash, meta] of refs) {
        let li = anteriores.get(hash);
        if (!li) {
            li = document.createElement('li');
            li.dataset.hash = hash;
            const titulo = document.createElement('strong');
            titulo.textContent = `${meta.nome} (${meta.tamanho.toLocaleString()} bytes)`;
            const codigo = document.createElement('code');
            codigo.textContent = hash;
            const estado = document.createElement('p');
            estado.className = 'estado';
            estado.textContent = 'Referência recebida; bytes ainda não solicitados.';
            const previa = document.createElement('div');
            previa.className = 'previa';
            const pedir = document.createElement('button');
            pedir.textContent = 'Solicitar ao par';
            pedir.addEventListener('click', () => canal?.solicitarFigura(hash).catch((e) => log(e.message)));
            li.append(titulo, document.createElement('br'), codigo, estado, pedir, previa);
        }
        fragmento.append(li);
        anteriores.delete(hash);
    }
    lista.replaceChildren(fragmento);
    for (const hash of anteriores.keys()) {
        if (urls.has(hash)) URL.revokeObjectURL(urls.get(hash));
        urls.delete(hash);
    }
}

function aoAtualizar(evento) {
    if (evento.tipo === 'diagnostico') {
        window.__diagnosticosFiguras.push(evento);
        if (['erro-recebimento', 'erro-negociacao', 'erro-ice', 'mensagem-invalida', 'sinalizacao-mensagem-invalida'].includes(evento.evento)
            || evento.evento.includes('rejeitado') || evento.evento.includes('excedeu')) {
            console.error('[cola-figuras]', evento);
        }
    } else if (evento.tipo === 'referencias') atualizarReferencias(evento.figuras);
    else if (evento.tipo === 'local' || evento.tipo === 'recebida') {
        const nome = evento.nome || 'figura';
        mostrarImagem(evento.hash, nome, evento.blob);
        log(`${evento.tipo === 'local' ? 'Guardada localmente' : 'Recebida e conferida'}: ${nome}`);
    } else if (evento.tipo === 'progresso-recebimento') {
        const pct = evento.total ? Math.floor(evento.recebido * 100 / evento.total) : 100;
        log(`Recebendo ${evento.hash.slice(0, 12)}… ${pct}% (${evento.recebido}/${evento.total})`);
    } else if (evento.tipo === 'progresso-envio') {
        const pct = evento.total ? Math.floor(evento.enviado * 100 / evento.total) : 100;
        log(`Enviando ${evento.hash.slice(0, 12)}… ${pct}%`);
    } else if (evento.tipo === 'aguardando-par') {
        const item = lista.querySelector(`[data-hash="${evento.hash}"]`);
        if (item) item.querySelector('.estado').textContent = 'Aguardando transferência; a figura ainda não está neste navegador.';
        log(`Aguardando um par com a figura ${evento.hash.slice(0, 12)}…`);
    }
    else if (evento.tipo === 'canal' && evento.aberto) log('Canal WebRTC de figuras pronto.');
    else if (evento.tipo === 'conexao') log(`WebRTC: ${evento.estado}`);
    else if (evento.tipo === 'erro') log(`ERRO: ${evento.mensagem}`);
}

$('#baixar-diagnostico').addEventListener('click', () => {
    const linhas = window.__diagnosticosFiguras.map((evento) => JSON.stringify(evento)).join('\n');
    const blob = new Blob([linhas ? `${linhas}\n` : ''], { type: 'application/x-ndjson' });
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: 'diagnostico-cola-figuras.jsonl' });
    link.click();
    URL.revokeObjectURL(url);
});

$('#entrar').addEventListener('click', async () => {
    $('#entrar').disabled = true;
    try {
        sessao = await entrarNaSala({
            projetoId: 'laboratorio-figuras',
            sala: $('#sala').value.trim(),
            urlSinalizacao: $('#sinalizacao').value.trim(),
            usarIndexeddb: true,
            identidade: { nome: 'laboratório' },
        });
        canal = criarCanalFiguras({ doc: sessao.doc, sala: sessao.nome, urlSinalizacao: sessao.urlSinalizacao, aoAtualizar });
        window.__tamanhoEstadoYjs = () => Y.encodeStateAsUpdate(sessao.doc).byteLength;
        $('#sair').disabled = false;
        $('#arquivo').disabled = false;
        const refs = [...canal.referencias.entries()];
        atualizarReferencias(refs);
        for (const [hash, meta] of refs) {
            canal.obterLocal(hash).then((blob) => blob && mostrarImagem(hash, meta.nome, blob));
        }
        log(`Na sala ${sessao.nome}. Limite por figura: ${LIMITE_FIGURA_BYTES / 1024 / 1024} MiB.`);
    } catch (erro) {
        log(`Não foi possível entrar: ${erro.message}`);
        $('#entrar').disabled = false;
    }
});

$('#arquivo').addEventListener('change', async (ev) => {
    const arquivo = ev.target.files?.[0];
    if (!arquivo || !canal) return;
    try {
        const meta = await canal.publicarFigura(arquivo);
        log(`Anunciada ${meta.nome} · ${meta.hash} · ${meta.tamanho} bytes.`);
    } catch (erro) { log(`Falha ao guardar: ${erro.message}`); }
    ev.target.value = '';
});

$('#sair').addEventListener('click', async () => {
    await canal?.fechar();
    await sessao?.sair();
    canal = null;
    sessao = null;
    $('#entrar').disabled = false;
    $('#sair').disabled = true;
    $('#arquivo').disabled = true;
    log('Saiu da sala.');
});

window.addEventListener('beforeunload', () => {
    canal?.fechar();
    sessao?.sair();
    urls.forEach((url) => URL.revokeObjectURL(url));
});
