import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';
import { defaultsDoTipo } from '../blocks/catalogo.mts';

test('CLI preserva extensões legadas em d ao editar, mover, duplicar e substituir', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-extensoes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const tabela = structuredClone(defaultsDoTipo('tabela'));
  tabela.legenda = 'Tabela antiga';
  tabela.tabela.extraLegada = { origem: 'plug-in', flags: [1, 2] };
  const extensao = { origem: 'banana é texto legado fora do schema', detalhe: { ativo: true } };
  const documento = [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'cap1', T: 'c', d: { numero: '', prefixo: '', titulo: 'Aula' } },
    { i: 'p1', T: 'p', d: { texto: 'banana texto', campoLegado: extensao } },
    { i: 'tab1', T: 't', d: { ...tabela, campoLegado: extensao } },
  ];
  const original = documento.map((bloco) => JSON.stringify(bloco)).join('\n') + '\n';
  writeFileSync(projeto, original);
  const run = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (resultado) => {
    let valor;
    try { valor = JSON.parse(resultado.stdout); } catch { assert.fail(resultado.stdout + resultado.stderr); }
    return { resultado, valor };
  };
  const blocos = () => readFileSync(projeto, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  const conferirExtensoes = () => {
    const atuais = blocos();
    assert.deepEqual(atuais.find((bloco) => bloco.i === 'p1').d.campoLegado, extensao);
    const atualTabela = atuais.find((bloco) => bloco.i === 'tab1').d;
    assert.deepEqual(atualTabela.campoLegado, extensao);
    assert.deepEqual(atualTabela.tabela.extraLegada, { origem: 'plug-in', flags: [1, 2] });
  };

  assert.equal(json(run('conferir')).valor.ok, true);
  assert.equal(json(run('alterar', '--id', 'p1', '--set', 'texto=banana editada')).valor.gravado, true);
  conferirExtensoes();
  assert.equal(json(run('alterar', '--id', 'tab1', '--set', 'legenda=Tabela revisada')).valor.gravado, true);
  conferirExtensoes();
  assert.equal(json(run('mover', '--id', 'p1', '--fim')).valor.gravado, true);
  conferirExtensoes();
  const duplicacao = json(run('duplicar', '--id', 'p1')).valor;
  assert.equal(duplicacao.gravado, true);
  const copia = blocos().find((bloco) => duplicacao.operacoes[0].ids.includes(bloco.i));
  assert.deepEqual(copia.d.campoLegado, extensao);
  assert.deepEqual(json(run('substituir', 'banana', 'laranja', '--campo', 'texto', '--aplicar')).valor.gravado, true);
  conferirExtensoes();

  const patchInvalido = path.join(dir, 'patch-invalido.json');
  writeFileSync(patchInvalido, JSON.stringify({ campoNovoInvalido: 'não criar' }));
  const antes = readFileSync(projeto);
  const erroCampoNovo = json(run('alterar', '--id', 'p1', '--dados-arquivo', patchInvalido));
  assert.equal(erroCampoNovo.valor.ok, false);
  assert.equal(erroCampoNovo.valor.erro, 'bloco_invalido');
  assert.deepEqual(readFileSync(projeto), antes);

  const patchAninhado = path.join(dir, 'patch-aninhado.json');
  writeFileSync(patchAninhado, JSON.stringify({ tabela: { linhas: [['célula']], novo: true } }));
  const erroAninhado = json(run('alterar', '--id', 'tab1', '--dados-arquivo', patchAninhado));
  assert.equal(erroAninhado.valor.ok, false);
  assert.equal(erroAninhado.valor.erro, 'bloco_invalido');
  assert.deepEqual(readFileSync(projeto), antes);
});
