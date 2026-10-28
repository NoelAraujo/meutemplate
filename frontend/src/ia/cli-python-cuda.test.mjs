import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { instalarDomFalso } from '../test-dom.mts';
import { defaultsDoTipo } from '../blocks/catalogo.mts';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';
import { parsear, serializar, paraNDJSON } from '../projeto.mts';

instalarDomFalso();
// O renderer do diagrama CUDA é opcional (chunk): registre antes de paginar.
const { registrarRenderizadoresOpcionais } = await import('../test-registry.mts');
registrarRenderizadoresOpcionais();
const { blocks } = await import('../blocks/registry.ts');
const { gerarTeX } = await import('../exportar.ts');
const { numerarBlocos } = await import('../paginar/numeracao.ts');

test('CLI genérica insere, altera e move diagrama-cuda preservando dados no site e no TeX', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-cuda-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  const schema = path.join(dir, 'artbook.schema.json');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(schema, JSON.stringify(gerarSchema()));
  writeFileSync(projeto, [
    { f: 'meutemplate/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'cap1', T: 'c', d: { numero: '', prefixo: '', titulo: 'CUDA' } },
    { i: 'p1', T: 'p', d: { texto: 'Depois do diagrama.' } },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n');
  const run = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (r) => { assert.equal(r.stderr, '', r.stderr); assert.ok(r.status === 0, r.stdout); return JSON.parse(r.stdout); };

  const d = { ...defaultsDoTipo('diagrama-cuda'), dimGrid:'1D', dimBloco:'1D', gridX:'2', blocoX:'4', n:'6' };
  const dados = path.join(dir, 'cuda.json'); writeFileSync(dados, JSON.stringify(d));
  const ins = json(run('inserir', '--tipo', 'diagrama-cuda', '--depois', 'cap1', '--dados-arquivo', dados));
  const id = ins.operacoes[0].id;
  const alterados = { gridX:'2', blocoX:'4', n:'6', destaques:'5', legenda:'CUDA preservado' };
  const patch = path.join(dir, 'patch.json'); writeFileSync(patch, JSON.stringify(alterados));
  json(run('alterar', '--id', id, '--dados-arquivo', patch));
  json(run('mover', '--id', id, '--fim'));
  const linhas = readFileSync(projeto, 'utf8').trimEnd().split('\n').map((x) => JSON.parse(x));
  const reg = linhas.find((x) => x.i === id);
  assert.equal(reg.T, 'diagrama-cuda');
  assert.equal(reg.d.gridX, '2'); assert.equal(reg.d.blocoX, '4'); assert.equal(reg.d.n, '6');
  assert.equal(linhas.at(-1).i, id, 'mover --fim preserva o tipo e sua posição');
  assert.equal(json(run('conferir')).ok, true);

  const aberto = parsear(readFileSync(projeto, 'utf8'));
  assert.equal(aberto.ok, true);
  const ndjson = paraNDJSON(serializar(aberto.projeto));
  const reaberto = parsear(ndjson);
  assert.equal(reaberto.ok, true);
  const bloco = reaberto.projeto.blocks.find((x) => x.id === id);
  assert.deepEqual(bloco.dados, reg.d, 'parsear/serializar preserva cada campo de CUDA');

  const html = blocks['diagrama-cuda'].fatias(bloco, { numeros:{ get:()=> 'Diagrama 1' } })[0].html;
  assert.match(html, /<svg class="cuda-svg"/u);
  assert.match(html, /i=6/u); assert.match(html, /i=7/u);
  const numeros = numerarBlocos(reaberto.projeto).numeros;
  const tex = gerarTeX(reaberto.projeto, numeros);
  assert.match(tex, /\\usepackage\{tikz\}/u);
  assert.match(tex, /\\begin\{tikzpicture\}/u);
  assert.match(tex, /\\resizebox\{\\linewidth\}/u);
  assert.match(blocks['diagrama-cuda'].toTeX(bloco, { perfil:'artbook' }), /\\begin\{sidefigure\}/u);
});

test('wrapper do pacote CUDA delega à CLI local com schema do projeto temporário', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-pacote-cuda-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  const schema = path.join(dir, 'artbook.schema.json');
  const dados = path.join(dir, 'cuda.json');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(schema, JSON.stringify(gerarSchema()));
  writeFileSync(projeto, [
    { f: 'meutemplate/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'p1', T: 'p', d: { texto: 'Exercício.' } },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n');
  writeFileSync(dados, JSON.stringify({
    ...defaultsDoTipo('diagrama-cuda'), dimGrid: '1D', dimBloco: '1D', gridX: '1', blocoX: '2',
  }));
  const wrapper = new URL('../../pacotes/cuda/cuda.py', import.meta.url);
  const run = (...args) => spawnSync('python3', [wrapper.pathname, '--projeto', projeto,
    '--artbook', cli, '--schema', schema, '--dados', dados, '--fim', ...args], { encoding: 'utf8' });
  const simular = run('--simular');
  assert.equal(simular.status, 0, simular.stderr || simular.stdout);
  assert.equal(readFileSync(projeto, 'utf8').includes('diagrama-cuda'), false,
    'simular não grava o projeto');
  const inserir = run();
  assert.equal(inserir.status, 0, inserir.stderr || inserir.stdout);
  const linhas = readFileSync(projeto, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  assert.equal(linhas.at(-1).T, 'diagrama-cuda');
  assert.equal(linhas.at(-1).d.blocoX, '2');
});
