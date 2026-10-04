// filepath: web/src/ui/grupos.test.mjs
// Testes das seções do inspetor. Só o módulo puro: `grupos.js` monta HTML a
// partir de uma lista, sem DOM e sem registry.
//
//   node --test web/ui/grupos.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GRUPO,
  GRUPOS_ABERTOS_PADRAO,
  agrupar,
  agruparEmSecoes,
  grupoDaChave,
} from './grupos.ts';

const item = (chave: string) => ({ chave, html: `<campo:${chave}>` });

test('a chave decide a seção; o resto é conteúdo', () => {
  assert.equal(grupoDaChave('codigo'), GRUPO.CONTEUDO);
  assert.equal(grupoDaChave('legenda'), GRUPO.CONTEUDO);
  assert.equal(grupoDaChave('quebra'), GRUPO.APARENCIA);
  assert.equal(grupoDaChave('coluna'), GRUPO.APARENCIA);
  assert.equal(grupoDaChave('credito'), GRUPO.CREDITO);
  assert.equal(grupoDaChave('creditoPrograma'), GRUPO.CREDITO);
  assert.equal(grupoDaChave('etiqueta'), GRUPO.REFERENCIA);
  assert.equal(grupoDaChave('chave-nova-de-bloco-novo'), GRUPO.CONTEUDO);
});

test('agrupar mantém a ordem das seções e a ordem dentro delas', () => {
  const secoes = agrupar([item('credito'), item('codigo'), item('etiqueta'), item('quebra'), item('titulo')]);
  assert.deepEqual(secoes.map((s) => s.id), ['conteudo', 'aparencia', 'credito', 'referencia']);
  assert.deepEqual(secoes[0].itens.map((i) => i.chave), ['codigo', 'titulo']);
  assert.deepEqual(secoes[1].itens.map((i) => i.chave), ['quebra']);
  assert.deepEqual(secoes[2].itens.map((i) => i.chave), ['credito']);
});

test('seção vazia não entra', () => {
  const secoes = agrupar([item('codigo'), item('titulo')]);
  assert.equal(secoes.length, 1);
  assert.equal(secoes[0].id, GRUPO.CONTEUDO);
});

test('lista vazia não gera seção nenhuma', () => {
  assert.deepEqual(agrupar([]), []);
  assert.equal(agruparEmSecoes([], GRUPOS_ABERTOS_PADRAO), '');
});

test('com uma seção só, o corpo sai plano (sem cabeçalho)', () => {
  const html = agruparEmSecoes([item('codigo'), item('titulo')], GRUPOS_ABERTOS_PADRAO);
  assert.equal(html, '<campo:codigo><campo:titulo>');
  assert.ok(!html.includes('details'));
});

test('com mais de uma seção, cada uma vira um <details>', () => {
  const html = agruparEmSecoes([item('codigo'), item('credito')], GRUPOS_ABERTOS_PADRAO);
  assert.ok(html.includes('<details class="grupo-campos" data-grupo="conteudo" open>'));
  assert.ok(html.includes('<details class="grupo-campos" data-grupo="credito">'));
  assert.ok(html.includes('<summary>Conteúdo</summary>'));
  assert.ok(html.includes('<summary>Crédito</summary>'));
  assert.ok(html.includes('<div class="grupo-corpo"><campo:codigo></div>'));
});

test('a seção de conteúdo abre por padrão e as outras não', () => {
  const html = agruparEmSecoes([item('codigo'), item('credito'), item('etiqueta')], GRUPOS_ABERTOS_PADRAO);
  const abertas = [...html.matchAll(/data-grupo="([^"]+)"( open)?/g)]
    .filter((m) => m[2]).map((m) => m[1]);
  assert.deepEqual(abertas, [GRUPO.CONTEUDO]);
});

test('o que o usuário abriu manda, mesmo sem conteúdo', () => {
  const html = agruparEmSecoes([item('codigo'), item('credito')], new Set([GRUPO.CREDITO]));
  const abertas = [...html.matchAll(/data-grupo="([^"]+)"( open)?/g)]
    .filter((m) => m[2]).map((m) => m[1]);
  assert.deepEqual(abertas, [GRUPO.CREDITO]);
});

test('fechar tudo não deixa o painel vazio: a primeira volta a abrir', () => {
  const html = agruparEmSecoes([item('codigo'), item('credito')], new Set());
  const abertas = [...html.matchAll(/data-grupo="([^"]+)"( open)?/g)]
    .filter((m) => m[2]).map((m) => m[1]);
  assert.deepEqual(abertas, [GRUPO.CONTEUDO]);
});

test('bloco cujos campos não são de conteúdo abre a primeira seção que existe', () => {
  const html = agruparEmSecoes([item('etiqueta'), item('credito')], new Set());
  const abertas = [...html.matchAll(/data-grupo="([^"]+)"( open)?/g)]
    .filter((m) => m[2]).map((m) => m[1]);
  assert.deepEqual(abertas, [GRUPO.CREDITO]);
});

test('aceita Set ou array em `abertos`', () => {
  const comSet = agruparEmSecoes([item('codigo'), item('credito')], new Set([GRUPO.CREDITO]));
  const comArray = agruparEmSecoes([item('codigo'), item('credito')], [GRUPO.CREDITO]);
  assert.equal(comSet, comArray);
});
