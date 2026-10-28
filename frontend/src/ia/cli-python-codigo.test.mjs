// filepath: web/src/ia/cli-python-codigo.test.mjs
// A CLI não grava código acima do limite de colunas da folha (37 por padrão):
// avisa ao conferir (bloco, linha, comprimento), recusa ao gravar sem truncar
// nada e aceita outro limite para outros formatos (`--limite-codigo`).

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';

const montar = (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-codigo-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const documento = [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'cap-1', T: 'c', d: { numero: '', prefixo: '', titulo: 'Introdução' } },
    { i: 'cod-curto', T: 'k', d: {
      linguagem: 'Python', titulo: '', credito: 'Autoria Própria', quebra: 'sim',
      codigo: 'x'.repeat(37),
    } },
  ];
  const original = documento.map((linha) => JSON.stringify(linha)).join('\n') + '\n';
  writeFileSync(projeto, original);
  const run = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (resultado) => {
    assert.equal(resultado.stderr, '', resultado.stderr);
    return JSON.parse(resultado.stdout);
  };
  return { dir, projeto, original, run, json };
};

test('conferir avisa a linha longa com bloco, linha e comprimento', (t) => {
  const { run, json, projeto } = montar(t);
  const documento = readFileSync(projeto, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  documento.push({ i: 'cod-longo', T: 'k', d: {
    linguagem: 'Python', titulo: '', credito: 'Autoria Própria', quebra: 'sim',
    codigo: `${'y'.repeat(20)}\n${'z'.repeat(45)}`,
  } });
  writeFileSync(projeto, documento.map((linha) => JSON.stringify(linha)).join('\n') + '\n');

  const conferido = json(run('conferir'));
  assert.equal(conferido.ok, false);
  assert.equal(conferido.limiteCodigo, 37);
  const aviso = conferido.avisos.find((a) => a['codigo'] === 'codigo_longo');
  assert.ok(aviso, JSON.stringify(conferido.avisos));
  assert.equal(aviso.id, 'cod-longo');
  assert.equal(aviso.campo, 'codigo');
  assert.equal(aviso.linha, 2, 'a segunda linha do código é a longa');
  assert.equal(aviso.comprimento, 45);
  assert.equal(aviso.limite, 37);

  // O limite é configurável para outros formatos.
  const outro = json(run('conferir', '--limite-codigo', '60'));
  assert.equal(outro.ok, true, JSON.stringify(outro.avisos));
  // 0 desliga a verificação.
  assert.equal(json(run('conferir', '--limite-codigo', '0')).ok, true);
});

test('gravar código acima do limite é recusado, sem truncar nem tocar o projeto', (t) => {
  const { dir, run, json, projeto, original } = montar(t);
  const dados = path.join(dir, 'dados.json');
  writeFileSync(dados, JSON.stringify({
    linguagem: 'Python', titulo: '', credito: 'Autoria Própria', quebra: 'sim',
    codigo: 'def soma(a, b):\n    return a + b  # comentário bem comprido aqui',
  }));
  const antes = readFileSync(projeto);
  const falha = run('inserir', '--tipo', 'codigo', '--fim', '--dados-arquivo', dados);
  assert.equal(falha.status, 2);
  const saida = json(falha);
  assert.equal(saida.ok, false);
  assert.equal(saida['erro'], 'codigo_longo');
  assert.equal(saida.id.startsWith('b'), true);
  assert.equal(saida.linha, 2);
  assert.ok(saida.comprimento > 37);
  assert.match(saida.mensagem, /nada foi truncado nem gravado/u);
  assert.deepEqual(readFileSync(projeto), antes, 'o projeto não pode mudar numa falha');
  assert.equal(readFileSync(projeto, 'utf8'), original);

  // Com outro limite, a mesma gravação passa.
  const ok = json(run('inserir', '--tipo', 'codigo', '--fim', '--dados-arquivo', dados, '--limite-codigo', '80'));
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.gravado, true);
});

test('alterar e substituir também respeitam o limite; projeto antigo continua editável', (t) => {
  const { dir, run, json, projeto } = montar(t);
  const documento = readFileSync(projeto, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  // Projeto antigo: uma linha longa já gravada. Editar OUTRO bloco não pode falhar.
  documento.push({ i: 'cod-antigo', T: 'k', d: {
    linguagem: 'Python', titulo: '', credito: 'Autoria Própria', quebra: 'sim',
    codigo: 'w'.repeat(60),
  } });
  writeFileSync(projeto, documento.map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  assert.equal(json(run('alterar', '--id', 'cap-1', '--set', 'titulo=Outro')).ok, true);

  // Trocar o código por outro acima do limite: recusa.
  const dados = path.join(dir, 'dados.json');
  writeFileSync(dados, JSON.stringify({ codigo: 'v'.repeat(38) }));
  const falha = run('alterar', '--id', 'cod-curto', '--dados-arquivo', dados);
  assert.equal(falha.status, 2);
  assert.equal(json(falha)['erro'], 'codigo_longo');

  // Substituir texto que deixaria a linha longa: recusa.
  const substituicao = run('substituir', 'x', 'x'.repeat(2), '--campo', 'codigo', '--aplicar');
  assert.equal(substituicao.status, 2);
  assert.equal(json(substituicao)['erro'], 'codigo_longo');

  // A célula de código da prancha entra na mesma conta.
  const prancha = {
    i: 'prancha-1', T: 'P', d: {
      modelo: 'livre', recorte: false, sangrar: false, vao: '', tema: 'escuro',
      mostrarTitulo: true, numero: '1', titulo: 'Resultados',
      linhas: [{ id: 'l1', codigo: {
        linguagem: 'Python', creditoPrograma: 'Autoria Própria',
        codigo: 'u'.repeat(41),
      }, figura: null }],
    },
  };
  const plano = path.join(dir, 'plano.json');
  writeFileSync(plano, JSON.stringify({ operacoes: [{ op: 'inserir', tipo: 'prancha', fim: true, dados: prancha.d }] }));
  const falhaPrancha = run('aplicar', '--plano', plano);
  assert.equal(falhaPrancha.status, 2, falhaPrancha.stdout);
  const erroPrancha = json(falhaPrancha);
  assert.equal(erroPrancha['erro'], 'codigo_longo');
  assert.equal(erroPrancha.campo, 'linhas.0.codigo');
});
