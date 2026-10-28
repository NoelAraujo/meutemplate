// filepath: web/src/ia/cli-python-grupos.test.mjs
// Agrupar, desagrupar, mover o grupo como unidade e duplicar com IDs/etiquetas
// novos. O grupo é uma SEQUÊNCIA de blocos comuns com o mesmo `_grupo` — nada é
// apagado, e a prévia mostra o conjunto exato de blocos afetados.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';

const montar = (t, blocos) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-grupos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const documento = [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    ...blocos,
  ];
  const original = documento.map((linha) => JSON.stringify(linha)).join('\n') + '\n';
  writeFileSync(projeto, original);
  const run = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (resultado) => {
    assert.equal(resultado.stderr, '', resultado.stderr);
    return JSON.parse(resultado.stdout);
  };
  const blocos_agora = () => readFileSync(projeto, 'utf8').trimEnd().split('\n')
    .map((linha) => JSON.parse(linha)).slice(1);
  return { dir, projeto, original, run, json, blocos_agora };
};

const documento = () => [
  { i: 'cap', T: 'c', d: { numero: '', prefixo: '', titulo: 'Capítulo' } },
  { i: 'e1', T: 'p', d: { texto: 'Enunciado do exercício.' } },
  { i: 'e-nota', T: 'n', d: { titulo: 'Nota', corpo: 'Explicação.', blocoLateral: 'e1' } },
  { i: 'e2', T: 'p', d: { texto: 'Resolução do exercício.' } },
  { i: 'meio', T: 'p', d: { texto: 'Texto corrido no meio.' } },
  { i: 'f1', T: 'f', d: { imagem: '', figuraLargura: '', legenda: 'A', credito: 'Autoria Própria', anoFonte: '2026', etiqueta: 'fig:a' } },
  { i: 'p-ref', T: 'p', d: { texto: 'Veja a \\ref{fig:a}.' } },
];

test('agrupar dá nome à sequência e a prévia lista os blocos afetados', (t) => {
  const { run, json, blocos_agora, projeto, original } = montar(t, documento());
  const simulacao = json(run('agrupar', '--grupo', 'exercicio-banquete', '--de', 'e1', '--ate', 'e2', '--simular'));
  assert.equal(simulacao.simulado, true);
  assert.deepEqual(simulacao.operacoes[0].blocos, ['e1', 'e-nota', 'e2']);
  assert.deepEqual(simulacao.operacoes[0].notasVinculadas, ['e-nota'],
    'a nota lateral vinculada entra na prévia');
  assert.equal(readFileSync(projeto, 'utf8'), original, 'simular não grava');

  const aplicado = json(run('agrupar', '--grupo', 'exercicio-banquete', '--de', 'e1', '--ate', 'e2'));
  assert.equal(aplicado.gravado, true);
  const grupos = blocos_agora().map((b) => b['d']['_grupo'] || '');
  assert.deepEqual(grupos, ['', 'exercicio-banquete', 'exercicio-banquete', 'exercicio-banquete', '', '', '']);
  assert.equal(blocos_agora().find((b) => b['i'] === 'meio')['d']['_grupo'], undefined);

  // Um grupo com buraco no meio não pode ser tratado como unidade.
  const falha = json(run('agrupar', '--grupo', 'outro', '--id', 'e1', '--id', 'e2'));
  assert.equal(falha.ok, false);
  assert.equal(falha['erro'], 'grupo_partido');
});

test('agrupar recusa juntar dois grupos sem decisão do autor', (t) => {
  const { run, json } = montar(t, [
    { i: 'a', T: 'p', d: { texto: 'A', _grupo: 'g1' } },
    { i: 'b', T: 'p', d: { texto: 'B', _grupo: 'g1' } },
    { i: 'c', T: 'p', d: { texto: 'C' } },
  ]);
  const falha = json(run('agrupar', '--grupo', 'g1', '--id', 'c'));
  assert.equal(falha['erro'], 'grupo_existente');
  assert.deepEqual(falha.outros, ['a', 'b']);
});

test('mover-grupo move a unidade inteira e desagrupar não apaga nada', (t) => {
  const { run, json, blocos_agora } = montar(t, documento());
  json(run('agrupar', '--grupo', 'g', '--de', 'e1', '--ate', 'e2'));
  const movido = json(run('mover-grupo', '--grupo', 'g', '--depois', 'f1'));
  assert.deepEqual(movido.operacoes[0].blocos, ['e1', 'e-nota', 'e2']);
  assert.deepEqual(blocos_agora().map((b) => b['i']),
    ['cap', 'meio', 'f1', 'e1', 'e-nota', 'e2', 'p-ref']);

  const desagrupado = json(run('desagrupar', '--grupo', 'g'));
  assert.deepEqual(desagrupado.operacoes[0].blocos, ['e1', 'e-nota', 'e2']);
  const restantes = blocos_agora();
  assert.equal(restantes.length, 7, 'nenhum bloco pode sumir');
  assert.equal(restantes.filter((b) => b['d']['_grupo']).length, 0);

  // Desagrupar um grupo inexistente é erro, não silêncio.
  assert.equal(json(run('desagrupar', '--grupo', 'nao-existe'))['erro'], 'grupo_ausente');
});

