import test from 'node:test';
import assert from 'node:assert/strict';
import { criarGravador, escolherMime, formatarTempo } from './audio-comentario.mts';
import { anexarAudio } from '../revisoes/modelo.mts';

function montar({ mimes = ['audio/webm'], falha = null, bytes = 3 } = {}) {
  const trilhas = [{ parada: 0, stop() { this.parada++; } }, { parada: 0, stop() { this.parada++; } }];
  const stream = { getTracks: () => trilhas };
  let relogio = 0;
  const tiques = [];
  class MR {
    static isTypeSupported(m) { return mimes.includes(m); }
    constructor(s, o) { this.opts = o; this.mimeType = o?.mimeType ?? ''; MR.ultimo = this; }
    start() {}
    stop() { this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)], { type: this.mimeType }) }); this.onstop?.(); }
  }
  const eventos = { fim: [], erro: [], tick: [] };
  const g = criarGravador({
    getUserMedia: async () => { if (falha) throw Object.assign(new Error('x'), { name: falha }); return stream; },
    MediaRecorder: MR, agora: () => relogio, maxSeg: 40,
    aoTick: (r) => eventos.tick.push(r), aoFim: r => eventos.fim.push(r), aoErro: e => eventos.erro.push(e),
    setIntervalFn: f => { tiques.push(f); return tiques.length; }, clearIntervalFn: () => { tiques.length = 0; },
  });
  return { g, trilhas, eventos, tiques, MR, avancar: s => { relogio += s * 1000; } };
}
const espera = () => new Promise(r => setTimeout(r, 5));

test('grava, para, libera trilhas e produz resultado aceito por anexarAudio', async () => {
  const t = montar();
  assert.equal(await t.g.iniciar(), true);
  t.avancar(5);
  t.g.parar();
  await espera();
  assert.equal(t.eventos.fim.length, 1);
  const r = t.eventos.fim[0];
  assert.match(r.url, /^data:audio\/webm/);
  assert.equal(r.mime, 'audio/webm');
  assert.equal(r.duracaoSeg, 5);
  assert.ok(t.trilhas.every(x => x.parada === 1));
  assert.equal(anexarAudio({}, r).audio.duracaoSeg, 5);
});

test('para sozinho aos 40 s', async () => {
  const t = montar();
  await t.g.iniciar();
  t.avancar(39); t.tiques[0]();
  assert.equal(t.g.gravando, true);
  t.avancar(2); t.tiques[0]();
  await espera();
  assert.equal(t.eventos.fim.length, 1);
  assert.equal(t.eventos.fim[0].duracaoSeg, 40);
  assert.ok(t.trilhas.every(x => x.parada === 1));
  assert.equal(t.eventos.tick[0], 40);
});

test('permissão negada e sem microfone', async () => {
  let t = montar({ falha: 'NotAllowedError' });
  assert.equal(await t.g.iniciar(), false);
  assert.equal(t.eventos.erro[0].motivo, 'permissao');
  t = montar({ falha: 'NotFoundError' });
  await t.g.iniciar();
  assert.equal(t.eventos.erro[0].motivo, 'sem-microfone');
});

test('trilhas liberadas se o MediaRecorder falha ao construir', async () => {
  const trilhas = [{ n: 0, stop() { this.n++; } }];
  const g = criarGravador({
    getUserMedia: async () => ({ getTracks: () => trilhas }),
    MediaRecorder: class { constructor() { throw new Error('boom'); } },
    aoErro: () => {},
  });
  assert.equal(await g.iniciar(), false);
  assert.equal(trilhas[0].n, 1);
});

test('escolhe mime suportado e formata tempo', () => {
  assert.equal(escolherMime(montar({ mimes: ['audio/mp4'] }).MR), 'audio/mp4');
  assert.equal(escolherMime(montar({ mimes: [] }).MR), undefined);
  assert.equal(formatarTempo(40), '0:40');
});
