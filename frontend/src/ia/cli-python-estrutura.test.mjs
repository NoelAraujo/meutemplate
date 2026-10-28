// filepath: web/src/ia/cli-python-estrutura.test.mjs
// Operações estruturais simples: dividir o parágrafo pelas linhas em branco,
// juntar parágrafos consecutivos, converter linhas em lista e vincular/
// desvincular nota lateral. O conteúdo é preservado em todas elas.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';

const montar = (t, blocos) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-estrutura-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const documento = [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    ...blocos,
  ];
  writeFileSync(projeto, documento.map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  const run = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (resultado) => {
    assert.equal(resultado.stderr, '', resultado.stderr);
    return JSON.parse(resultado.stdout);
  };
  const blocos_agora = () => readFileSync(projeto, 'utf8').trimEnd().split('\n')
    .map((linha) => JSON.parse(linha)).slice(1);
  return { run, json, blocos_agora };
};

test('dividir um parágrafo pelas linhas em branco preserva o texto inteiro', (t) => {
  const { run, json, blocos_agora } = montar(t, [
    { i: 'cap', T: 'c', d: { numero: '', prefixo: '', titulo: 'Capítulo' } },
    { i: 'p1', T: 'p', d: { texto: 'Primeiro trecho.\n\nSegundo trecho.\n\nTerceiro.', _papel: 'enunciado' } },
    { i: 'nota', T: 'n', d: { titulo: '', corpo: 'Nota.', blocoLateral: 'p1' } },
  ]);
  const resultado = json(run('dividir', '--id', 'p1'));
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  const ids = resultado.operacoes[0].ids;
  assert.equal(ids.length, 3);
  assert.equal(ids[0], 'p1', 'a primeira parte mantém o ID');
  assert.deepEqual(resultado.operacoes[0].notasVinculadas, ['nota']);

  const textos = blocos_agora().filter((b) => b['T'] === 'p').map((b) => b['d']['texto']);
  assert.deepEqual(textos, ['Primeiro trecho.', 'Segundo trecho.', 'Terceiro.']);
  // A marcação do material acompanha as partes.
  assert.ok(blocos_agora().filter((b) => b['T'] === 'p')
    .every((b) => b['d']['_papel'] === 'enunciado'));

  // Sem linha em branco não há o que dividir.
  assert.equal(json(run('dividir', '--id', 'p1'))['erro'], 'nada_a_dividir');
});

test('juntar parágrafos consecutivos remapeia a nota do parágrafo removido', (t) => {
  const { run, json, blocos_agora } = montar(t, [
    { i: 'p1', T: 'p', d: { texto: 'Primeira parte.' } },
    { i: 'p2', T: 'p', d: { texto: 'Segunda parte.' } },
    { i: 'p3', T: 'p', d: { texto: 'Terceira parte.' } },
    { i: 'nota', T: 'n', d: { titulo: '', corpo: 'Nota.', blocoLateral: 'p2' } },
  ]);
  const resultado = json(run('juntar', '--id', 'p1', '--id', 'p2', '--id', 'p3'));
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  assert.equal(resultado.operacoes[0].id, 'p1');
  assert.deepEqual(resultado.operacoes[0].notasRemapeadas, ['nota']);
  assert.equal(resultado.operacoes[0].marcadoresDiferentes, false);

  const blocos = blocos_agora();
  assert.deepEqual(blocos.filter((b) => b['T'] === 'p').map((b) => b['d']['texto']),
    ['Primeira parte.\n\nSegunda parte.\n\nTerceira parte.']);
  assert.equal(blocos.find((b) => b['i'] === 'nota')['d']['blocoLateral'], 'p1');
  assert.equal(json(run('conferir')).ok, true);
});

test('converter linhas em lista: uma linha por item, conteúdo preservado', (t) => {
  const { run, json, blocos_agora } = montar(t, [
    { i: 'p1', T: 'p', d: { texto: 'Primeiro item\nSegundo item\n\nTerceiro item' } },
    { i: 'p2', T: 'p', d: { texto: 'Sem quebra de linha, então não vira lista.' } },
  ]);
  const resultado = json(run('converter-lista', '--id', 'p1', '--marcada', 'nao'));
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  assert.equal(resultado.operacoes[0].itens, 3);
  const lista = blocos_agora().find((b) => b['i'] === 'p1');
  assert.equal(lista['T'], 'l');
  assert.equal(lista['d']['itens'], 'Primeiro item\nSegundo item\nTerceiro item');
  assert.equal(lista['d']['marcada'], 'nao');
  assert.equal(json(run('conferir')).ok, true);

  // Uma linha só não forma lista (a regra é explícita).
  assert.equal(json(run('converter-lista', '--id', 'p2'))['erro'], 'lista_curta');
});

test('vincular e desvincular nota lateral por comando', (t) => {
  const { run, json, blocos_agora } = montar(t, [
    { i: 'p1', T: 'p', d: { texto: 'Texto principal.' } },
    { i: 'nota', T: 'n', d: { titulo: '', corpo: 'Nota.' } },
  ]);
  const vinculada = json(run('vincular-nota', '--nota', 'nota', '--bloco', 'p1'));
  assert.equal(vinculada.ok, true, JSON.stringify(vinculada));
  assert.equal(blocos_agora().find((b) => b['i'] === 'nota')['d']['blocoLateral'], 'p1');
  assert.equal(json(run('conferir')).ok, true);

  const desvinculada = json(run('desvincular-nota', '--nota', 'nota'));
  assert.equal(desvinculada.ok, true, JSON.stringify(desvinculada));
  assert.equal(blocos_agora().find((b) => b['i'] === 'nota')['d']['blocoLateral'], undefined);
  assert.equal(blocos_agora().find((b) => b['i'] === 'nota')['d']['corpo'], 'Nota.');

  // Alvo inválido (a própria nota) é recusado e o vínculo não volta.
  const invalido = json(run('vincular-nota', '--nota', 'nota', '--bloco', 'nota'));
  assert.equal(invalido.ok, false);
  assert.equal(invalido['erro'], 'bloco_lateral_invalido');
  assert.equal(blocos_agora().find((b) => b['i'] === 'nota')['d']['blocoLateral'], undefined);
});
