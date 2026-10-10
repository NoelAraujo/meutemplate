import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arquivosDoAgente } from './pasta-instrucoes.mts';
import { EXEMPLO_NOTA_LATERAL } from './exemplo-nota-lateral.mts';

test('exemplo da skill insere e reposiciona a nota pela CLI gerada, preservando o arquivo em falhas', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-nota-lateral-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const linhas = [
    { f: 'meutemplate/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'bpar0001', T: 'p', d: { texto: 'Resultado que será explicado pela nota.' } },
    { i: 'bpar0002', T: 'p', d: { texto: 'Outro resultado.' } },
  ];
  const projeto = path.join(dir, 'projeto.ndjson');
  const original = linhas.map(b => JSON.stringify(b)).join('\n') + '\n';
  writeFileSync(projeto, original);
  const arquivos = arquivosDoAgente(original);
  for (const nome of ['artbook.py', 'artbook.schema.json']) writeFileSync(path.join(dir, nome), arquivos[nome]);
  // Executa o JSON publicado na skill, em vez de um exemplo independente.
  const skill = arquivos['.agents/skills/editar-projeto-artbook/SKILL.md'];
  const linhaExemplo = skill.split('\n').find(linha => linha.startsWith('{"titulo":"Como interpretar",'));
  assert.ok(linhaExemplo, 'A skill gerada precisa incluir o exemplo de nota vinculada');
  const exemplo = JSON.parse(linhaExemplo);
  assert.deepEqual(exemplo, EXEMPLO_NOTA_LATERAL);
  writeFileSync(path.join(dir, 'nota-lateral.json'), JSON.stringify(exemplo));
  const run = (...args) => {
    const r = spawnSync('python3', ['artbook.py', ...args], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.stderr, '', r.stderr);
    return { status: r.status, saida: JSON.parse(r.stdout) };
  };
  const inserir = ['inserir', '--tipo', 'nota-lateral', '--depois', 'bpar0001', '--dados-arquivo', 'nota-lateral.json'];
  assert.equal(run(...inserir, '--simular').status, 0);
  assert.equal(readFileSync(projeto, 'utf8'), original);
  const inserida = run(...inserir);
  assert.equal(inserida.status, 0, JSON.stringify(inserida.saida));
  const id = inserida.saida.operacoes[0].id;
  const ler = () => readFileSync(projeto, 'utf8').trim().split('\n').map(linha => JSON.parse(linha));
  assert.equal(ler()[2].i, id);
  assert.deepEqual(ler()[2].d, exemplo);
  assert.deepEqual(ler().filter(b => b.T === 'p'), linhas.slice(1));
  assert.equal(run('alterar', '--id', id, '--set', 'blocoLateral=bpar0002').status, 0);
  assert.equal(ler().find(b => b.i === id).d.blocoLateral, 'bpar0002');
  assert.deepEqual(run('conferir').saida.avisos, []);
  const salvo = readFileSync(projeto, 'utf8');
  for (const alvo of ['inexistente', id]) {
    const r = run('alterar', '--id', id, '--set', `blocoLateral=${alvo}`);
    assert.equal(r.status, 2);
    assert.equal(readFileSync(projeto, 'utf8'), salvo);
  }
  assert.equal(run('remover', '--id', 'bpar0002').status, 0);
  assert.equal(run('conferir').saida.avisos[0].codigo, 'bloco_lateral_ausente');
  assert.equal(run('alterar', '--id', id, '--set', 'blocoLateral=').status, 0);
  assert.deepEqual(run('conferir').saida.avisos, []);
});
