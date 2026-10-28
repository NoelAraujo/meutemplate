// filepath: web/src/ia/cli-python-modelos-corrompidos.test.mjs
// Pacote de modelo CORROMPIDO não pode derrubar a CLI com traceback: o
// contrato é sempre JSON (`{ok:false, erro, mensagem}`, saída 2). Cobre os três
// casos que o `zipfile` levanta fora do `except` original: CRC inválido no
// manifesto, cabeçalho de nome divergente e versão de ZIP desconhecida.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';

function montar(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-modelo-corrompido-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(22));
  const schema = JSON.stringify(gerarSchema());
  const origem = path.join(dir, 'origem');
  const destino = path.join(dir, 'destino');
  for (const pasta of [origem, destino]) {
    mkdirSync(path.join(pasta, 'imagens'), { recursive: true });
    writeFileSync(path.join(pasta, 'artbook.schema.json'), schema);
  }
  writeFileSync(path.join(origem, 'imagens', 'curva.png'), Buffer.from('imagem original'));
  const cabecalho = { f: 'meutemplate/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} };
  writeFileSync(path.join(origem, 'projeto.ndjson'), [
    cabecalho,
    { i: 'p1', T: 'p', d: { texto: 'Veja a figura.', _grupo: 'g' } },
    { i: 'f1', T: 'f', d: {
      imagem: 'imagens/curva.png', figuraLargura: '', legenda: 'Curva', credito: 'Autoria Própria',
      anoFonte: '2026', etiqueta: 'fig:curva', _grupo: 'g',
    } },
  ].map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  writeFileSync(path.join(destino, 'projeto.ndjson'), JSON.stringify(cabecalho) + '\n');

  const modelo = path.join(dir, 'modelo.zip');
  const salvo = spawnSync('python3', [cli, '--projeto', path.join(origem, 'projeto.ndjson'),
    'modelo', 'salvar', '--grupo', 'g', '--nome', 'Atividade', '--saida', modelo], { encoding: 'utf8' });
  assert.equal(salvo.status, 0, salvo.stdout + salvo.stderr);

  const run = (...args) => spawnSync('python3', [cli, '--projeto', path.join(destino, 'projeto.ndjson'), ...args],
    { encoding: 'utf8' });
  return { dir, cli, modelo, run };
}

test('ZIP corrompido em qualquer ponto responde JSON, nunca traceback', (t) => {
  const { dir, modelo, run } = montar(t);
  const original = readFileSync(modelo);
  // Três posições cobrem o manifesto (CRC), o cabeçalho do asset e o diretório
  // central (versão do ZIP) — os três caminhos que levantavam exceção.
  for (const fracao of [0.4, 0.6, 0.8]) {
    const corrompido = path.join(dir, `corrompido-${fracao}.zip`);
    const bytes = Buffer.from(original);
    bytes[Math.floor(bytes.length * fracao)] ^= 0xff;
    writeFileSync(corrompido, bytes);
    const resultado = run('modelo', 'inserir', '--arquivo', corrompido);
    assert.equal(resultado.stderr, '', `traceback em ${fracao}: ${resultado.stderr}`);
    // A saída é SEMPRE JSON. Um byte trocado num campo que o leitor ignora
    // (comentário/extra do ZIP) pode deixar o pacote válido — aí a importação
    // legítima passa. O que não pode existir é traceback.
    const saida = JSON.parse(resultado.stdout);
    if (saida.ok) {
      assert.equal(resultado.status, 0, `ok com saída ${resultado.status} em ${fracao}`);
    } else {
      assert.equal(resultado.status, 2, `erro com saída ${resultado.status} em ${fracao}`);
      assert.match(saida.erro, /modelo_zip_invalido|manifesto_invalido|asset_(?:ausente|corrompido)|erro_interno/u,
        `erro inesperado em ${fracao}: ${saida.erro}`);
      assert.ok(String(saida.mensagem).trim().length > 0);
    }
  }
});

test('ZIP truncado e arquivo que nem é ZIP também respondem JSON', (t) => {
  const { dir, modelo, run } = montar(t);
  const original = readFileSync(modelo);
  const truncado = path.join(dir, 'truncado.zip');
  writeFileSync(truncado, original.subarray(0, Math.floor(original.length / 2)));
  const naoZip = path.join(dir, 'nao-e-zip.zip');
  writeFileSync(naoZip, 'isto não é um zip');
  for (const arquivo of [truncado, naoZip]) {
    const resultado = run('modelo', 'inserir', '--arquivo', arquivo);
    assert.equal(resultado.stderr, '', resultado.stderr);
    assert.equal(resultado.status, 2);
    const saida = JSON.parse(resultado.stdout);
    assert.equal(saida.ok, false);
    assert.equal(saida.erro, 'modelo_zip_invalido', JSON.stringify(saida));
  }
});
