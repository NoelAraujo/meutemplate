import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, tipoPorNome } from '../blocks/catalogo.mts';
import { montarInstrucoes, VERSAO_INSTRUCOES } from './instrucoes.mts';

const texto = montarInstrucoes();

test('instruções v2 definem resposta NDJSON e edição segura do projeto local', () => {
  assert.equal(VERSAO_INSTRUCOES, 'instrucoes v2');
  assert.ok(texto.startsWith('instrucoes v2'));
  assert.match(texto, /somente com NDJSON/);
  assert.match(texto, /um objeto JSON por linha/);
  assert.match(texto, /sem cercas Markdown/);
  assert.match(texto, /Mantenha\s+o id de cada bloco que continuar/);
  assert.match(texto, /ids que não aparecerem\s+serão tratados como remoções/);
});

test('instruções listam todos os marcadores inline implementados pelo editor', () => {
  for (const marcador of [
    '**', '*', '`', '==', '__', '~~', '~nota~', '$', '$$',
    '\\cite', '\\citeonline', '\\ref', '\\eqref',
  ]) {
    assert.ok(texto.includes(marcador), `marcador ausente: ${marcador}`);
  }
});

test('nomes de tipos citados entre crases pertencem ao catálogo', () => {
  const nomesEmCrases = [...texto.matchAll(/`([^`]+)`/g)].map(([, nome]) => nome);
  assert.ok(CATALOGO.length > 0);
  for (const nome of nomesEmCrases) {
    assert.ok(tipoPorNome(nome), `tipo fora do catálogo: ${nome}`);
  }
});
