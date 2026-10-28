// filepath: web/src/ia/cli-python-alertas.test.mjs
// Alertas OPCIONAIS da conferência: títulos vazios, parágrafos repetidos e
// exercício sem resolução. Eles informam (bloco/grupo) e NÃO reprovam o `ok` —
// quem pede é o usuário, com a opção correspondente.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';

const montar = (t, blocos, metadados = {}) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-alertas-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const documento = [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: metadados },
    ...blocos,
  ];
  writeFileSync(projeto, documento.map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  const run = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (resultado) => {
    assert.equal(resultado.stderr, '', resultado.stderr);
    return JSON.parse(resultado.stdout);
  };
  return { run, json };
};

const repetido = 'Este parágrafo aparece duas vezes no documento, palavra por palavra, sem nenhuma diferença.';

test('sem as opções, os alertas opcionais não aparecem e o projeto está ok', (t) => {
  const { run, json } = montar(t, [
    { i: 'cap', T: 'c', d: { numero: '', prefixo: '', titulo: '' } },
    { i: 'p1', T: 'p', d: { texto: repetido } },
    { i: 'p2', T: 'p', d: { texto: repetido } },
    { i: 'e1', T: 'p', d: { texto: 'Enunciado.', _papel: 'enunciado', _grupo: 'exercicio-1' } },
  ]);
  const saida = json(run('conferir'));
  assert.equal(saida.ok, true, JSON.stringify(saida.avisos));
  assert.deepEqual(saida.alertas, []);
  assert.deepEqual(saida.avisos, []);
});

test('títulos vazios: aponta o bloco e o tipo, sem reprovar a conferência', (t) => {
  const { run, json } = montar(t, [
    { i: 'cap', T: 'c', d: { numero: '', prefixo: '', titulo: '   ' } },
    { i: 'sec', T: 's', d: { titulo: '' } },
    { i: 'sec2', T: 's', d: { titulo: 'Com título' } },
  ]);
  const saida = json(run('conferir', '--alerta-titulos-vazios'));
  assert.equal(saida.ok, true);
  const vazios = saida.avisos.filter((a) => a['codigo'] === 'titulo_vazio');
  assert.deepEqual(vazios.map((a) => a.id), ['cap', 'sec']);
  assert.equal(vazios[0].tipo, 'capitulo');
});

test('parágrafos repetidos: um aviso com os IDs das cópias', (t) => {
  const { run, json } = montar(t, [
    { i: 'cap', T: 'c', d: { numero: '', prefixo: '', titulo: 'Capítulo' } },
    { i: 'p1', T: 'p', d: { texto: repetido } },
    { i: 'p2', T: 'p', d: { texto: repetido.toUpperCase() } },
    { i: 'p3', T: 'p', d: { texto: 'Outro texto, completamente diferente do repetido.' } },
    { i: 'p4', T: 'p', d: { texto: 'Curto.' } },
  ]);
  const saida = json(run('conferir', '--alerta-paragrafos-repetidos'));
  assert.equal(saida.ok, true);
  const aviso = saida.avisos.find((a) => a['codigo'] === 'paragrafo_repetido');
  assert.ok(aviso, JSON.stringify(saida.avisos));
  assert.deepEqual(aviso.ids, ['p1', 'p2']);
});

test('exercício sem resolução: olha o papel do bloco e o do grupo no cabeçalho', (t) => {
  const { run, json } = montar(t, [
    { i: 'cap', T: 'c', d: { numero: '', prefixo: '', titulo: 'Capítulo' } },
    { i: 'e1', T: 'p', d: { texto: 'Enunciado A.', _papel: 'enunciado', _grupo: 'exercicio-a' } },
    { i: 'e2', T: 'p', d: { texto: 'Resolução A.', _papel: 'resolucao', _grupo: 'exercicio-a' } },
    { i: 'e3', T: 'p', d: { texto: 'Enunciado B.', _papel: 'enunciado', _grupo: 'exercicio-b' } },
    { i: 'e4', T: 'p', d: { texto: 'Membros do grupo C.', _grupo: 'exercicio-c' } },
  ], { material: { grupos: { 'exercicio-c': { tipo: 'proposto', papel: 'resolucao' } } } });
  const saida = json(run('conferir', '--alerta-exercicio-sem-resolucao'));
  assert.equal(saida.ok, true);
  const avisos = saida.avisos.filter((a) => a['codigo'] === 'exercicio_sem_resolucao');
  assert.deepEqual(avisos.map((a) => a['grupo']), ['exercicio-b']);
  assert.deepEqual(avisos[0].ids, ['e3']);
});