test('duplicar o grupo gera IDs novos, remapeia a nota e torna a etiqueta única', (t) => {
  const { run, json, blocos_agora } = montar(t, documento());
  json(run('agrupar', '--grupo', 'g', '--de', 'e1', '--ate', 'e2'));
  const copia = json(run('duplicar', '--grupo', 'g'));
  assert.equal(copia.operacoes[0].grupo, 'g-copia');
  const ids = copia.operacoes[0].ids;
  assert.equal(ids.length, 3);

  const blocos = blocos_agora();
  assert.deepEqual(blocos.map((b) => b['i']).slice(0, 7),
    ['cap', 'e1', 'e-nota', 'e2', ...ids]);
  assert.equal(blocos[7]['i'], 'meio', 'a cópia entra logo depois do original');
  const novos = blocos.filter((b) => ids.includes(b['i']));
  assert.deepEqual(novos.map((b) => b['d']['_grupo']), ['g-copia', 'g-copia', 'g-copia']);
  const nota = novos.find((b) => b['T'] === 'n');
  assert.equal(nota['d']['blocoLateral'], ids[0], 'o vínculo interno aponta para a cópia');
  assert.equal(nota['d']['corpo'], 'Explicação.');
  // Nenhum ID repetido.
  const todos = blocos.map((b) => b['i']);
  assert.equal(new Set(todos).size, todos.length);
});

test('duplicar renomeia a etiqueta e atualiza a referência DENTRO da cópia', (t) => {
  const { run, json, blocos_agora } = montar(t, documento());

  // Bloco sozinho: ID novo, mesmo conteúdo.
  const bloco = json(run('duplicar', '--id', 'meio'));
  assert.equal(bloco.ok, true, JSON.stringify(bloco));
  const copiaMeio = blocos_agora().find((b) => b['i'] === bloco.operacoes[0].ids[0]);
  assert.equal(copiaMeio['d']['texto'], 'Texto corrido no meio.');

  // Grupo com a figura e o parágrafo que a cita: a cópia do grupo aponta para
  // a figura da cópia, e a citação FORA do grupo continua no original.
  json(run('agrupar', '--grupo', 'com-ref', '--id', 'f1', '--id', 'p-ref'));
  const grupo = json(run('duplicar', '--grupo', 'com-ref'));
  assert.equal(grupo.ok, true, JSON.stringify(grupo));
  const etiquetas = blocos_agora().map((b) => b['d']['etiqueta']).filter(Boolean);
  assert.deepEqual(etiquetas, ['fig:a', 'fig:a-copia']);
  // A citação que fica FORA do grupo duplicado continua no original.
  const externa = json(run('duplicar', '--id', 'f1'));
  assert.equal(externa.ok, true, JSON.stringify(externa));
  assert.deepEqual(externa.operacoes[0].vinculosExternos,
    [{ etiqueta: 'fig:a', nova: 'fig:a-copia-2', de: ['p-ref'] }]);
  const textos = blocos_agora().filter((b) => b['T'] === 'p').map((b) => b['d']['texto']);
  assert.deepEqual(textos, [
    'Enunciado do exercício.',
    'Resolução do exercício.',
    'Texto corrido no meio.',
    'Texto corrido no meio.',
    'Veja a \\ref{fig:a}.',
    'Veja a \\ref{fig:a-copia}.',
  ]);
});

test('mover-secao leva o conteúdo até o próximo título de nível igual ou superior', (t) => {
  const { run, json, blocos_agora } = montar(t, [
    { i: 'cap1', T: 'c', d: { numero: '', prefixo: '', titulo: 'Capítulo 1' } },
    { i: 's1', T: 's', d: { titulo: 'Seção 1' } },
    { i: 'p1', T: 'p', d: { texto: 'Texto da seção 1.' } },
    { i: 'ss1', T: 'subsecao', d: { titulo: 'Subseção 1.1' } },
    { i: 'p2', T: 'p', d: { texto: 'Texto da subseção.' } },
    { i: 's2', T: 's', d: { titulo: 'Seção 2' } },
    { i: 'p3', T: 'p', d: { texto: 'Texto da seção 2.' } },
  ]);
  // A subseção pertence à seção 1: move a seção 1 inteira depois da seção 2.
  const movido = json(run('mover-secao', '--id', 's1', '--fim'));
  assert.equal(movido.ok, true, JSON.stringify(movido));
  assert.deepEqual(movido.operacoes[0].blocos, ['s1', 'p1', 'ss1', 'p2']);
  assert.deepEqual(blocos_agora().map((b) => b['i']), ['cap1', 's2', 'p3', 's1', 'p1', 'ss1', 'p2']);

  // Mover um capítulo inteiro com o conteúdo dele.
  const capitulo = json(run('mover-capitulo', '--numero', '1', '--fim'));
  assert.equal(capitulo.ok, true, JSON.stringify(capitulo));
  assert.deepEqual(capitulo.operacoes[0].blocos, ['cap1', 's2', 'p3', 's1', 'p1', 'ss1', 'p2']);

  // Um parágrafo não é título de seção.
  assert.equal(json(run('mover-secao', '--id', 'p1', '--fim'))['erro'], 'nao_e_titulo');
});
