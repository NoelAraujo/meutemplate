import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAVES_CORES, TEMAS_EDITOR, aparenciaPadrao, importarAparencia,
  lerAparenciaSalva, cssDaAparencia, temaDaPaleta,
} from './aparencia-editor-modelo.mts';

test('todos os temas sobrevivem ao JSON sem perder contraste, cores ou raios', () => {
  assert.equal(new Set(TEMAS_EDITOR.map(t => t.id)).size, TEMAS_EDITOR.length);
  for (const tema of TEMAS_EDITOR) {
    const estado = { version: 1, colors: tema.colors, cardRadius: 0, pageRadius: 16 };
    assert.deepEqual(importarAparencia(JSON.stringify(estado)), estado);
    assert.equal(temaDaPaleta(estado.colors), tema.id);
    assert.deepEqual(Object.keys(estado.colors).sort(), [...CHAVES_CORES].sort());
  }
});

test('paleta parcial preserva ajustes locais e não importa a cor do papel do mockup', () => {
  const anterior = { ...aparenciaPadrao(), cardRadius: 3, pageRadius: 0 };
  const next = importarAparencia({ colors: { accent: '#ABCDEF', paper: '#000000', ink: '#ffffff' } }, anterior);
  assert.equal(next.colors.accent, '#abcdef');
  assert.equal(next.colors.canvas, anterior.colors.canvas);
  assert.equal(next.cardRadius, 3);
  assert.equal(next.pageRadius, 0);
  assert.equal('paper' in next.colors, false);
  assert.equal('ink' in next.colors, false);
  assert.equal(anterior.colors.accent, '#5267d8');
});

test('rejeita entradas inválidas atomicamente, inclusive raios e versões', () => {
  const anterior = aparenciaPadrao();
  const original = structuredClone(anterior);
  for (const payload of [null, [], 'null', '{', { colors: {} }, { colors: [] }, { accent: 'red' }, { accent: '#fff' }, { accent: '#000000; color:red' }, { accent: '#000000', version: 2 }, ...[-1, 17, 2.5, '4', null].map(cardRadius => ({ colors: { accent: '#123456' }, cardRadius }))]) {
    assert.throws(() => importarAparencia(payload, anterior));
    assert.deepEqual(anterior, original);
  }
});

test('preferências corrompidas voltam ao padrão sem bloquear o boot', () => {
  assert.deepEqual(lerAparenciaSalva('{'), aparenciaPadrao());
  assert.deepEqual(lerAparenciaSalva(null), aparenciaPadrao());
});

test('CSS exportado contém só tokens da interface e raios da prévia', () => {
  const css = cssDaAparencia(aparenciaPadrao());
  assert.match(css, /--editor-accent: #5267d8;/);
  assert.match(css, /--editor-raio-paginas: 6px;/);
  assert.doesNotMatch(css, /--papel|--ink|--paper|\.papel|@page/);
});
