import test from 'node:test';
import assert from 'node:assert/strict';
import { paraNDJSON } from '../projeto.mts';
import { decidirRecarga } from './recarregar.mts';

let proximo = 0;
const contexto = (perfil = 'artbook') => ({ perfil, novoId: () => `b${String(++proximo).padStart(8, '0')}` });

test('arquivo válido é aberto diretamente', () => {
  const texto = paraNDJSON({ blocks: [{ id: 'p1', tipo: 'paragrafo', dados: { texto: 'texto válido' } }] });
  const resultado = decidirRecarga(texto, contexto());
  assert.equal(resultado.tipo, 'direto');
  if (resultado.tipo === 'direto') assert.equal(resultado.doc.blocks[0].id, 'p1');
});

test('arquivo recuperável repara id ausente e alias de tipo', () => {
  const texto = [
    JSON.stringify({ f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} }),
    JSON.stringify({ tipo: 'paragrafo', dados: { texto: 'novo' } }),
    JSON.stringify({ id: 'p2', tipo: 'paragraph', dados: { texto: 'existente' } }),
  ].join('\n');
  const resultado = decidirRecarga(texto, contexto());
  assert.equal(resultado.tipo, 'reparo');
  if (resultado.tipo === 'reparo') {
    assert.equal(resultado.blocos.length, 2);
    assert.ok(resultado.reparos.some(({ codigo }) => codigo === 'N4-id-ausente'));
    assert.ok(resultado.reparos.some(({ codigo }) => codigo === 'N2-alias'));
  }
});

test('arquivo cortado falha com X7 e instrução acionável', () => {
  const resultado = decidirRecarga('{"id":"p1","tipo":"paragrafo","dados":{"texto":"cortado"', contexto());
  assert.equal(resultado.tipo, 'falha');
  if (resultado.tipo === 'falha') {
    const truncado = resultado.problemas.find(({ codigo }) => codigo === 'cortada');
    assert.ok(truncado);
    assert.ok(truncado.paraIA);
  }
});

test('arquivo irrecuperável não oferece substituição e preserva o documento atual', () => {
  const documentoAtual = Object.freeze({
    literal: false,
    nocite: false,
    estilo: Object.freeze({ id: 'artbook', versao: 1 }),
    metadadosAcademicos: Object.freeze({ titulo: 'Rascunho atual' }),
    blocks: Object.freeze([
      Object.freeze({ id: 'atual-1', tipo: 'paragrafo', dados: Object.freeze({ texto: 'conteúdo salvo na tela' }) }),
    ]),
  });
  const snapshot = structuredClone(documentoAtual);
  const textoIrrecuperavel = [
    JSON.stringify({ f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} }),
    JSON.stringify({ id: 'ruim-1', tipo: 'tipo-que-nao-existe', dados: {} }),
  ].join('\n');

  const resultado = decidirRecarga(textoIrrecuperavel, contexto());

  assert.equal(resultado.tipo, 'falha');
  assert.equal('doc' in resultado, false);
  assert.equal('blocos' in resultado, false);
  assert.strictEqual(documentoAtual.blocks[0].dados.texto, 'conteúdo salvo na tela');
  assert.deepEqual(documentoAtual, snapshot);
});

test('cabeçalho de outro perfil gera N13 sem alterar o perfil do documento', () => {
  const texto = [
    JSON.stringify({ f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'tg-ita', versao: 1 }, m: {} }),
    JSON.stringify({ id: 'p1', tipo: 'paragrafo', dados: { texto: 'texto' } }),
  ].join('\n');
  const resultado = decidirRecarga(texto, contexto('artbook'));
  assert.equal(resultado.tipo, 'reparo');
  if (resultado.tipo === 'reparo') {
    assert.ok(resultado.avisos.some(({ codigo }) => codigo === 'N13-perfil-ignorado'));
    assert.equal(resultado.blocos[0].tipo, 'paragrafo');
  }
});
